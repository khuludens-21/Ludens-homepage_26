import { createHash, randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import { descriptionImages, MAX_DESCRIPTION_BLOCKS, youtubeVideoID } from "../../public/detail-content.mjs";
import {
  mergeProjectGenres,
  parseProjectGenres,
  projectGenreLabels,
} from "./project-genres.mjs";

export const MAX_HERO_IMAGES = 12;

export class AdminError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}
export const categories = {
  seminar: "세미나",
  study: "스터디",
  event: "행사",
  community: "친목활동",
  academic: "학술활동",
  other: "기타",
};
const text = z.string().trim().max(20000);
const short = z.string().trim().min(1).max(200);
const id = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  .max(90);
const url = z
  .string()
  .max(2000)
  .url()
  .refine((v) => new URL(v).protocol === "https:", "https 주소를 입력하세요");
const image = z
  .string()
  .regex(/^\/?assets\/[a-zA-Z0-9_./-]+\.(?:webp|png|jpe?g|gif|svg)$/)
  .refine((v) => !v.includes(".."), "잘못된 이미지 경로");
const homePhotosSchema = z
  .array(
    z.object({
      image,
      alt: short,
      position: z
        .string()
        .regex(/^center(?: (?:100|[0-9]{1,2})%)?$/)
        .optional(),
    }),
  )
  .max(MAX_HERO_IMAGES);
const homePhotoGroups = {
  hero: { draft: "heroImages", baseline: "heroImagesBaseline", setting: "hero_images", key: "hero-images", title: "홈 상단 사진", min: 2 },
  join: { draft: "joinImages", baseline: "joinImagesBaseline", setting: "join_images", key: "join-images", title: "홈 하단 지원 사진", min: 1 },
};
const photoGroups = Object.values(homePhotoGroups);
const siteURL = z.string().trim().max(2000).pipe(z.url({ protocol: /^https?$/ }));
const sponsorSchema = z.object({
  id,
  name: short,
  url: siteURL,
  web_image: image,
  width: z.number().int().positive().max(20000),
  height: z.number().int().positive().max(20000),
  suggested_surface: z.enum(["light", "dark"]),
});
export const brandLogosSchema = z.array(z.object({
  id,
  name: short,
  file: z.string()
    .regex(/^\/assets\/(?:brand|admin)\/[a-zA-Z0-9_-]+\.ai$/),
  filename: z.string().trim().max(200)
    .regex(/^[^<>:"/\\|?*\p{Cc}]+\.ai$/iu),
  preview: image.optional(),
  surface: z.enum(["light", "dark"]),
})).refine((logos) => new Set(logos.map((logo) => logo.id)).size === logos.length);

export const defaultBrandColors = ["#79c3a0", "#dbe46e"];
const brandColorSchema = z.string().length(7).regex(/^#[0-9a-f]{6}$/i).toLowerCase();
export const brandColorsSchema = z.array(brandColorSchema);
const legacyLogoDesignCreditSchema = z.string().trim().max(200);
export const creditListSchema = z.array(z.object({
  name: short,
  url: z.string().trim().pipe(z.literal("").or(siteURL)),
}));

function creditsFromNames(names, existing = []) {
  if (names === existing.map(({ name }) => name).join(", ")) return existing;
  return names.split(",").map((name) => name.trim()).filter(Boolean).map((name) => ({
    name,
    url: existing.find((credit) => credit.name === name)?.url ?? "",
  }));
}

export function readLogoDesignCredits(settings) {
  return creditListSchema.parse(settings.logo_design_credits ??
    creditsFromNames(legacyLogoDesignCreditSchema.parse(settings.logo_design_credit ?? "")));
}

export function readSiteCredits(settings) {
  return creditListSchema.parse(settings.site_credits ?? [{ name: "최현아", url: "" }]);
}

/** @param {{file: string, preview?: string}[] | undefined} logos */
export function brandLogoFiles(logos) {
  return (logos ?? []).flatMap(({ file, preview }) => preview ? [file, preview] : [file]);
}

export const siteInfoSchema = z.object({
  president: z.object({ name: short, url: z.string().trim().pipe(z.literal("").or(siteURL)) }),
  email: z.string().trim().max(254).pipe(z.email()),
  sponsors: z.array(sponsorSchema).refine(
    (entries) => new Set(entries.map((entry) => entry.id)).size === entries.length,
  ),
  applicationURL: z.string().trim().max(2000)
    .regex(/^https:\/\/[^\s\\]+$/i)
    .pipe(z.url({ protocol: /^https$/ }))
    .refine((value) => {
      const address = new URL(value);
      return !address.username && !address.password;
    }),
  homeStats: z.array(z.object({ label: short, value: short })).optional(),
  logos: brandLogosSchema.optional(),
  brandColors: brandColorsSchema.optional(),
  logoDesignCredit: legacyLogoDesignCreditSchema.optional(),
  logoDesignCredits: creditListSchema.optional(),
  siteCredits: creditListSchema.optional(),
});
const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(
    (v) =>
      !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().startsWith(v),
    "날짜를 확인하세요",
  );
const fact = z.object({ label: short, value: text.min(1) });
const section = z.object({ title: short, body: text.min(1) });
export const descriptionBlocksSchema = z.array(z.discriminatedUnion("type", [
  z.object({ type: z.literal("text"), text: text.min(1).max(4000) }),
  z.object({
    type: z.literal("image"),
    image,
    alt: short,
    image_width: z.number().int().positive().max(20000),
    image_height: z.number().int().positive().max(20000),
  }),
  z.object({
    type: z.literal("youtube"),
    url: url.refine((value) => youtubeVideoID(value) !== null, "YouTube 동영상 주소를 입력하세요."),
  }),
])).max(MAX_DESCRIPTION_BLOCKS).optional();
const detail = z.object({
  introduction: text.min(1),
  descriptionBlocks: descriptionBlocksSchema,
  planning: text.optional(),
  planning_title: text.optional(),
  gameplay: text.optional(),
  features: z
    .array(z.string().trim().max(200))
    .max(30)
    .transform((values) => values.filter(Boolean))
    .optional(),
  facts: z.array(fact).max(30).optional(),
  systems: z.array(section).max(30).optional(),
  development: z.array(section).max(30).optional(),
  milestones: z
    .array(z.object({ label: short, body: text.min(1) }))
    .max(30)
    .optional(),
});
const award = z.object({
  year: z.number().int().min(2021).max(2200),
  award: short,
  event: short,
});
const project = z.object({
  id,
  title: short,
  description: text.min(1).max(600),
  image,
  categories: z.array(id).min(1),
  tags: z
    .array(text.max(200))
    .max(20)
    .transform((values) => values.filter(Boolean)),
  links: z.record(z.string().regex(/^[a-zA-Z0-9 _-]{1,40}$/), url),
  image_width: z.number().int().positive().max(20000),
  image_height: z.number().int().positive().max(20000),
});
const activity = z.object({
  id,
  title: short,
  description: text,
  descriptionBlocks: descriptionBlocksSchema,
  image,
  image_width: z.number().int().positive().max(20000).optional(),
  image_height: z.number().int().positive().max(20000).optional(),
  categoryId: z.enum(Object.keys(categories)),
  generationNumbers: z.array(z.number().int().min(1).max(1000)).min(1).max(20),
  dateStart: date,
  dateEnd: date.nullable().optional(),
  externalLinks: z
    .array(z.object({ label: short, url }))
    .max(10)
    .optional(),
});
export const saveSchema = z.object({
  create: z.boolean().optional(),
  kind: z.enum(["activity", "project"]),
  id,
  visibility: z.enum(["public", "hidden"]),
  record: z.unknown(),
  detail: z.unknown().optional(),
  awards: z.array(award).max(50).optional(),
  addedGenres: z.unknown().optional(),
  removePreviewVideo: z.boolean().optional(),
});
export const digest = (value) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");
export const sourceDigest = (data) =>
  digest({
    projects: data.projects,
    activities: data.activities,
    projectDetails: data.projectDetails,
    awards: data.awards,
    settings: data.settings,
  });
export function workspaceContentRevision(state, source, paths) {
  const content = { ...state };
  delete content.assets;
  const publicMedia = Array.from(paths ?? []).filter((file) => file.startsWith("public/assets/")).sort();
  return digest({ content, source, publicMedia });
}
export const itemKey = (item) => `${item.kind}:${item.id}`;
export function draftImagePaths(draft) {
  if (!draft) return [];
  return [draft.record.image, ...descriptionImages(draft.record.descriptionBlocks), ...descriptionImages(draft.detail?.descriptionBlocks)];
}

export function publishedDescriptionImages(source) {
  return [
    ...source.activities.flatMap((record) => descriptionImages(record.descriptionBlocks)),
    ...Object.values(source.projectDetails).flatMap((detail) => descriptionImages(detail.descriptionBlocks)),
  ];
}
function publishedItems(data) {
  return [
      ...data.activities.map((record) => ({
        kind: "activity",
        id: record.id,
        draft: { record, visibility: "public" },
        published: { record, visibility: "public" },
        deleted: false,
      })),
      ...data.projects.map((record) => {
        const snapshot = {
          record,
          detail: data.projectDetails[record.id],
          awards: data.awards.filter((a) => a.project_id === record.id),
          visibility: "public",
        };
        return {
          kind: "project",
          id: record.id,
          draft: snapshot,
          published: snapshot,
          deleted: false,
        };
      }),
  ];
}
export function seedWorkspace(data) {
  return {
    version: 1,
    baseline: sourceDigest(data),
    assets: {},
    items: publishedItems(data),
  };
}
export function saveItem(state, input, settings) {
  const parsed = saveSchema.safeParse(input);
  if (!parsed.success)
    throw new AdminError("필수 항목과 입력 형식을 확인하세요.");
  const value = parsed.data;
  const index = state.items.findIndex(
    (item) => item.kind === value.kind && item.id === value.id,
  );
  const current = index < 0 ? null : state.items[index];
  if (value.create === true && current)
    throw new AdminError(
      "이미 사용 중인 주소 ID입니다. 다른 ID를 입력하세요.",
      409,
    );
  if (value.create === false && !current)
    throw new AdminError(
      "수정할 항목을 찾을 수 없습니다. 목록을 새로 불러오세요.",
      404,
    );
  if (!current && value.kind === "activity" && state.items.some((item) =>
    item.kind === "activity" &&
    (item.draft.record.sourceId === value.id || item.published?.record.sourceId === value.id),
  )) {
    throw new AdminError("이 주소 ID는 기존 활동 링크에서 사용 중입니다. 다른 ID를 입력하세요.", 409);
  }
  if (current?.deleted) throw new AdminError("휴지통에서 먼저 복원하세요.");
  let addedGenres = [];
  if (value.kind === "project") {
    const existing = projectGenreLabels(settings, state.projectGenres);
    try {
      addedGenres = parseProjectGenres(
        value.addedGenres === undefined ? [] : value.addedGenres,
        existing,
      );
    } catch (error) {
      throw new AdminError(error.message);
    }
    if (addedGenres.some(({ id }) => Object.hasOwn(existing, id)))
      throw new AdminError("이미 등록된 프로젝트 장르입니다.");
  }
  let record, projectDetail;
  try {
    record = (value.kind === "project" ? project : activity).parse(
      value.record,
    );
    if (record.id !== value.id) throw new Error("ID mismatch");
    if (value.kind === "project") projectDetail = detail.parse(value.detail);
  } catch (error) {
    const issue = error.issues?.[0];
    throw new AdminError(
      issue
        ? `${issue.path.join(" · ")}: ${issue.message}`
        : "입력값을 확인하세요.",
    );
  }
  if (value.kind === "project") {
    const allowedGenres = projectGenreLabels(settings, [
      ...(state.projectGenres ?? []),
      ...addedGenres,
    ]);
    if (
      new Set(record.categories).size !== record.categories.length ||
      !record.categories.every((category) => Object.hasOwn(allowedGenres, category))
    )
      throw new AdminError("등록된 장르를 선택하세요.");
  }
  const previous = current?.draft;
  const activityDatesChanged = value.kind === "activity" &&
    (!previous?.record.date || previous.record.dateStart !== record.dateStart ||
      (previous.record.dateEnd ?? null) !== (record.dateEnd ?? null));
  if (value.kind === "activity") {
    if (record.dateEnd && record.dateEnd < record.dateStart)
      throw new AdminError("종료일이 시작일보다 빠릅니다.");
    record.category = categories[record.categoryId];
    record.cohorts = record.generationNumbers.map((n) => `${n}기`);
    record.date = activityDatesChanged
      ? record.dateStart.replaceAll("-", ".") +
        (record.dateEnd ? ` – ${record.dateEnd.replaceAll("-", ".")}` : "")
      : previous.record.date;
    if (previous?.record.description?.trim() === record.description)
      record.description = previous.record.description;
  }
  if (
    value.kind === "project" &&
    (!previous || previous.record.description !== record.description)
  )
    record.home_description = record.description;
  const draftRecord = { ...previous?.record, ...record };
  if (activityDatesChanged) delete draftRecord.date_as_recorded;
  if (value.kind === "project" && value.removePreviewVideo)
    delete draftRecord.video;
  const entry = {
    kind: value.kind,
    id: value.id,
    deleted: false,
    updatedAt: new Date().toISOString(),
    published: current?.published || null,
    draft: {
      record: draftRecord,
      visibility: value.visibility,
      ...(value.kind === "project"
        ? {
            detail: { ...previous?.detail, ...projectDetail },
            awards: (value.awards || []).map((award) => {
              const oldAward = previous?.awards?.find(
                (old) =>
                  old.year === award.year &&
                  old.award === award.award &&
                  old.event === award.event,
              );
              return {
                ...oldAward,
                ...award,
                project_id: value.id,
                project: previous?.record.title === record.title
                  ? oldAward?.project ?? record.title
                  : record.title,
              };
            }),
          }
        : {}),
    },
  };
  if (index < 0) state.items.unshift(entry);
  else state.items[index] = entry;
  if (addedGenres.length) {
    if (!Object.hasOwn(state, "projectGenresBaseline"))
      state.projectGenresBaseline = digest(projectGenreLabels(settings));
    state.projectGenres = [...(state.projectGenres ?? []), ...addedGenres];
  }
  return entry;
}
export function trashItem(state, kind, id, restore = false) {
  const item = state.items.find((item) => item.kind === kind && item.id === id);
  if (!item) throw new AdminError("항목을 찾을 수 없습니다.", 404);
  item.deleted = !restore;
  item.updatedAt = new Date().toISOString();
  return item;
}
export function isChanged(item) {
  return item.deleted
    ? Boolean(item.published)
    : !item.published && item.draft.visibility === "hidden"
      ? false
      : !isDeepStrictEqual(item.draft, item.published);
}
export function countPendingChanges(state) {
  return (
    state.items.filter(isChanged).length +
    photoGroups.filter(({ draft }) => state[draft]).length +
    Number(Boolean(state.projectGenres?.length)) +
    Number(Boolean(state.siteInfo))
  );
}
export function readSiteInfo(source, draft = {}) {
  const content = source.sponsors;
  const { logoDesignCredit, ...currentDraft } = draft;
  const logoDesignCredits = readLogoDesignCredits(source.settings);
  return {
    president: {
      name: content.president?.name ?? "",
      url: content.president?.url ?? "",
    },
    email: content.inquiry.contact.email,
    sponsors: content.sponsors.map(
      ({ id, name, url, web_image, width, height, suggested_surface }) =>
        ({ id, name, url, web_image, width, height, suggested_surface }),
    ),
    applicationURL: content.application.url,
    homeStats: (source.settings.home_stats ?? []).map(({ label, value }) => ({ label, value })),
    logos: brandLogosSchema.parse(source.settings.brand_logos ?? []),
    brandColors: brandColorsSchema.parse(source.settings.brand_colors ?? defaultBrandColors),
    logoDesignCredits: logoDesignCredit === undefined
      ? logoDesignCredits : creditsFromNames(logoDesignCredit, logoDesignCredits),
    siteCredits: readSiteCredits(source.settings),
    ...currentDraft,
  };
}
export function siteInfoHasConflict(state, source) {
  const saved = state.siteInfo;
  if (!saved) return false;
  // Older drafts only hashed the fields that were editable at the time.
  const published = readSiteInfo(source);
  const logoDesignCredit = source.settings.logo_design_credits === undefined
    ? legacyLogoDesignCreditSchema.parse(source.settings.logo_design_credit ?? "")
    : published.logoDesignCredits.map(({ name }) => name).join(", ");
  const baseline = Object.fromEntries(Object.entries({ ...published, logoDesignCredit })
    .filter(([key]) => Object.hasOwn(saved.draft, key)));
  return saved.baseline !== digest(baseline);
}
export function saveSiteInfo(state, source, input) {
  const parsed = siteInfoSchema.safeParse(input);
  if (!parsed.success) {
    if (parsed.error.issues.some(({ path }) => path[0] === "applicationURL"))
      throw new AdminError("지원하기 링크를 확인하세요. https://로 시작하는 주소를 입력해야 합니다.");
    if (parsed.error.issues.some(({ path }) => path[0] === "homeStats"))
      throw new AdminError("홈 통계 카드의 제목과 표시값을 입력하세요.");
    if (parsed.error.issues.some(({ path }) => path[0] === "logos"))
      throw new AdminError("다운로드할 로고의 이름, AI 파일과 미리보기 설정을 확인하세요.");
    if (parsed.error.issues.some(({ path }) => path[0] === "brandColors"))
      throw new AdminError("루덴스 컬러는 #으로 시작하는 6자리 HEX 코드로 입력하세요.");
    if (parsed.error.issues.some(({ path }) => ["logoDesignCredit", "logoDesignCredits", "siteCredits"].includes(String(path[0]))))
      throw new AdminError("크레딧 이름과 링크를 확인하세요. 링크는 http:// 또는 https:// 주소를 입력하세요.");
    throw new AdminError("회장 이름과 링크, 문의 이메일, 후원사 이름·웹 주소·로고를 확인하세요.");
  }
  const published = readSiteInfo(source);
  // An editor tab opened before deployment does not send the new field.
  const homeStats = parsed.data.homeStats ?? state.siteInfo?.draft.homeStats ?? published.homeStats;
  if (homeStats.length !== published.homeStats.length)
    throw new AdminError("홈 통계 카드 개수를 확인하세요.");
  const logos = parsed.data.logos ?? state.siteInfo?.draft.logos ?? published.logos;
  const brandColors = parsed.data.brandColors ?? state.siteInfo?.draft.brandColors ?? published.brandColors;
  const { logoDesignCredit, ...inputDraft } = parsed.data;
  const saved = readSiteInfo(source, state.siteInfo?.draft);
  const logoDesignCredits = inputDraft.logoDesignCredits ?? (logoDesignCredit === undefined
    ? saved.logoDesignCredits : creditsFromNames(logoDesignCredit, saved.logoDesignCredits));
  const siteCredits = inputDraft.siteCredits ?? saved.siteCredits;
  const draft = { ...published, ...inputDraft, homeStats, logos, brandColors, logoDesignCredits, siteCredits };
  const baseline = digest(published);
  if (digest(draft) === baseline) delete state.siteInfo;
  else {
    if (siteInfoHasConflict(state, source))
      throw new AdminError("공개 사이트 정보가 변경됐습니다. 목록을 새로 불러온 후 사이트 정보에서 최신 공개본을 확인하세요.", 409);
    state.siteInfo = { baseline, draft };
  }
}
export function saveHeroImages(state, settings, input, area = "hero") {
  const group = homePhotoGroups[area];
  const parsed = homePhotosSchema.min(group.min).safeParse(input);
  if (!parsed.success)
    throw new AdminError(`${group.title}과 사진 설명을 확인하세요.`);
  const images = parsed.data;
  if (
    new Set(images.map(({ image }) => image.replace(/^\//, ""))).size !==
    images.length
  )
    throw new AdminError("서로 다른 홈 화면 사진을 선택하세요.");
  const baseline = digest(settings[group.setting] ?? []);
  if (digest(images) === baseline) {
    delete state[group.draft];
    delete state[group.baseline];
  } else {
    if (!Object.hasOwn(state, group.baseline))
      state[group.baseline] = baseline;
    state[group.draft] = images;
  }
}
export function saveProjectGenreNames(state, settings, input) {
  const existing = projectGenreLabels(settings, state.projectGenres);
  let edits;
  try {
    edits = parseProjectGenres(input, existing);
  } catch (error) {
    throw new AdminError(error.message);
  }
  if (edits.some(({ id }) => !Object.hasOwn(existing, id)))
    throw new AdminError("수정할 장르를 찾을 수 없습니다.");

  const published = projectGenreLabels(settings);
  const pending = mergeProjectGenres(state.projectGenres, edits)
    .filter(({ id, label }) => published[id] !== label);
  if (pending.length) {
    if (!Object.hasOwn(state, "projectGenresBaseline"))
      state.projectGenresBaseline = digest(published);
    state.projectGenres = pending;
  } else {
    delete state.projectGenres;
    delete state.projectGenresBaseline;
  }
}
const publicDraft = (item) =>
  item.deleted || item.draft.visibility === "hidden" ? null : item.draft;

/** @param {any} workspace @param {any} source @param {(file: string) => boolean} [mediaExists] */
export function planWorkspace(workspace, source, mediaExists = () => true) {
  const latest = new Map(publishedItems(source).map((item) => [itemKey(item), item]));
  const remaining = new Set(latest.keys());
  const conflicts = new Map();
  const baseline = sourceDigest(source);
  const originalSourceMatches = baseline === workspace.baseline;
  const state = { ...workspace, baseline };
  const latestGenres = digest(projectGenreLabels(source.settings));
  // Older workspaces only have the overall hash. Record that the original
  // setting is unknown when that hash no longer matches.
  for (const group of photoGroups) {
    if (!state[group.draft]) continue;
    const latestPhotos = digest(source.settings[group.setting] ?? []);
    if (!Object.hasOwn(state, group.baseline))
      state[group.baseline] = originalSourceMatches ? latestPhotos : null;
    if (state[group.baseline] !== latestPhotos)
      conflicts.set(group.key, { key: group.key, title: group.title });
  }
  if (state.projectGenres?.length && !Object.hasOwn(state, "projectGenresBaseline"))
    state.projectGenresBaseline = originalSourceMatches ? latestGenres : null;

  if (state.projectGenres?.length && state.projectGenresBaseline !== latestGenres)
    conflicts.set("project-genres", { key: "project-genres", title: "프로젝트 장르" });
  const genres = projectGenreLabels(source.settings, conflicts.has("project-genres") ? [] : state.projectGenres);
  state.items = workspace.items.flatMap((item) => {
    const key = itemKey(item);
    const current = latest.get(key)?.published ?? null;
    remaining.delete(key);
    if (!isDeepStrictEqual(item.published, current)) {
      if (isDeepStrictEqual(publicDraft(item), current))
        return [{ ...item, published: current }];
      if (item.published && !isChanged(item))
        return current ? [{ ...item, published: current, draft: current }] : [];
      conflicts.set(key, { key, title: item.draft.record.title });
    }
    if (
      item.kind === "project" && isChanged(item) && publicDraft(item) &&
      item.draft.record.categories.some((category) => !Object.hasOwn(genres, category))
    ) conflicts.set(key, { key, title: item.draft.record.title });
    return [item];
  });
  state.items.unshift(...Array.from(remaining, (key) => latest.get(key)));
  const holdMissingMedia = (key, title, paths) => {
    if (conflicts.has(key)) return;
    const missingMedia = [...new Set(paths.filter((file) => !mediaExists(file)))];
    if (missingMedia.length) conflicts.set(key, { key, title, missingMedia });
  };
  for (const item of state.items) {
    const draft = publicDraft(item);
    if (!draft || !isChanged(item)) continue;
    const { video, title } = draft.record;
    const paths = draftImagePaths(draft);
    if (video) paths.push(video);
    holdMissingMedia(itemKey(item), title, paths);
  }
  for (const { draft, key, title } of photoGroups)
    if (state[draft])
      holdMissingMedia(key, title, state[draft].map(({ image }) => image));
  const siteInfoConflict = siteInfoHasConflict(state, source);
  if (state.siteInfo && !siteInfoConflict)
    holdMissingMedia("site-info", "사이트 정보", [
      ...state.siteInfo.draft.sponsors.map(({ web_image }) => web_image),
      ...brandLogoFiles(state.siteInfo.draft.logos),
    ]);
  const publishable = state.items.filter((item) => isChanged(item) && !conflicts.has(itemKey(item))).length +
    photoGroups.filter(({ draft, key }) => state[draft] && !conflicts.has(key)).length +
    Number(Boolean(state.projectGenres?.length) && !conflicts.has("project-genres")) +
    Number(Boolean(state.siteInfo) && !siteInfoConflict && !conflicts.has("site-info"));
  return { state, latest, conflicts, publishable };
}

export function discardWorkspaceConflict(plan, key) {
  if (!plan.conflicts.has(key))
    throw new AdminError("해결할 충돌을 찾을 수 없습니다. 목록을 새로 불러오세요.", 409);
  const { state, latest } = plan;
  const photoGroup = photoGroups.find((group) => group.key === key);
  if (photoGroup) {
    const images = state[photoGroup.draft].map((photo) => photo.image);
    delete state[photoGroup.draft];
    delete state[photoGroup.baseline];
    return images;
  }
  if (key === "project-genres") {
    delete state.projectGenres;
    delete state.projectGenresBaseline;
    return [];
  }
  if (key === "site-info") {
    const images = [
      ...state.siteInfo.draft.sponsors.map(({ web_image }) => web_image),
      ...brandLogoFiles(state.siteInfo.draft.logos),
    ];
    delete state.siteInfo;
    return images;
  }
  const published = latest.get(key);
  const original = state.items.find((item) => itemKey(item) === key);
  state.items = state.items.flatMap((item) =>
    itemKey(item) === key ? (published ? [published] : []) : [item],
  );
  return draftImagePaths(original.draft);
}
function mergePublishedAwards(published, projectAwards) {
  const identity = ({ project_id, year, event, award }) =>
    JSON.stringify([project_id, year, event, award]);
  const byIdentity = new Map();
  for (const entry of projectAwards) {
    const key = identity(entry);
    if (!byIdentity.has(key)) byIdentity.set(key, []);
    byIdentity.get(key).push(entry);
  }
  const awards = published.flatMap((entry) => {
    if (entry.project_id === null) return [entry];
    const current = byIdentity.get(identity(entry))?.shift();
    return current ? [current] : [];
  });
  for (const group of byIdentity.values()) {
    for (const entry of group) {
      const before = awards.findIndex((award) => award.year < entry.year);
      awards.splice(before < 0 ? awards.length : before, 0, entry);
    }
  }
  return awards;
}
export function publishedContent(workspace, source, plan = planWorkspace(workspace, source)) {
  const { state, conflicts, latest } = plan;
  const edited = new Map(state.items.map((item) => [itemKey(item), item]));
  const orderedActive = (kind) => {
    const localKeys = state.items.filter((item) => item.kind === kind).map(itemKey);
    const publicKeys = [...latest.values()].filter((item) => item.kind === kind).map(itemKey);
    // Keep retained positions in the workspace, unless the public order was
    // changed separately in Git.
    const keys = isDeepStrictEqual(localKeys.filter((key) => latest.has(key)), publicKeys)
      ? localKeys
      : [...localKeys.filter((key) => !latest.has(key)), ...publicKeys];
    return keys
      .map((key) => conflicts.has(key) ? latest.get(key) : edited.get(key))
      .filter((item) => item && publicDraft(item));
  };
  const activeProjects = orderedActive("project");
  const projects = activeProjects.map((item) => item.draft.record);
  const activities = orderedActive("activity").map((item) => item.draft.record);
  const projectDetails = Object.fromEntries(
    activeProjects.map((item) => [item.id, item.draft.detail]),
  );
  const awards = mergePublishedAwards(
    source.awards,
    activeProjects.flatMap((item) => item.draft.awards || []),
  );
  const available = new Set(projects.map((p) => p.id));
  const featured = source.settings.featured_projects.filter((id) =>
    available.has(id),
  );
  if (projects.length !== source.projects.length || source.projects.some((project) => !available.has(project.id))) {
    for (const project of projects)
      if (featured.length < 3 && !featured.includes(project.id))
        featured.push(project.id);
  }
  const siteInfo = conflicts.has("site-info") || siteInfoHasConflict(state, source)
    ? null
    : state.siteInfo && readSiteInfo(source, state.siteInfo.draft);
  const sponsorSource = new Map(source.sponsors.sponsors.map((entry) => [entry.id, entry]));
  return {
    ...source,
    projects,
    activities,
    projectDetails,
    awards,
    ...(siteInfo && {
      sponsors: {
        ...source.sponsors,
        president: siteInfo.president,
        application: { ...source.sponsors.application, url: siteInfo.applicationURL },
        inquiry: {
          ...source.sponsors.inquiry,
          contact: { ...source.sponsors.inquiry.contact, email: siteInfo.email },
        },
        sponsors: siteInfo.sponsors.map((entry) => {
          const original = sponsorSource.get(entry.id);
          return original?.web_image === entry.web_image ? { ...original, ...entry } : entry;
        }),
      },
    }),
    settings: {
      ...source.settings,
      featured_projects: featured,
      ...(siteInfo && (source.settings.brand_logos !== undefined || siteInfo.logos.length > 0) && {
        brand_logos: siteInfo.logos,
      }),
      ...(siteInfo && (source.settings.brand_colors !== undefined ||
        !isDeepStrictEqual(siteInfo.brandColors, defaultBrandColors)) && {
        brand_colors: siteInfo.brandColors,
      }),
      ...(siteInfo && !isDeepStrictEqual(siteInfo.logoDesignCredits, readLogoDesignCredits(source.settings)) && {
        logo_design_credits: siteInfo.logoDesignCredits,
      }),
      ...(siteInfo && !isDeepStrictEqual(siteInfo.siteCredits, readSiteCredits(source.settings)) && {
        site_credits: siteInfo.siteCredits,
      }),
      ...(siteInfo?.homeStats.length && {
        home_stats: siteInfo.homeStats.map((stat, index) => ({
          ...source.settings.home_stats?.[index],
          ...stat,
        })),
      }),
      ...Object.fromEntries(photoGroups
        .filter(({ draft, key }) => state[draft] && !conflicts.has(key))
        .map(({ draft, setting }) => [setting, state[draft]])),
      ...(state.projectGenres?.length && !conflicts.has("project-genres") && {
        project_genres: mergeProjectGenres(source.settings.project_genres, state.projectGenres),
      }),
    },
  };
}
export function markPublished(state, data, conflicts = new Map()) {
  const result = structuredClone(state);
  for (const { key, draft, baseline } of photoGroups) {
    if (conflicts.has(key)) continue;
    delete result[draft];
    delete result[baseline];
  }
  if (!conflicts.has("project-genres")) {
    delete result.projectGenres;
    delete result.projectGenresBaseline;
  }
  if (result.siteInfo && !conflicts.has("site-info") &&
      digest(readSiteInfo(data, result.siteInfo.draft)) === digest(readSiteInfo(data)))
    delete result.siteInfo;
  const latest = new Map(publishedItems(data).map((item) => [itemKey(item), item.published]));
  for (const item of result.items) {
    const key = itemKey(item);
    if (conflicts.has(key)) continue;
    item.published = latest.get(key) ?? null;
    if (item.published) item.draft = item.published;
  }
  result.baseline = sourceDigest(data);
  result.lastPublishedAt = new Date().toISOString();
  return result;
}
export function newAssetPath(extension = "webp") {
  return `/assets/admin/${randomUUID()}.${extension}`;
}

const uploadRetention = 24 * 60 * 60 * 1000;
/** @param {any} state @param {any} source @param {{keep?: Iterable<string>, only?: Iterable<string> | null, session?: string, now?: number}} [options] */
export function pruneWorkspaceImages(state, source, { keep = [], only = null, session, now = Date.now() } = {}) {
  const normalize = (image) => "/" + image.replace(/^\//, "");
  const referenced = new Set(Array.from(keep, normalize));
  const candidates = only && new Set(Array.from(only, normalize));
  const images = [
    ...state.items.flatMap((item) => [...draftImagePaths(item.draft), ...draftImagePaths(item.published)]),
    ...source.projects.map(({ image }) => image),
    ...source.activities.map(({ image }) => image),
    ...publishedDescriptionImages(source),
    ...photoGroups.flatMap(({ draft, setting }) =>
      [...(state[draft] ?? []), ...(source.settings[setting] ?? [])].map(({ image }) => image)),
    ...(state.siteInfo?.draft.sponsors ?? []).map(({ web_image }) => web_image),
    ...source.sponsors.sponsors.map(({ web_image }) => web_image),
    ...brandLogoFiles(state.siteInfo?.draft.logos),
    ...brandLogoFiles(source.settings.brand_logos),
  ];
  for (const image of images) if (image) referenced.add(normalize(image));
  let removed = 0;
  for (const image of Object.keys(state.assets)) {
    if (referenced.has(image) || (candidates && !candidates.has(image))) continue;
    const { uploadSession, uploadedAt } = state.assets[image];
    if (uploadSession && uploadSession !== session && now - uploadedAt < uploadRetention) continue;
    delete state.assets[image];
    removed++;
  }
  return removed;
}
