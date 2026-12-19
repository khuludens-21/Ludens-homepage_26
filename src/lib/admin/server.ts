import "server-only";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import type { PathLike } from "node:fs";
import {
  prepareAdminImage,
  prepareAdminVariants,
} from "../../../website/lib/admin-media.mjs";
import { auth, googleConfigured } from "@/auth";
import type { Entry } from "./types";
import {
  AdminError,
  MAX_HERO_IMAGES,
  brandLogoFiles,
  countPendingChanges,
  draftImagePaths,
  discardWorkspaceConflict,
  isChanged,
  markPublished,
  newAssetPath,
  planWorkspace,
  pruneWorkspaceImages,
  publishedContent,
  publishedDescriptionImages,
  readSiteInfo,
  saveHeroImages,
  saveProjectGenreNames,
  saveSiteInfo,
  siteInfoHasConflict,
  saveItem,
  trashItem,
  workspaceContentRevision,
} from "../../../website/lib/admin-model.mjs";
import { projectGenreLabels } from "../../../website/lib/project-genres.mjs";
import {
  GitHubStore,
  WorkspaceWriteConflict,
  contentFiles,
  draftAssetPattern,
  hasStoredDraftMedia,
} from "../../../website/lib/admin-storage.mjs";
import {
  isAdminEmail,
  ADMIN_EMAIL,
  trustedMutation,
} from "../../../website/lib/admin-security.mjs";
import { validateContent } from "../../../website/lib/validate-content.mjs";

export { AdminError };
const assetURL = (image: string) => "/" + image.replace(/^\//, "");
function temporaryImagePaths(value: unknown): string[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.some((image) => typeof image !== "string"))
    throw new AdminError("업로드 파일 목록을 확인하세요.");
  return value.map(assetURL).filter((image) => draftAssetPattern.test(image));
}
function uploadSessionId(value: unknown): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "string" || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value))
    throw new AdminError("이미지 편집 세션을 확인하세요.");
  return value;
}
export async function adminContext() {
  const configured = googleConfigured();
  const session = configured ? await auth() : null;
  const authorized = Boolean(
    session?.user && isAdminEmail(session.user.email, ADMIN_EMAIL),
  );
  return {
    configured,
    authorized,
    name: authorized ? session?.user?.name || "관리자" : "",
    githubConfigured: Boolean(
      process.env.ADMIN_GITHUB_REPOSITORY &&
      process.env.ADMIN_GITHUB_BRANCH &&
      process.env.ADMIN_GITHUB_TOKEN &&
      process.env.ADMIN_CONTENT_KEY,
    ),
  };
}
export async function requireAdmin(request?: Request) {
  const context = await adminContext();
  if (!context.authorized)
    throw new AdminError("관리자 로그인이 필요합니다.", 401);
  if (request && !["GET", "HEAD"].includes(request.method)) {
    if (!trustedMutation(request, process.env.AUTH_URL))
      throw new AdminError("허용되지 않은 요청입니다.", 403);
  }
  return context;
}
export function storeFor(context: { githubConfigured: boolean }) {
  if (!context.githubConfigured)
    throw new AdminError("현재 콘텐츠 관리를 사용할 수 없습니다.", 503);
  return new GitHubStore({
    repository: process.env.ADMIN_GITHUB_REPOSITORY,
    branch: process.env.ADMIN_GITHUB_BRANCH,
    token: process.env.ADMIN_GITHUB_TOKEN,
    key: process.env.ADMIN_CONTENT_KEY,
  });
}
type AdminSnapshot = Awaited<ReturnType<GitHubStore["read"]>>;
const contentRevision = (snapshot: AdminSnapshot) =>
  workspaceContentRevision(snapshot.state, snapshot.source, snapshot.paths);
type AdminStore = ReturnType<typeof storeFor>;
async function withWorkspaceSnapshot<T>(
  store: AdminStore,
  expected: unknown,
  apply: (snapshot: AdminSnapshot) => Promise<T>,
): Promise<T> {
  const snapshot = await store.read();
  const originalContent = contentRevision(snapshot);
  // The store still compares its actual Git revision before writing.
  if (expected !== snapshot.revision && expected !== originalContent)
    throw new AdminError("다른 변경이 저장됐습니다. 목록을 새로 불러오세요.", 409);
  try {
    return await apply(snapshot);
  } catch (error) {
    if (!(error instanceof WorkspaceWriteConflict)) throw error;
    const latest = await store.read();
    if (latest.revision === snapshot.revision || contentRevision(latest) !== originalContent)
      throw error;
    return apply(latest);
  }
}
function mediaInWorkspace(snapshot: AdminSnapshot, value: string) {
  const image = assetURL(value);
  if (!image.startsWith("/assets/") || image.includes("..") || image.includes("\\")) return false;
  const publicPath = "public" + image;
  return hasStoredDraftMedia(snapshot, image) || snapshot.paths.has(publicPath);
}
export function publicWorkspace(snapshot: AdminSnapshot) {
  const { state, conflicts, publishable } = planWorkspace(
    snapshot.state, snapshot.source, (image) => mediaInWorkspace(snapshot, image),
  );
  const publishedSiteInfo = siteInfoHasConflict(state, snapshot.source)
    ? readSiteInfo(snapshot.source)
    : null;
  return {
    revision: contentRevision(snapshot),
    items: state.items.map((item: Omit<Entry, "pending">) => ({ ...item, pending: isChanged(item) })),
    pending: countPendingChanges(state),
    publishable,
    conflicts: [...conflicts.values()],
    heroImages:
      state.heroImages ?? snapshot.source.settings.hero_images,
    heroImagesPending: Boolean(state.heroImages),
    joinImages: state.joinImages ?? snapshot.source.settings.join_images ?? [],
    joinImagesPending: Boolean(state.joinImages),
    heroImageLimit: MAX_HERO_IMAGES,
    projectGenres: projectGenreLabels(
      snapshot.source.settings,
      state.projectGenres,
    ),
    projectGenresPending: Boolean(state.projectGenres?.length),
    siteInfo: readSiteInfo(snapshot.source, state.siteInfo?.draft),
    siteInfoPending: Boolean(state.siteInfo),
    publishedSiteInfo,
    lastPublishedAt: state.lastPublishedAt || null,
  };
}
export async function readJSON(request: Request, limit = 350000) {
  if (Number(request.headers.get("content-length") || 0) > limit)
    throw new AdminError("입력 용량이 너무 큽니다.", 413);
  const reader = request.body?.getReader();
  if (!reader) throw new AdminError("입력값이 없습니다.");
  const chunks = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) {
      await reader.cancel();
      throw new AdminError("입력 용량이 너무 큽니다.", 413);
    }
    chunks.push(value);
  }
  try {
    const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (body === null || typeof body !== "object" || Array.isArray(body))
      throw new Error("Expected a JSON object");
    return body;
  } catch {
    throw new AdminError("입력 형식이 올바르지 않습니다.");
  }
}
export async function mutate(request: Request) {
  const context = await requireAdmin(request),
    store = storeFor(context),
    body = await readJSON(request);
  return withWorkspaceSnapshot(store, body.revision, (snapshot) =>
    mutateSnapshot(store, snapshot, body),
  );
}
async function mutateSnapshot(
  store: AdminStore, snapshot: AdminSnapshot,
  body: Awaited<ReturnType<typeof readJSON>>,
) {
  const session = uploadSessionId(body.uploadSession);
  if (body.action === "discard-uploads") {
    const images = temporaryImagePaths(body.images);
    const message = "사용하지 않는 업로드를 정리했습니다.";
    const removed = pruneWorkspaceImages(snapshot.state, snapshot.source, { only: images, session });
    const revision = removed ? await store.write(snapshot, snapshot.state) : snapshot.revision;
    return { workspace: publicWorkspace({ ...snapshot, revision }), message };
  }
  const mediaExists = (image: string) => mediaInWorkspace(snapshot, image);
  const plan = planWorkspace(snapshot.state, snapshot.source, mediaExists);
  const { state, conflicts } = plan;
  const saveDraft = async (message = "작업본을 저장했습니다.") => {
    const revision = await store.write(snapshot, state);
    return {
      workspace: publicWorkspace({ ...snapshot, revision, state }),
      message,
    };
  };
  if (body.action === "save-project-genres") {
    if (conflicts.has("project-genres"))
      throw new AdminError("프로젝트 장르의 충돌을 먼저 해결하세요.", 409);
    saveProjectGenreNames(state, snapshot.source.settings, body.genres);
    return saveDraft();
  }
  const checkImage = (value: string, message: string) => {
    if (!mediaExists(value)) throw new AdminError(message);
  };
  const checkDraftImages = (draft: Entry["draft"]) => {
    const [thumbnail, ...bodyImages] = draftImagePaths(draft);
    checkImage(thumbnail, "썸네일 이미지를 업로드하세요.");
    for (const image of bodyImages) checkImage(image, "설명에 추가한 사진을 다시 업로드하세요.");
  };
  let discardedImages: Set<string> | null = null;
  if (body.action === "save") {
    if (conflicts.has("project-genres") && body.item?.addedGenres?.length)
      throw new AdminError("프로젝트 장르의 충돌을 먼저 해결하세요.", 409);
    const item = saveItem(state, body.item, snapshot.source.settings);
    checkDraftImages(item.draft);
  } else if (body.action === "save-hero-images" || body.action === "save-join-images") {
    const area = body.action === "save-hero-images" ? "hero" : "join";
    const photoConflict = conflicts.get(`${area}-images`);
    if (photoConflict && !photoConflict.missingMedia)
      throw new AdminError("홈 화면 사진의 충돌을 먼저 해결하세요.", 409);
    saveHeroImages(state, snapshot.source.settings, body.images, area);
    for (const photo of state[area === "hero" ? "heroImages" : "joinImages"] ?? [])
      checkImage(photo.image, "홈 화면 사진을 다시 업로드하세요.");
  } else if (body.action === "save-site-info") {
    saveSiteInfo(state, snapshot.source, body.siteInfo);
    for (const sponsor of state.siteInfo?.draft.sponsors ?? [])
      checkImage(sponsor.web_image, "후원사 로고를 다시 업로드하세요.");
    for (const file of brandLogoFiles(state.siteInfo?.draft.logos)) {
      if (!mediaExists(file)) throw new AdminError("다운로드 로고의 AI 파일 또는 미리보기를 다시 업로드하세요.");
    }
  } else if (body.action === "discard-site-info") {
    delete state.siteInfo;
  } else if (body.action === "discard-conflict") {
    discardedImages = new Set([
      ...discardWorkspaceConflict(plan, body.key).map(assetURL),
      ...temporaryImagePaths(body.images),
    ]);
  } else if (body.action === "trash" || body.action === "restore") {
    const item = trashItem(state, body.kind, body.id, body.action === "restore");
    if (body.action === "restore")
      checkDraftImages(item.draft);
  } else if (body.action === "publish") {
    if (!plan.publishable)
      throw new AdminError("반영할 수 있는 변경이 없습니다. 대기 중인 충돌이나 작업본을 확인하세요.", 409);
    const data = publishedContent(state, snapshot.source, plan);
    const imageFiles: Record<string, { content: string; encoding: string }> =
      {};
    // Existing photos retain their manifest; each newly published upload receives
    // mobile/tablet derivatives in the same atomic commit as its content.
    data.imageVariants = { ...data.imageVariants };
    const responsiveImages = new Set<string>(
      [...data.projects, ...data.activities, ...data.settings.hero_images, ...(data.settings.join_images ?? [])].map((item) => assetURL(item.image)),
    );
    for (const image of publishedDescriptionImages(data)) responsiveImages.add(assetURL(image));
    const publicImages = new Set<string>([
      ...responsiveImages,
      ...data.sponsors.sponsors.map((sponsor: { web_image: string }) => assetURL(sponsor.web_image)),
      ...brandLogoFiles(data.settings.brand_logos).map(assetURL),
    ]);
    const pendingImages = [...publicImages].filter((image) => hasStoredDraftMedia(snapshot, image));
    const batchSize = 4;
    for (let index = 0; index < pendingImages.length; index += batchSize) {
      const preparedImages = await Promise.all(pendingImages.slice(index, index + batchSize).map(async (image) => {
        const pending = await store.readDraftMedia(snapshot, image);
        if (!pending) throw new AdminError("공개할 파일을 읽을 수 없습니다.", 503);
        const prepared = responsiveImages.has(image) ? await prepareAdminVariants(pending, image) : null;
        return { image, pending, prepared };
      }));
      for (const { image, pending, prepared } of preparedImages) {
        imageFiles["public" + image] = { content: pending.toString("base64"), encoding: "base64" };
        if (!prepared) continue;
        data.imageVariants[image] = prepared.variants;
        Object.assign(imageFiles, prepared.files);
      }
    }
    const availableMedia = (value: string) =>
      mediaExists(value) || Boolean(imageFiles["public" + assetURL(value)]);
    // Removed originals and derivatives can leave stale entries in the image
    // manifest. The original is still checked wherever public content uses it.
    for (const [image, variants] of Object.entries(data.imageVariants) as [
      string, { src: string }[],
    ][]) {
      if (!Array.isArray(variants) || !variants.length) continue;
      const existing = availableMedia(image)
        ? variants.filter((variant) => availableMedia(variant.src))
        : [];
      if (existing.length) data.imageVariants[image] = existing;
      else delete data.imageVariants[image];
    }
    const available = (absolute: PathLike) => {
      const relative = path
        .relative(path.join(process.cwd(), "public"), String(absolute))
        .replaceAll("\\", "/");
      return availableMedia("/" + relative);
    };
    validateContent(data, { root: process.cwd(), fileExists: available });
    const files: Record<string, { content: string; encoding: string }> = {
      ...imageFiles,
    };
    for (const [key, file] of Object.entries(contentFiles)) {
      const field = key as keyof typeof data;
      if (isDeepStrictEqual(data[field], snapshot.source[key])) {
        // Keep the committed key order for the workspace baseline hash.
        data[field] = snapshot.source[key];
        continue;
      }
      files[`website/content/${file}.json`] = {
        content: JSON.stringify(data[field], null, 2) + "\n",
        encoding: "utf-8",
      };
    }
    const next = markPublished(state, data, conflicts);
    for (const image of pendingImages) {
      delete next.assets[image].data;
      delete next.assets[image].stored;
    }
    const revision = await store.write(snapshot, next, files);
    const paths = new Set(snapshot.paths);
    for (const file of Object.keys(files))
      if (file.startsWith("public/")) paths.add(file);
    return {
      workspace: publicWorkspace({
        ...snapshot,
        revision,
        source: data,
        state: next,
        paths,
      }),
      message: !Object.keys(files).length
        ? "공개본과 같은 작업본을 정리했습니다."
        : conflicts.size || next.siteInfo
          ? "공개 데이터 커밋을 만들었습니다. 반영 대기 작업본은 보관했습니다."
          : "공개 데이터 커밋을 만들었습니다. 사이트 표시에는 배포 완료가 필요합니다.",
    };
  } else throw new AdminError("지원하지 않는 작업입니다.");
  pruneWorkspaceImages(state, snapshot.source, { only: discardedImages, session });
  return saveDraft(
    body.action === "discard-site-info" || body.action === "discard-conflict"
      ? "선택한 작업본을 최신 공개본으로 되돌렸습니다." : undefined,
  );
}
export async function upload(request: Request) {
  const context = await requireAdmin(request),
    store = storeFor(context);
  const body = await readJSON(request, 4300000);
  const session = uploadSessionId(body.uploadSession);
  const illustrator = body.format === "ai";
  const prefix = illustrator
    ? /^data:[\w/+.:-]*;base64,/
    : /^data:image\/(?:png|jpeg|webp);base64,/;
  if (
    typeof body.data !== "string" ||
    !prefix.test(body.data)
  )
    throw new AdminError(illustrator ? "AI 원본 파일로 올려주세요." : "JPG, PNG, WebP 이미지로 올려주세요.");
  const keep = temporaryImagePaths(body.keepImages);
  const image = newAssetPath(illustrator ? "ai" : "webp");
  const bytes = Buffer.from(body.data.slice(body.data.indexOf(",") + 1), "base64");
  if (illustrator) {
    if (bytes.length > 3 * 1024 * 1024)
      throw new AdminError("AI 파일은 3MB 이하로 올려주세요.");
    if (!/^(?:%PDF-|%!PS-Adobe-)/.test(bytes.toString("ascii", 0, 12)))
      throw new AdminError("Illustrator에서 저장한 AI 원본 파일로 올려주세요.");
  }
  let result: { data: Buffer; info: { width: number; height: number } } | undefined;
  return withWorkspaceSnapshot(store, body.revision, async (snapshot) => {
    result ??= illustrator
      ? { data: bytes, info: { width: 0, height: 0 } }
      : await prepareAdminImage(bytes);
    // Reclaim replaced files and expired uploads within the new write.
    pruneWorkspaceImages(snapshot.state, snapshot.source, { keep, session });
    const { width, height } = result.info;
    const uploadedAt = Date.now();
    for (const path of keep) {
      const asset = snapshot.state.assets[path];
      if (session && asset?.uploadSession === session) asset.uploadedAt = uploadedAt;
    }
    snapshot.state.assets[image] = {
      data: result.data.toString("base64"),
      width,
      height,
      ...(session && { uploadSession: session, uploadedAt }),
    };
    await store.write(snapshot, snapshot.state);
    return { revision: contentRevision(snapshot), image, width, height };
  });
}
export async function media(request: Request) {
  const context = await requireAdmin(),
    image = new URL(request.url).searchParams.get("path") || "";
  const bytes = await storeFor(context).readMedia(image);
  return new Response(bytes, {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
export function errorResponse(error: unknown) {
  if (error instanceof AdminError)
    return Response.json(
      { error: error.message },
      { status: error.status, headers: { "Cache-Control": "no-store" } },
    );
  console.error(
    "Admin request failed",
    error instanceof Error ? error.name : "UnknownError",
  );
  return Response.json(
    { error: "작업을 완료하지 못했습니다. 잠시 후 다시 시도하세요." },
    { status: 500, headers: { "Cache-Control": "no-store" } },
  );
}
