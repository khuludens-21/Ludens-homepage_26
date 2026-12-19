import { readFile } from "node:fs/promises";
import path from "node:path";
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto";
import { AdminError, digest, seedWorkspace } from "./admin-model.mjs";

export const contentFiles = {
  projects: "projects",
  activities: "activities",
  projectDetails: "project-details",
  awards: "awards",
  settings: "site-settings",
  sponsors: "sponsors",
  sections: "sections",
  imageVariants: "image-variants",
};
export const statePath = ".ludens-admin/workspace.enc";
const draftMediaPrefix = ".ludens-admin/media/";
const adminImagePattern = /^\/assets\/admin\/[a-f0-9-]+\.webp$/;
export const draftAssetPattern = /^\/assets\/admin\/[a-f0-9-]+\.(?:ai|webp)$/;
const maxStateBytes = 12 * 1024 * 1024;
const blobUploadBatchSize = 4;
// Media requests share only read-only snapshots. Mutation reads always remain fresh.
// Key by credential identity too, so a rotated token/key never reuses old access.
const mediaCaches = new WeakMap();
const mediaCacheTTL = 5000;
export class WorkspaceWriteConflict extends AdminError {
  constructor(message = "다른 변경이 저장됐습니다. 목록을 새로 불러오세요.") {
    super(message, 409);
  }
}
function checkMediaPath(image) {
  if (!adminImagePattern.test(image))
    throw new AdminError("이미지를 찾을 수 없습니다.", 404);
}
function draftMediaPath(image) {
  return draftMediaPrefix + path.posix.parse(image).name + ".enc";
}
export function hasStoredDraftMedia(snapshot, image) {
  if (!draftAssetPattern.test(image)) return false;
  const asset = snapshot.state.assets?.[image];
  return Boolean(asset?.data || (asset?.stored && snapshot.blobs[draftMediaPath(image)]));
}
function encryptBytes(bytes, secret, filename) {
  if (!secret || secret.length < 32)
    throw new AdminError("관리자 암호화 키 설정이 필요합니다.", 503);
  const iv = randomBytes(12),
    cipher = createCipheriv(
      "aes-256-gcm",
      createHash("sha256").update(secret).digest(),
      iv,
    );
  if (filename) cipher.setAAD(Buffer.from(filename));
  const body = Buffer.concat([cipher.update(bytes), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]);
}
function decryptBytes(raw, secret, filename) {
  const decipher = createDecipheriv(
    "aes-256-gcm",
    createHash("sha256").update(secret).digest(),
    raw.subarray(0, 12),
  );
  decipher.setAuthTag(raw.subarray(12, 28));
  if (filename) decipher.setAAD(Buffer.from(filename));
  return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]);
}
export function seal(state, secret) {
  return encryptBytes(Buffer.from(JSON.stringify(state)), secret).toString("base64");
}
export function unseal(value, secret) {
  try {
    const state = JSON.parse(decryptBytes(Buffer.from(value, "base64"), secret).toString("utf8"));
    if (state.version !== 1 || !Array.isArray(state.items)) throw new Error();
    return state;
  } catch {
    throw new AdminError(
      "관리자 작업본을 복호화할 수 없습니다. ADMIN_CONTENT_KEY 설정과 백업을 확인하세요.",
      503,
    );
  }
}
export async function readLocalSource(root) {
  return Object.fromEntries(
    await Promise.all(
      Object.entries(contentFiles).map(async ([key, file]) => [
        key,
        JSON.parse(
          await readFile(
            path.join(root, "website/content", `${file}.json`),
            "utf8",
          ),
        ),
      ]),
    ),
  );
}
export class GitHubStore {
  constructor({ repository, branch, token, key, fetcher = fetch }) {
    if (
      !/^[\w.-]+\/[\w.-]+$/.test(repository || "") ||
      !branch ||
      !token ||
      !key
    )
      throw new AdminError("GitHub 저장소 설정이 필요합니다.", 503);
    this.base = `https://api.github.com/repos/${repository}`;
    this.branch = branch;
    this.token = token;
    this.key = key;
    this.fetcher = fetcher;
    this.cacheKey = digest({ repository, branch, token, key });
  }
  mediaCache() {
    let cache = mediaCaches.get(this.fetcher);
    if (!cache) {
      cache = new Map();
      mediaCaches.set(this.fetcher, cache);
    }
    return cache;
  }
  mediaSnapshot(cache) {
    let entry = cache.get(this.cacheKey);
    if (!entry || entry.expires <= Date.now()) {
      if (cache.size >= 2) cache.delete(cache.keys().next().value);
      entry = { expires: Infinity, snapshot: this.read(), images: new Map() };
      cache.set(this.cacheKey, entry);
      entry.snapshot.then(
        () => {
          entry.expires = Date.now() + mediaCacheTTL;
        },
        () => {},
      );
      // Failed requests must not poison subsequent retries.
      entry.snapshot.catch(() => {
        if (cache.get(this.cacheKey) === entry) cache.delete(this.cacheKey);
      });
    }
    return entry;
  }
  mediaBytes(entry, image) {
    let bytes = entry.images.get(image);
    if (!bytes) {
      bytes = (async () => {
        const snapshot = await entry.snapshot;
        const draft = await this.readDraftMedia(snapshot, image);
        if (draft) return draft;
        const sha = snapshot.blobs["public" + image];
        return sha ? this.blob(sha) : null;
      })();
      // Bound decoded media memory as well as snapshot count and lifetime.
      if (entry.images.size >= 16)
        entry.images.delete(entry.images.keys().next().value);
      entry.images.set(image, bytes);
      const clear = () => {
        if (entry.images.get(image) === bytes) entry.images.delete(image);
      };
      bytes.then((value) => { if (!value) clear(); }, clear);
    }
    return bytes;
  }
  async readMedia(image) {
    checkMediaPath(image);
    const cache = this.mediaCache();
    const cached = cache.get(this.cacheKey);
    const entry = this.mediaSnapshot(cache);
    let bytes = await this.mediaBytes(entry, image);
    if (!bytes && entry === cached) {
      // Upload and preview requests can run on separate servers. A miss in a
      // reused snapshot must check the current branch before returning 404.
      if (cache.get(this.cacheKey) === entry) cache.delete(this.cacheKey);
      const refreshed = this.mediaSnapshot(cache);
      bytes = await this.mediaBytes(refreshed, image);
    }
    if (!bytes) throw new AdminError("이미지를 찾을 수 없습니다.", 404);
    return bytes;
  }
  async api(route, method = "GET", body) {
    const response = await this.fetcher(`${this.base}${route}`, {
      method,
      headers: {
        Authorization: `Bearer ${this.token}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      cache: "no-store",
      signal: AbortSignal.timeout(20000),
    });
    if (!response.ok)
      throw new AdminError(
        response.status === 409 || response.status === 422
          ? "저장소가 변경됐습니다. 목록을 새로 불러오세요."
          : "GitHub 저장소에 접근하지 못했습니다. 서버 설정을 확인하세요.",
        response.status === 409 || response.status === 422 ? 409 : 503,
      );
    return response.json();
  }
  async blob(sha) {
    const result = sha && await this.api(`/git/blobs/${sha}`);
    if (typeof result?.content !== "string")
      throw new AdminError("저장소 파일을 읽지 못했습니다.", 503);
    return Buffer.from(result.content, "base64");
  }
  async readDraftMedia(snapshot, image) {
    if (!hasStoredDraftMedia(snapshot, image)) return null;
    const asset = snapshot.state.assets[image];
    if (asset.data) return Buffer.from(asset.data, "base64");
    const file = draftMediaPath(image);
    const bytes = await this.blob(snapshot.blobs[file]);
    try {
      return decryptBytes(bytes, this.key, file);
    } catch {
      throw new AdminError("작업본 파일을 복호화할 수 없습니다.", 503);
    }
  }
  async readRevision() {
    const head = await this.api(
      `/git/ref/heads/${encodeURIComponent(this.branch)}`,
    );
    return head.object.sha;
  }
  async read() {
    const revision = await this.readRevision();
    const commit = await this.api(`/git/commits/${revision}`);
    const tree = await this.api(`/git/trees/${commit.tree.sha}?recursive=1`);
    if (tree.truncated)
      throw new AdminError(
        "저장소 파일 목록이 너무 큽니다. 별도 콘텐츠 저장소 구성이 필요합니다.",
        503,
      );
    const blobs = Object.fromEntries(
      tree.tree
        .filter((entry) => entry.type === "blob")
        .map((entry) => [entry.path, entry.sha]),
    );
    const [files, encrypted] = await Promise.all([
      Promise.all(Object.entries(contentFiles).map(async ([key, file]) => [
        key,
        JSON.parse((await this.blob(blobs[`website/content/${file}.json`])).toString("utf8")),
      ])),
      blobs[statePath] ? this.blob(blobs[statePath]) : null,
    ]);
    const source = Object.fromEntries(files);
    const state = encrypted
      ? unseal(encrypted.toString("utf8"), this.key)
      : seedWorkspace(source);
    return { state, source, revision, paths: new Set(Object.keys(blobs)), tree: commit.tree.sha, blobs };
  }
  async write(snapshot, state, files = {}) {
    const expected = snapshot.revision;
    if ((await this.readRevision()) !== expected)
      throw new WorkspaceWriteConflict();
    const media = {};
    const retained = new Set();
    const assets = Object.fromEntries(Object.entries(state.assets ?? {}).map(([image, asset]) => {
      if (!draftAssetPattern.test(image) || (!asset.data && !asset.stored)) return [image, asset];
      const file = draftMediaPath(image);
      retained.add(file);
      if (!asset.data) return [image, asset];
      const { data, ...metadata } = asset;
      media[file] = {
        content: encryptBytes(Buffer.from(data, "base64"), this.key, file).toString("base64"),
        encoding: "base64",
      };
      return [image, { ...metadata, stored: true }];
    }));
    const encrypted = seal({ ...state, assets }, this.key);
    if (Buffer.byteLength(encrypted) > maxStateBytes)
      throw new AdminError(
        "작업본 용량이 가득 찼습니다. 저장한 변경을 먼저 공개하거나 오래된 작업본을 정리하세요.",
        413,
      );
    const entries = Object.entries({
      ...files,
      ...media,
      [statePath]: { content: encrypted, encoding: "utf-8" },
    });
    // One tree + one fast-forward commit: content, images and workspace change together.
    const tree = Object.keys(snapshot.blobs)
      .filter((file) => file.startsWith(draftMediaPrefix) && !retained.has(file))
      .map((file) => ({ path: file, mode: "100644", type: "blob", sha: null }));
    for (let index = 0; index < entries.length; index += blobUploadBatchSize) {
      const batch = entries.slice(index, index + blobUploadBatchSize);
      const uploaded = await Promise.all(batch.map(async ([file, value]) => {
        const blob = await this.api("/git/blobs", "POST", value);
        return { path: file, mode: "100644", type: "blob", sha: blob.sha };
      }));
      tree.push(...uploaded);
    }
    const nextTree = await this.api("/git/trees", "POST", {
      base_tree: snapshot.tree,
      tree,
    });
    const commit = await this.api("/git/commits", "POST", {
      message: Object.keys(files).length
        ? "content: publish LUDENS administrator changes"
        : "content: save encrypted administrator workspace",
      tree: nextTree.sha,
      parents: [expected],
    });
    try {
      await this.api(
        `/git/refs/heads/${encodeURIComponent(this.branch)}`,
        "PATCH",
        { sha: commit.sha, force: false },
      );
    } catch (error) {
      if (error instanceof AdminError && error.status === 409)
        throw new WorkspaceWriteConflict(error.message);
      throw error;
    }
    this.mediaCache().delete(this.cacheKey);
    return commit.sha;
  }
}
