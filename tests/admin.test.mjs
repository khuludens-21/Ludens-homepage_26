import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import path from "node:path";
import {
  readLocalSource,
  GitHubStore,
  seal,
  unseal,
  contentFiles,
  statePath,
} from "../website/lib/admin-storage.mjs";
import {
  seedWorkspace,
  digest,
  readSiteInfo,
  saveHeroImages,
  saveProjectGenreNames,
  saveSiteInfo,
  siteInfoHasConflict,
  saveItem,
  trashItem,
  publishedContent,
  markPublished,
  planWorkspace,
  pruneWorkspaceImages,
  workspaceContentRevision,
  discardWorkspaceConflict,
  publishedDescriptionImages,
  isChanged,
  countPendingChanges,
} from "../website/lib/admin-model.mjs";
import {
  isAdminEmail,
  ADMIN_EMAIL,
  isAuthorizedGoogleAdmin,
  isAllowedAuthURL,
  trustedMutation,
} from "../website/lib/admin-security.mjs";
import { validateContent } from "../website/lib/validate-content.mjs";
import { projectGenreLabels } from "../website/lib/project-genres.mjs";
import {
  prepareAdminImage,
  prepareAdminVariants,
} from "../website/lib/admin-media.mjs";
import { renderActivityCard, renderActivityDetail, renderArchiveCard, renderProjectDetail } from "../public/site-markup.mjs";
import sharp from "sharp";
const root = process.cwd(),
  source = await readLocalSource(root);

test("images in activity and project descriptions survive draft pruning and reach publication", () => {
  const state = seedWorkspace(source);
  const photos = ["/assets/admin/first.webp", "/assets/admin/second.webp"];
  const blocks = photos.map((image) => ({ type: "image", image, alt: "설명 사진", image_width: 900, image_height: 600 }));
  const activity = state.items.find((item) => item.kind === "activity");
  const project = state.items.find((item) => item.kind === "project");
  saveItem(state, { ...activity.draft, kind: activity.kind, id: activity.id, record: { ...activity.draft.record, descriptionBlocks: [blocks[0]] } }, source.settings);
  saveItem(state, { ...project.draft, kind: project.kind, id: project.id, detail: { ...project.draft.detail, descriptionBlocks: [blocks[1]] } }, source.settings);
  state.assets = Object.fromEntries([...photos, "/assets/admin/unused.webp"].map((image) => [image, { data: "draft" }]));
  assert.equal(pruneWorkspaceImages(state, source), 1);
  assert.deepEqual(Object.keys(state.assets), photos);
  const missing = planWorkspace(state, source, (path) => path !== photos[1]);
  assert.deepEqual(missing.conflicts.get(`project:${project.id}`)?.missingMedia, [photos[1]]);
  assert.deepEqual(publishedDescriptionImages(publishedContent(state, source)), photos);
});

test("home intro and recruitment photos publish and resolve conflicts independently", () => {
  const state = seedWorkspace(source);
  const hero = source.settings.hero_images.map((photo) => ({ ...photo, alt: "상단 수정" }));
  const join = source.settings.join_images.slice(0, 1).map((photo) => ({ ...photo, alt: "하단 수정" }));
  saveHeroImages(state, source.settings, hero);
  saveHeroImages(state, source.settings, join, "join");
  assert.equal(countPendingChanges(state), 2);

  const latest = structuredClone(source);
  latest.settings.hero_images[0].alt = "별도로 공개한 상단 사진 설명";
  const plan = planWorkspace(state, latest);
  assert.ok(plan.conflicts.has("hero-images"));
  assert.equal(plan.publishable, 1);
  const data = publishedContent(state, latest, plan);
  assert.deepEqual(data.settings.hero_images, latest.settings.hero_images);
  assert.deepEqual(data.settings.join_images, join);

  const published = markPublished(plan.state, data, plan.conflicts);
  assert.equal(published.joinImages, undefined);
  assert.deepEqual(published.heroImages, hero);
});

test("site info drafts publish contact details and sponsor edits without changing unrelated links", () => {
  const state = seedWorkspace(source);
  const original = readSiteInfo(source);
  const [university, , ...otherSponsors] = original.sponsors;
  const logo = "/assets/admin/22222222-2222-4222-8222-222222222222.webp";
  const updated = {
    ...original,
    president: { name: "새 회장", url: "https://example.com/president" },
    email: "inquiry@example.com",
    sponsors: [
      { ...university, name: "대학 후원사" },
      ...otherSponsors,
      { id: "new-sponsor", name: "새 후원사", url: "https://example.com/", web_image: logo, width: 640, height: 160, suggested_surface: "light" },
    ],
  };
  saveSiteInfo(state, source, updated);
  assert.equal(countPendingChanges(state), 1);
  assert.deepEqual(state.siteInfo.draft, updated);
  assert.deepEqual(readSiteInfo(source), original);
  const published = publishedContent(state, source);
  assert.deepEqual(readSiteInfo(published), updated);
  assert.deepEqual(published.awards, source.awards);
  assert.deepEqual(published.sponsors.application, source.sponsors.application);
  assert.deepEqual(published.sponsors.external_channels, source.sponsors.external_channels);
  assert.equal(published.sponsors.inquiry.contact.kakao, source.sponsors.inquiry.contact.kakao);
  assert.equal(published.sponsors.inquiry.contact.phone, source.sponsors.inquiry.contact.phone);
  assert.equal(published.sponsors.sponsors[0].image_source, source.sponsors.sponsors[0].image_source);
  assert.doesNotThrow(() => validateContent(published, {
    root,
    fileExists: (file) => file === path.join(root, "public", logo) || existsSync(file),
  }));
  const next = markPublished(state, published);
  assert.equal(countPendingChanges(next), 0);
  assert.deepEqual(publishedContent(next, published).sponsors, published.sponsors);
  saveSiteInfo(state, source, original);
  assert.equal(countPendingChanges(state), 0);
});

test("site info rejects invalid links, email and duplicate sponsors", () => {
  const state = seedWorkspace(source);
  const original = readSiteInfo(source);
  const sponsor = original.sponsors[0];
  for (const edit of [
    { president: { ...original.president, url: "javascript:alert(1)" } },
    { applicationURL: "" },
    { applicationURL: "https:forms.example.com" },
    { applicationURL: "http://forms.example.com/" },
    { applicationURL: "javascript:alert(1)" },
    { email: "not-an-email" },
    { sponsors: [sponsor, sponsor] },
    { sponsors: [{ ...sponsor, url: "https://" }] },
    { sponsors: [{ ...sponsor, web_image: "" }] },
  ]) {
    assert.throws(() => saveSiteInfo(state, source, { ...original, ...edit }), /확인하세요/);
  }
  assert.equal(countPendingChanges(state), 0);
});

test("the application link is private until publication and conflicts with an intervening link edit", () => {
  const state = seedWorkspace(source);
  const original = readSiteInfo(source);
  const applicationURL = "https://forms.example.com/apply?term=new&lang=ko";
  saveSiteInfo(state, source, { ...original, applicationURL });
  assert.equal(planWorkspace(state, source).publishable, 1);
  assert.equal(source.sponsors.application.url, original.applicationURL);

  const published = publishedContent(state, source);
  assert.deepEqual(published.sponsors, {
    ...source.sponsors,
    application: { ...source.sponsors.application, url: applicationURL },
  });
  assert.equal(countPendingChanges(markPublished(state, published)), 0);
  const changed = structuredClone(source);
  changed.sponsors.application.url = "https://forms.example.com/updated";
  assert.equal(siteInfoHasConflict(state, changed), true);
  assert.equal(publishedContent(state, changed).sponsors.application.url, changed.sponsors.application.url);
});

test("home statistic edits publish only the card content and check for intervening changes", () => {
  const state = seedWorkspace(source);
  const publishedInfo = readSiteInfo(source);
  const homeStats = publishedInfo.homeStats.map((stat, index) =>
    index === 0 ? { label: "활동 연수", value: "7년+" } : stat,
  );
  for (const invalidStats of [homeStats.slice(1), [{ label: "", value: "7년+" }, ...homeStats.slice(1)]]) {
    assert.throws(() => saveSiteInfo(state, source, { ...publishedInfo, homeStats: invalidStats }), /홈 통계 카드/);
  }
  saveSiteInfo(state, source, { ...publishedInfo, homeStats });
  assert.equal(countPendingChanges(state), 1);
  assert.deepEqual(source.settings.home_stats, publishedInfo.homeStats);
  const published = publishedContent(state, source);
  assert.deepEqual(published.settings, { ...source.settings, home_stats: homeStats });
  assert.deepEqual(published.sponsors, source.sponsors);
  assert.doesNotThrow(() => validateContent(published, { root }));
  assert.equal(countPendingChanges(markPublished(state, published)), 0);

  const changed = structuredClone(source);
  changed.settings.home_stats[0].value = "8년";
  assert.equal(siteInfoHasConflict(state, changed), true);
  assert.equal(planWorkspace(state, changed).publishable, 0);
  assert.deepEqual(publishedContent(state, changed).settings.home_stats, changed.settings.home_stats);
});

test("older site info drafts inherit the current application link without losing their changes", () => {
  const state = seedWorkspace(source);
  const { president, email, sponsors } = readSiteInfo(source);
  state.siteInfo = {
    baseline: digest({ president, email, sponsors }),
    draft: { president, email: "legacy-draft@example.com", sponsors },
  };
  const latest = structuredClone(source);
  latest.sponsors.application.url = "https://forms.example.com/current";
  latest.settings.home_stats[0].value = "7년";
  assert.equal(siteInfoHasConflict(state, latest), false);
  assert.equal(readSiteInfo(latest, state.siteInfo.draft).applicationURL, latest.sponsors.application.url);
  const plan = planWorkspace(state, latest);
  assert.equal(plan.publishable, 1);
  const published = publishedContent(state, latest, plan);
  assert.equal(published.sponsors.application.url, latest.sponsors.application.url);
  assert.equal(published.sponsors.inquiry.contact.email, state.siteInfo.draft.email);
  assert.deepEqual(published.settings.home_stats, latest.settings.home_stats);
  assert.equal(countPendingChanges(markPublished(state, published, plan.conflicts)), 0);
  assert.equal(siteInfoHasConflict(state, published), true);
});

test("site info drafts saved before statistics were editable preserve the latest cards", () => {
  const state = seedWorkspace(source);
  const { president, email, sponsors, applicationURL } = readSiteInfo(source);
  const baseline = { president, email, sponsors, applicationURL };
  state.siteInfo = {
    baseline: digest(baseline),
    draft: { ...baseline, applicationURL: "https://forms.example.com/draft" },
  };
  const latest = structuredClone(source);
  latest.settings.home_stats[0].value = "7년+";
  assert.equal(siteInfoHasConflict(state, latest), false);
  assert.deepEqual(readSiteInfo(latest, state.siteInfo.draft).homeStats, latest.settings.home_stats);
  const published = publishedContent(state, latest);
  assert.equal(published.sponsors.application.url, state.siteInfo.draft.applicationURL);
  assert.deepEqual(published.settings.home_stats, latest.settings.home_stats);
  assert.equal(countPendingChanges(markPublished(state, published)), 0);
});

test("logo additions require both files and removing the last logo publishes an empty list", () => {
  const state = seedWorkspace(source);
  const original = readSiteInfo(source);
  const logo = {
    id: "new-logo",
    name: "새 로고",
    file: "/assets/admin/aaaaaaaa.ai",
    filename: "새 로고.ai",
    preview: "/assets/admin/bbbbbbbb.webp",
    surface: "dark",
  };
  saveSiteInfo(state, source, { ...original, logos: [...original.logos, logo] });
  saveSiteInfo(state, source, { ...original, logos: undefined });
  state.assets = {
    [logo.file]: { data: "original" },
    [logo.preview]: { data: "preview" },
  };
  assert.equal(pruneWorkspaceImages(state, source), 0);

  const incomplete = planWorkspace(state, source, (file) => file !== logo.file);
  assert.equal(incomplete.publishable, 0);
  assert.deepEqual(incomplete.conflicts.get("site-info").missingMedia, [logo.file]);
  assert.deepEqual(publishedContent(state, source, incomplete).settings.brand_logos, original.logos);

  const published = publishedContent(state, source);
  assert.deepEqual(published.settings.brand_logos, [...original.logos, logo]);
  const next = markPublished(state, published);
  assert.equal(next.siteInfo, undefined);
  saveSiteInfo(next, published, { ...readSiteInfo(published), logos: [] });
  assert.deepEqual(publishedContent(next, published).settings.brand_logos, []);
});

test("brand colors publish normalized HEX codes and preserve legacy site info drafts", () => {
  const legacy = structuredClone(source);
  delete legacy.settings.brand_colors;
  const state = seedWorkspace(legacy);
  const { brandColors, ...oldEditor } = readSiteInfo(legacy);
  assert.deepEqual(brandColors, ["#79c3a0", "#dbe46e"]);
  state.siteInfo = {
    baseline: digest(oldEditor),
    draft: { ...oldEditor, email: "legacy@example.com" },
  };
  assert.equal(siteInfoHasConflict(state, legacy), false);
  assert.equal(publishedContent(state, legacy).settings.brand_colors, undefined);

  for (const invalid of [["#abc", "#ffffff"], ["red", "#ffffff"], "#ffffff"]) {
    assert.throws(
      () => saveSiteInfo(state, legacy, { ...state.siteInfo.draft, brandColors: invalid }),
      /HEX/,
    );
  }
  saveSiteInfo(state, legacy, { ...state.siteInfo.draft, brandColors: ["#ABCDEF", "#123456", "#010203"] });
  saveSiteInfo(state, legacy, { ...oldEditor, email: "legacy@example.com" });
  assert.equal(legacy.settings.brand_colors, undefined);
  const published = publishedContent(state, legacy);
  assert.deepEqual(published.settings.brand_colors, ["#abcdef", "#123456", "#010203"]);
  assert.deepEqual(published.settings.brand_logos, legacy.settings.brand_logos);
  assert.equal(published.sponsors.inquiry.contact.email, "legacy@example.com");
  const next = markPublished(state, published);
  assert.equal(next.siteInfo, undefined);
  saveSiteInfo(next, published, { ...readSiteInfo(published), brandColors: ["#123456"] });
  assert.deepEqual(publishedContent(next, published).settings.brand_colors, ["#123456"]);
  saveSiteInfo(next, published, { ...readSiteInfo(published), brandColors: [] });
  const empty = publishedContent(next, published);
  assert.deepEqual(empty.settings.brand_colors, []);
  assert.deepEqual(readSiteInfo(empty).brandColors, []);
  assert.throws(
    () => validateContent({ ...published, settings: { ...published.settings, brand_colors: ["red"] } }),
    /brand_colors/,
  );
});

test("linked credits publish by person and preserve earlier logo credit drafts", () => {
  const fixture = structuredClone(source);
  const logoDesignCredits = [{ name: "이윤아", url: "" }, { name: "신동준", url: "" }];
  const siteCredits = [{ name: "최현아", url: "" }];
  fixture.settings.logo_design_credits = logoDesignCredits;
  fixture.settings.site_credits = siteCredits;
  const state = seedWorkspace(fixture);
  const oldEditor = { ...readSiteInfo(fixture), logoDesignCredit: "이윤아, 신동준" };
  delete oldEditor.logoDesignCredits;
  delete oldEditor.siteCredits;
  const legacySource = structuredClone(fixture);
  delete legacySource.settings.logo_design_credits;
  delete legacySource.settings.site_credits;
  legacySource.settings.logo_design_credit = oldEditor.logoDesignCredit;
  assert.deepEqual(readSiteInfo(legacySource).logoDesignCredits, logoDesignCredits);
  assert.deepEqual(readSiteInfo(legacySource).siteCredits, siteCredits);

  state.siteInfo = {
    baseline: digest(oldEditor),
    draft: { ...oldEditor, logoDesignCredit: "이윤아, 신동준, 추가 이름" },
  };
  assert.equal(siteInfoHasConflict(state, fixture), false);
  assert.deepEqual(publishedContent(state, fixture).settings.logo_design_credits, [
    ...logoDesignCredits, { name: "추가 이름", url: "" },
  ]);

  assert.throws(
    () => saveSiteInfo(state, fixture, {
      ...oldEditor,
      siteCredits: [{ name: "최현아", url: "mailto:example@example.com" }],
    }),
    /크레딧/,
  );
  const linkedLogos = [
    { name: "이윤아", url: "https://example.com/yuna" },
    { name: "신동준", url: "https://example.com/dongjun" },
  ];
  const linkedSite = [{ name: "최현아", url: "https://example.com/site" }];
  saveSiteInfo(state, fixture, { ...oldEditor, logoDesignCredits: linkedLogos, siteCredits: linkedSite });
  saveSiteInfo(state, fixture, oldEditor);
  assert.deepEqual(fixture.settings.logo_design_credits, logoDesignCredits);
  const published = publishedContent(state, fixture);
  assert.deepEqual(published.settings.logo_design_credits, linkedLogos);
  assert.deepEqual(published.settings.site_credits, linkedSite);
  assert.deepEqual(published.sponsors.president, fixture.sponsors.president);

  const next = markPublished(state, published);
  assert.equal(next.siteInfo, undefined);
  saveSiteInfo(next, published, { ...readSiteInfo(published), logoDesignCredits: [], siteCredits: [] });
  assert.deepEqual(publishedContent(next, published).settings.logo_design_credits, []);
  assert.deepEqual(publishedContent(next, published).settings.site_credits, []);
});

test("an unchanged legacy credit field preserves linked names containing commas", () => {
  const fixture = structuredClone(source);
  fixture.settings.logo_design_credits = [{ name: "Studio A, Ltd.", url: "https://example.com/studio" }];
  const state = seedWorkspace(fixture);
  const oldEditor = { ...readSiteInfo(fixture), logoDesignCredit: "Studio A, Ltd." };
  delete oldEditor.logoDesignCredits;
  saveSiteInfo(state, fixture, { ...oldEditor, email: "updated@example.com" });
  assert.deepEqual(publishedContent(state, fixture).settings.logo_design_credits, fixture.settings.logo_design_credits);
});

test("a site info payload from an older editor tab preserves current statistics", () => {
  const state = seedWorkspace(source);
  const published = readSiteInfo(source);
  const { president, email, sponsors, applicationURL } = published;
  const legacyInput = { president, email, sponsors, applicationURL };
  saveSiteInfo(state, source, legacyInput);
  assert.equal(countPendingChanges(state), 0);

  const homeStats = published.homeStats.map((stat, index) => index === 0 ? { ...stat, value: "7년+" } : stat);
  saveSiteInfo(state, source, { ...published, homeStats });
  saveSiteInfo(state, source, { ...legacyInput, email: "new-address@example.com" });
  assert.deepEqual(state.siteInfo.draft.homeStats, homeStats);
  assert.equal(state.siteInfo.draft.email, "new-address@example.com");
});

test("a conflicting site info draft remains pending while other changes are published", () => {
  const state = seedWorkspace(source);
  const original = readSiteInfo(source);
  const draft = { ...original, president: { ...original.president, url: "" } };
  saveSiteInfo(state, source, draft);
  const edited = structuredClone(source);
  edited.sponsors.inquiry.contact.email = "updated@example.com";
  assert.equal(siteInfoHasConflict(state, edited), true);
  assert.throws(() => saveSiteInfo(state, edited, draft), /최신 공개본/);
  const images = structuredClone(source.settings.hero_images);
  images[0].alt = "홈 사진 설명 수정";
  saveHeroImages(state, source.settings, images);

  const published = publishedContent(state, edited);
  assert.deepEqual(published.sponsors, edited.sponsors);
  assert.deepEqual(published.settings.hero_images, images);
  const next = markPublished(state, published);
  assert.deepEqual(next.siteInfo.draft, draft);
  assert.equal(countPendingChanges(next), 1);
});

test("new awards are inserted by year while surviving records keep their positions", () => {
  const state = seedWorkspace(source);
  const removed = source.awards.find((entry) => entry.project_id !== null);
  const item = state.items.find((entry) => entry.kind === "project" && entry.id === removed.project_id);
  const input = structuredClone(item.draft);
  input.awards = input.awards.filter((entry) =>
    !(entry.year === removed.year && entry.event === removed.event && entry.award === removed.award));
  const award = { year: 2024, event: "새 대회", award: "대상" };
  input.awards.push(award);
  saveItem(state, { ...input, kind: item.kind, id: item.id }, source.settings);
  const { awards } = publishedContent(state, source);
  const index = awards.findIndex((entry) => entry.event === award.event);
  assert.ok(index > 0);
  assert.equal(awards[index].project_id, item.id);
  assert.ok(awards[index - 1].year >= award.year);
  assert.ok(awards[index + 1].year < award.year);
  assert.deepEqual(awards.filter((entry) => entry.event !== award.event), source.awards.filter((entry) => entry !== removed));
});

test("homepage photos can be replaced and published without changing the source or other settings", () => {
  const state = seedWorkspace(source);
  const images = structuredClone(source.settings.hero_images);
  images[0].image = "/assets/admin/22222222-2222-4222-8222-222222222222.webp";
  images[0].alt = "새 홈 화면 사진";
  saveHeroImages(state, source.settings, images);
  assert.deepEqual(state.heroImages, images);
  assert.notEqual(source.settings.hero_images[0].image, images[0].image);
  const published = publishedContent(state, source);
  assert.deepEqual(published.settings, {
    ...source.settings,
    hero_images: images,
  });
  const next = markPublished(state, published);
  assert.equal(next.heroImages, undefined);
  assert.deepEqual(
    publishedContent(next, published).settings.hero_images,
    images,
  );

  saveHeroImages(state, source.settings, source.settings.hero_images);
  assert.equal(state.heroImages, undefined);
});

test("a home photo can be appended without replacing existing photos", () => {
  const state = seedWorkspace(source);
  const original = structuredClone(source.settings.hero_images);
  const photo = {
    image: "/assets/admin/22222222-2222-4222-8222-222222222222.webp",
    alt: "새 홈 화면 사진",
  };
  saveHeroImages(state, source.settings, [...original, photo]);
  const published = publishedContent(state, source);
  assert.deepEqual(published.settings.hero_images, [...original, photo]);
  assert.deepEqual(source.settings.hero_images, original);
  assert.equal(markPublished(state, published).heroImages, undefined);
});

test("homepage photo drafts reject duplicate paths and invalid images", () => {
  const state = seedWorkspace(source);
  const [first, second] = source.settings.hero_images;
  assert.throws(
    () =>
      saveHeroImages(state, source.settings, [
        first,
        { ...first, image: first.image.slice(1) },
      ]),
    /서로 다른/,
  );
  assert.throws(
    () => saveHeroImages(state, source.settings, [first]),
    /확인하세요/,
  );
  assert.throws(
    () =>
      saveHeroImages(state, source.settings, [
        first,
        { ...second, image: "/assets/../invalid.webp" },
      ]),
    /확인하세요/,
  );
  assert.equal(state.heroImages, undefined);
});

test("uploads reject SVG/disguised data and strip metadata while bounding dimensions", async () => {
  await assert.rejects(
    prepareAdminImage(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>')),
    /실제 JPG/,
  );
  await assert.rejects(
    prepareAdminImage(Buffer.alloc(3 * 1024 * 1024 + 1)),
    /3MB/,
  );
  const input = await sharp({
    create: { width: 2000, height: 1000, channels: 3, background: "#ccddee" },
  })
    .jpeg()
    .withMetadata()
    .toBuffer();
  const output = await prepareAdminImage(input),
    metadata = await sharp(output.data).metadata();
  assert.equal(output.info.width, 1600);
  assert.equal(output.info.height, 800);
  assert.equal(metadata.format, "webp");
  assert.equal(metadata.exif, undefined);
  assert.equal(metadata.icc, undefined);
});
const projectInput = (state) => {
  const item = state.items.find((i) => i.kind === "project");
  return { kind: "project", id: item.id, ...structuredClone(item.draft) };
};

test("clearing optional features or leaving blank lines never blocks a draft save", () => {
  const state = seedWorkspace(source);
  const input = projectInput(state);
  input.detail.features = ["  ", "협동 플레이", ""];
  assert.deepEqual(saveItem(state, input).draft.detail.features, [
    "협동 플레이",
  ]);
  input.detail.features = [""];
  assert.deepEqual(saveItem(state, input).draft.detail.features, []);
});

test("activity upload dimensions survive saving and publication", () => {
  const state = seedWorkspace(source);
  const item = state.items.find((i) => i.kind === "activity");
  saveItem(state, {
    kind: item.kind,
    id: item.id,
    ...structuredClone(item.draft),
    record: { ...item.draft.record, image_width: 1600, image_height: 800 },
  });
  const saved = publishedContent(state, source).activities.find(
    (i) => i.id === item.id,
  );
  assert.equal(saved.image_width, 1600);
  assert.equal(saved.image_height, 800);
});

test("new uploads publish usable 400/800px derivatives and responsive card markup", async () => {
  const input = await sharp({
    create: { width: 1600, height: 800, channels: 3, background: "#56789a" },
  })
    .webp()
    .toBuffer();
  const image = "/assets/admin/12345678-1234-1234-1234-123456789abc.webp";
  const prepared = await prepareAdminVariants(input, image);
  assert.deepEqual(
    prepared.variants.map((v) => v.width),
    [400, 800, 1600],
  );
  for (const variant of prepared.variants.slice(0, -1)) {
    const bytes = Buffer.from(
      prepared.files["public" + variant.src].content,
      "base64",
    );
    const metadata = await sharp(bytes).metadata();
    assert.equal(metadata.width, variant.width);
    assert.equal(metadata.height, variant.height);
  }
  assert.match(
    renderArchiveCard({
      ...source.projects[0],
      image,
      image_variants: prepared.variants,
    }),
    /400w.*800w.*1600w/,
  );
  const small = await sharp(input).resize({ width: 200 }).webp().toBuffer();
  assert.equal(
    Object.keys((await prepareAdminVariants(small, image)).files).length,
    0,
  );
});

test("concurrent admin media requests share one snapshot and each published blob", async () => {
  let reads = 0,
    blobs = 0;
  const fetcher = async (url, options) => {
    const route = new URL(url).pathname;
    if (route.endsWith("/git/ref/heads/main"))
      return Response.json({ object: { sha: "original" } });
    if (route.endsWith("/git/commits/original"))
      return Response.json({ tree: { sha: "tree-sha" } });
    if (options.method === "GET") {
      blobs++;
      return Response.json({
        content: Buffer.from("published image").toString("base64"),
      });
    }
    return Response.json({ sha: "next-revision" });
  };
  const config = {
    repository: "example/media-cache",
    branch: "main",
    token: "private-token",
    key: "k".repeat(48),
    fetcher,
  };
  const store = new GitHubStore(config);
  const draft = "/assets/admin/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.webp",
    published = "/assets/admin/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb.webp";
  const state = {
    version: 1,
    items: [],
    assets: {
      [draft]: { data: Buffer.from("draft image").toString("base64") },
    },
  };
  store.read = async () => {
    reads++;
    return {
      revision: "original",
      tree: "tree-sha",
      state: structuredClone(state),
      blobs: { ["public" + published]: "image-sha" },
    };
  };
  const otherInstance = new GitHubStore(config);
  otherInstance.read = store.read;
  const output = await Promise.all([
    store.readMedia(draft),
    store.readMedia(published),
    otherInstance.readMedia(published),
  ]);
  assert.deepEqual(
    output.map((b) => b.toString()),
    ["draft image", "published image", "published image"],
  );
  assert.equal(reads, 1);
  assert.equal(blobs, 1);
  // Writes invalidate this cache; a following request must load fresh metadata.
  await store.write({ revision: "original", tree: "tree-sha", blobs: {} }, state);
  assert.equal(reads, 1, "writes check the revision without reading a new snapshot");
  await otherInstance.readMedia(draft);
  assert.equal(reads, 2);
  await assert.rejects(
    store.readMedia("/assets/admin/cccccccc-cccc-4ccc-8ccc-cccccccccccc.webp"),
    /이미지를 찾을 수/,
  );
  assert.equal(reads, 3, "a miss on a cached snapshot checks the current revision once");
  const rotated = new GitHubStore({ ...config, token: "rotated-token" });
  rotated.read = store.read;
  await rotated.readMedia(draft);
  assert.equal(reads, 4);
});

test("a reused media worker refreshes once for a new file uploaded by another worker", async () => {
  let reads = 0;
  const config = {
    repository: "example/independent-workers",
    branch: "main",
    token: "fixture",
    key: "k".repeat(48),
  };
  const reader = new GitHubStore({ ...config, fetcher: async () => {} });
  const writer = new GitHubStore({ ...config, fetcher: async () => {} });
  const oldImage = "/assets/admin/aaaaaaaa.webp";
  const newImage = "/assets/admin/bbbbbbbb.webp";
  let state = { version: 1, items: [], assets: { [oldImage]: { data: "b2xk" } } };
  reader.read = async () => {
    reads++;
    return { state: structuredClone(state), blobs: {} };
  };
  writer.readRevision = async () => "original";
  writer.api = async (route) => route.endsWith("/git/commits/original")
    ? { tree: { sha: "tree" } }
    : { sha: "written" };
  assert.equal((await reader.readMedia(oldImage)).toString(), "old");
  const next = { ...state, assets: { ...state.assets, [newImage]: { data: "bmV3" } } };
  await writer.write({ revision: "original", tree: "tree", blobs: {} }, next);
  state = next;
  const results = await Promise.all([reader.readMedia(newImage), reader.readMedia(newImage)]);
  assert.deepEqual(results.map((result) => result.toString()), ["new", "new"]);
  assert.equal(reads, 2);
});

test("administrator sign-in and mutation origin fail closed", () => {
  assert.equal(
    isAllowedAuthURL("http://127.0.0.1:3001", { NODE_ENV: "development" }),
    true,
  );
  assert.equal(
    isAllowedAuthURL("http://localhost:3001", { NODE_ENV: "development" }),
    true,
  );
  assert.equal(
    isAllowedAuthURL("http://127.0.0.1:3001", { NODE_ENV: "production" }),
    false,
  );
  assert.equal(
    isAllowedAuthURL("http://example.com", { NODE_ENV: "development" }),
    false,
  );
  assert.equal(
    isAllowedAuthURL("http://127.0.0.1.evil.com", { NODE_ENV: "development" }),
    false,
  );
  assert.equal(
    isAllowedAuthURL("https://khuludens.com", { NODE_ENV: "production" }),
    true,
  );
  assert.equal(
    isAllowedAuthURL("not a URL", { NODE_ENV: "production" }),
    false,
  );
  assert.equal(ADMIN_EMAIL, "khuludens@gmail.com");
  assert.equal(
    isAuthorizedGoogleAdmin("google", {
      email: "khuludens@gmail.com",
      email_verified: true,
    }),
    true,
  );
  assert.equal(
    isAuthorizedGoogleAdmin("google", {
      email: "KHULUDENS@gmail.com",
      email_verified: true,
    }),
    true,
  );
  for (const [provider, profile] of [
    ["google", { email: "someone@gmail.com", email_verified: true }],
    ["google", { email: "khuludens@gmail.com", email_verified: false }],
    ["google", { email: "khuludens@gmail.com", email_verified: "true" }],
    ["credentials", { email: "khuludens@gmail.com", email_verified: true }],
    ["google", undefined],
  ])
    assert.equal(isAuthorizedGoogleAdmin(provider, profile), false);
  assert.equal(isAdminEmail("owner@gmail.com", ""), false);
  assert.equal(isAdminEmail("OWNER@gmail.com", "owner@gmail.com"), true);
  assert.equal(isAdminEmail("someone@gmail.com", "owner@gmail.com"), false);
  for (const origin of [
    "",
    "https://evil.example",
    "https://ludens.example.evil",
  ])
    assert.equal(
      trustedMutation(
        new Request("https://ludens.example/api/admin/workspace", {
          method: "POST",
          headers: { origin },
        }),
        "https://ludens.example",
      ),
      false,
    );
  assert.equal(
    trustedMutation(
      new Request("https://ludens.example/api/admin/workspace", {
        method: "POST",
        headers: { origin: "https://ludens.example" },
      }),
      "https://ludens.example",
    ),
    true,
  );
});
test("draft saves leave published snapshots unchanged; stable IDs retain awards", () => {
  const state = seedWorkspace(source),
    input = projectInput(state);
  input.record.title = "새 이름";
  saveItem(state, input);
  const item = state.items.find(
    (i) => i.id === input.id && i.kind === "project",
  );
  assert.notEqual(item.published.record.title, "새 이름");
  assert.equal(item.draft.awards[0].project_id, input.id);
  assert.equal(item.draft.awards[0].project, "새 이름");
  assert.equal(isChanged(item), true);
});
test("saving unedited records preserves published dates, award labels and descriptions", () => {
  const state = seedWorkspace(source);
  for (const { kind, id, draft } of state.items.slice()) {
    const item = saveItem(state, { kind, id, create: false, ...structuredClone(draft) }, source.settings);
    assert.deepEqual(item.draft, draft, `${kind}/${id}`);
  }
  assert.equal(countPendingChanges(state), 0);
});
test("an original activity date note does not hide a corrected description", () => {
  const state = seedWorkspace(source);
  const original = state.items.find(({ kind, id }) => kind === "activity" && id === "activity-6").draft;
  assert.match(renderActivityDetail(original.record), /원문 표기/);
  assert.doesNotMatch(renderActivityDetail(original.record), /유니티 엔진 기본 익히기/);
  const input = { kind: "activity", id: original.record.id, ...structuredClone(original) };
  input.record.description = "컴투스 인턴십 채용 설명회 일정 안내";
  const withDescription = saveItem(state, input, source.settings).draft.record;
  assert.match(renderActivityDetail(withDescription), /컴투스 인턴십 채용 설명회 일정 안내/);
  assert.match(renderActivityCard(withDescription), /원문 표기/);
  input.record.dateEnd = "2024-03-15";
  const corrected = saveItem(state, input, source.settings).draft.record;
  assert.doesNotMatch(renderActivityDetail(corrected), /원문 표기/);
  assert.equal(corrected.date, "2024.03.15 – 2024.03.15");
});
test("new activity IDs cannot replace a previous activity URL", () => {
  const state = seedWorkspace(source);
  const original = state.items.find(({ kind, id }) => kind === "activity" && id === "activity-6");
  const { sourceId, ...record } = original.draft.record;
  const input = { kind: "activity", create: true, visibility: "public", id: sourceId, record: { ...record, id: sourceId } };
  assert.throws(() => saveItem(state, input, source.settings), /기존 활동 링크/);
  trashItem(state, "activity", original.id);
  assert.throws(() => saveItem(state, input, source.settings), /기존 활동 링크/);
  assert.doesNotThrow(() => saveItem(state, { ...input, id: "9001", record: { ...record, id: "9001" } }, source.settings));
});
test("a custom genre is reusable in drafts, then published with its display label", () => {
  const state = seedWorkspace(source);
  const first = projectInput(state);
  const genre = { id: "custom-rpg", label: "역할수행 & RPG" };
  first.addedGenres = [genre];
  first.record.categories.push(genre.id);
  const item = saveItem(state, first, source.settings);
  assert.deepEqual(state.projectGenres, [genre]);
  assert.ok(!item.published.record.categories.includes(genre.id));
  assert.ok(!projectGenreLabels(source.settings)[genre.id]);

  const second = state.items.find(
    (entry) => entry.kind === "project" && entry.id !== first.id,
  );
  const secondDraft = {
    id: second.id,
    kind: "project",
    ...structuredClone(second.draft),
  };
  secondDraft.record.categories.push(genre.id);
  assert.doesNotThrow(() => saveItem(state, secondDraft, source.settings));
  assert.throws(
    () => saveItem(
      state,
      { ...secondDraft, addedGenres: [{ id: "custom-duplicate", label: "역할수행 & rpg" }] },
      source.settings,
    ),
    /이미 등록된/,
  );
  assert.deepEqual(state.projectGenres, [genre]);

  const data = publishedContent(state, source);
  assert.doesNotThrow(() => validateContent(data, { root }));
  assert.deepEqual(data.settings.project_genres, [
    ...(source.settings.project_genres ?? []),
    genre,
  ]);
  const next = markPublished(state, data);
  assert.equal(next.projectGenres, undefined);
  assert.doesNotThrow(() => saveItem(next, secondDraft, data.settings));
  const genreLabels = projectGenreLabels(data.settings);
  assert.match(renderArchiveCard(item.draft.record, { genreLabels }), /역할수행 &amp; RPG/);
  assert.match(renderProjectDetail(item.draft.record, [], { genreLabels }), /역할수행 &amp; RPG/);
});
test("genre names can be edited in drafts and on published genres without changing project IDs", () => {
  const state = seedWorkspace(source);
  const input = projectInput(state);
  const genre = { id: "custom-rename-test", label: "편집 테스트 장르" };
  input.record.categories.push(genre.id);
  input.addedGenres = [genre];
  saveItem(state, input, source.settings);

  const renamed = { ...genre, label: "작업본 장르 이름" };
  saveProjectGenreNames(state, source.settings, [renamed]);
  assert.deepEqual(state.projectGenres, [renamed]);
  const published = publishedContent(state, source);
  const next = markPublished(state, published);
  const original = projectGenreLabels(published.settings);
  const projectsBefore = structuredClone(next.items);
  const edits = [
    { id: genre.id, label: "공개 후 장르 이름" },
    { id: "vr", label: "확장현실 테스트" },
  ];
  saveProjectGenreNames(next, published.settings, edits);
  assert.equal(countPendingChanges(next), 1);
  assert.deepEqual(next.items, projectsBefore);
  assert.equal(projectGenreLabels(published.settings, next.projectGenres).vr, edits[1].label);
  assert.throws(
    () => saveProjectGenreNames(next, published.settings, [
      { id: genre.id, label: original.action },
    ]),
    /이미 등록된/,
  );
  assert.throws(
    () => saveProjectGenreNames(next, published.settings, [
      { id: "custom-missing", label: "없는 장르" },
    ]),
    /찾을 수 없습니다/,
  );
  assert.deepEqual(next.projectGenres, edits);

  const updated = publishedContent(next, published);
  assert.doesNotThrow(() => validateContent(updated, { root }));
  assert.deepEqual(updated.projects, published.projects);
  assert.deepEqual(
    updated.settings.project_genres.filter(({ id }) => id === genre.id),
    [edits[0]],
  );
  assert.equal(projectGenreLabels(updated.settings).vr, edits[1].label);
  saveProjectGenreNames(next, published.settings, [
    { id: genre.id, label: original[genre.id] },
    { id: "vr", label: original.vr },
  ]);
  assert.equal(countPendingChanges(next), 0);
});
test("unsafe URLs, IDs, image traversal and impossible dates cannot be saved", () => {
  const state = seedWorkspace(source),
    base = projectInput(state);
  assert.throws(
    () => saveItem(state, { ...base, create: true }),
    /이미 사용 중/,
  );
  for (const mutate of [
    (v) => (v.record.links = { github: "javascript:alert(1)" }),
    (v) => (v.id = "../escape"),
    (v) => (v.record.image = "/assets/../secret.webp"),
    (v) => (v.record.categories = ["unknown"]),
  ]) {
    const value = structuredClone(base);
    mutate(value);
    assert.throws(() => saveItem(state, value));
  }
  const item = state.items.find((i) => i.kind === "activity");
  const value = {
    kind: "activity",
    id: item.id,
    ...structuredClone(item.draft),
  };
  value.record.dateStart = "2026-02-30";
  assert.throws(() => saveItem(state, value));
});
test("trash and restore preserve complete project data and never leave broken references", () => {
  const state = seedWorkspace(source),
    item = state.items.find(
      (i) =>
        i.kind === "project" &&
        source.settings.featured_projects.includes(i.id),
    );
  const before = structuredClone(item.draft);
  trashItem(state, item.kind, item.id);
  const data = publishedContent(state, source);
  assert.equal(
    data.projects.some((p) => p.id === item.id),
    false,
  );
  assert.equal(data.settings.featured_projects.includes(item.id), false);
  assert.equal(
    data.awards.some((a) => a.project_id === item.id),
    false,
  );
  assert.doesNotThrow(() => validateContent(data, { root }));
  const afterDeletion = markPublished(state, data);
  const restored = trashItem(afterDeletion, item.kind, item.id, true);
  assert.deepEqual(restored.draft, before);
  assert.ok(publishedContent(afterDeletion, data).projects.some(
    (project) => project.id === item.id && project.image === item.draft.record.image,
  ));
});
test("a hidden project remains pending-free after publication", () => {
  const state = seedWorkspace(source),
    input = projectInput(state);
  input.visibility = "hidden";
  saveItem(state, input);
  const data = publishedContent(state, source),
    next = markPublished(state, data);
  assert.equal(next.items.some(isChanged), false);
});

test("site info can publish after a separate Git edit without rewriting public project order or data", () => {
  const state = seedWorkspace(source);
  saveSiteInfo(state, source, { ...readSiteInfo(source), email: "local@example.com" });
  const external = structuredClone(source);
  external.projects.reverse();
  external.projects[0].description = "External project edit";
  const plan = planWorkspace(state, external);
  assert.equal(plan.publishable, 1);
  assert.equal(plan.conflicts.size, 0);
  const data = publishedContent(state, external, plan);
  assert.deepEqual(data.projects, external.projects);
  assert.deepEqual(data.awards, external.awards);
  assert.equal(data.sponsors.inquiry.contact.email, "local@example.com");
});

test("only the edited project is held when its public version changes", () => {
  const state = seedWorkspace(source);
  const input = projectInput(state);
  input.record.title = "local project draft";
  saveItem(state, input, source.settings);
  saveSiteInfo(state, source, { ...readSiteInfo(source), email: "local@example.com" });
  const external = structuredClone(source);
  external.projects.find(({ id }) => id === input.id).title = "latest project title";
  const key = `project:${input.id}`;
  const plan = planWorkspace(state, external);
  assert.deepEqual([...plan.conflicts.keys()], [key]);
  assert.equal(plan.publishable, 1);
  const data = publishedContent(state, external, plan);
  assert.deepEqual(data.projects, external.projects);
  const after = markPublished(plan.state, data, plan.conflicts);
  const stillConflicted = planWorkspace(after, data);
  assert.equal(stillConflicted.state.items.find(({ id }) => id === input.id).draft.record.title, "local project draft");
  assert.equal(stillConflicted.publishable, 0);
  discardWorkspaceConflict(stillConflicted, key);
  const reset = planWorkspace(stillConflicted.state, data);
  assert.equal(reset.conflicts.size, 0);
  assert.equal(reset.state.items.find(({ id }) => id === input.id).draft.record.title, "latest project title");
});

test("a restored activity with missing media stays pending while site info publishes", () => {
  const workspace = seedWorkspace(source);
  const activity = source.activities[0];
  const key = `activity:${activity.id}`;
  trashItem(workspace, "activity", activity.id);
  const publicData = publishedContent(workspace, source);
  const state = markPublished(workspace, publicData);
  trashItem(state, "activity", activity.id, true);
  saveSiteInfo(state, publicData, { ...readSiteInfo(publicData), email: "local@example.com" });
  const canRead = (file) => file !== activity.image;
  const plan = planWorkspace(state, publicData, canRead);
  assert.equal(plan.publishable, 1);
  assert.deepEqual(plan.conflicts.get(key).missingMedia, [activity.image]);

  const data = publishedContent(state, publicData, plan);
  assert.equal(data.sponsors.inquiry.contact.email, "local@example.com");
  assert.deepEqual(data.activities, publicData.activities);
  const next = markPublished(plan.state, data, plan.conflicts);
  assert.equal(countPendingChanges(next), 1);
  assert.equal(planWorkspace(next, data, canRead).publishable, 0);

  const restored = next.items.find((item) => item.id === activity.id && item.kind === "activity");
  saveItem(next, {
    kind: "activity",
    id: activity.id,
    ...restored.draft,
    record: { ...restored.draft.record, image: "/assets/admin/replacement.webp" },
  }, data.settings);
  const unblocked = planWorkspace(next, data, canRead);
  assert.equal(unblocked.conflicts.size, 0);
  assert.equal(unblocked.publishable, 1);
});

test("an unavailable project video can be disconnected without affecting the thumbnail", () => {
  const workspace = seedWorkspace(source);
  const project = source.projects.find((item) => item.video);
  const key = `project:${project.id}`;
  const item = workspace.items.find((item) => item.kind === "project" && item.id === project.id);
  const regularEdit = { ...structuredClone(item.draft), kind: "project", id: project.id };
  regularEdit.record.title = "미리보기 영상이 있는 프로젝트";
  assert.equal(saveItem(workspace, regularEdit, source.settings).draft.record.video, project.video);

  trashItem(workspace, "project", project.id);
  const archived = publishedContent(workspace, source);
  const restored = markPublished(workspace, archived);
  trashItem(restored, "project", project.id, true);
  const canRead = (file) => file !== project.video;
  assert.deepEqual(planWorkspace(restored, archived, canRead).conflicts.get(key).missingMedia, [project.video]);
  const draft = restored.items.find((item) => item.kind === "project" && item.id === project.id).draft;
  saveItem(restored, { ...draft, kind: "project", id: project.id, removePreviewVideo: true }, archived.settings);
  const plan = planWorkspace(restored, archived, canRead);
  assert.equal(plan.publishable, 1);
  assert.equal(plan.conflicts.size, 0);
  const data = publishedContent(restored, archived, plan);
  const result = data.projects.find((item) => item.id === project.id);
  assert.equal(result.image, project.image);
  assert.ok(!Object.hasOwn(result, "video"));
  assert.match(renderProjectDetail(result, data.awards), /<img /);
  assert.doesNotMatch(renderProjectDetail(result, data.awards), /<video /);
});

test("upload cleanup keeps saved media and other images in the active form", () => {
  const state = seedWorkspace(source);
  const asset = (letter) => `/assets/admin/${letter.repeat(8)}.webp`;
  const [saved, active, replaced, abandoned, logo] = ["a", "b", "c", "d", "e"].map(asset);
  for (const image of [saved, active, replaced, abandoned, logo])
    state.assets[image] = { data: "image", width: 100, height: 100 };
  state.items[0].draft = { ...state.items[0].draft, record: { ...state.items[0].draft.record, image: saved } };
  const siteInfo = readSiteInfo(source);
  siteInfo.sponsors[0].web_image = logo;
  saveSiteInfo(state, source, siteInfo);
  assert.equal(pruneWorkspaceImages(state, source, { keep: [active] }), 2);
  assert.deepEqual(Object.keys(state.assets), [saved, active, logo]);
  assert.equal(pruneWorkspaceImages(state, source, { only: [active, saved, logo] }), 1);
  assert.deepEqual(Object.keys(state.assets), [saved, logo]);
});

test("one tab cleans its own uploads without removing a fresh image from another tab", () => {
  const state = seedWorkspace(source);
  const a = "/assets/admin/aaaaaaaa.webp";
  const b = "/assets/admin/bbbbbbbb.webp";
  const abandoned = "/assets/admin/cccccccc.webp";
  const now = Date.now();
  state.assets[a] = { uploadSession: "tab-a", uploadedAt: now };
  state.assets[b] = { uploadSession: "tab-b", uploadedAt: now };
  state.assets[abandoned] = { uploadSession: "tab-c", uploadedAt: now - 48 * 3600 * 1000 };
  assert.equal(pruneWorkspaceImages(state, source, { session: "tab-a", now }), 2);
  assert.deepEqual(Object.keys(state.assets), [b]);
});

test("temporary uploads keep the content revision while content or public media changes advance it", () => {
  const state = seedWorkspace(source);
  const paths = ["public/assets/activity/example.webp"];
  const initial = workspaceContentRevision(state, source, paths);
  state.assets["/assets/admin/aaaaaaaa.webp"] = { uploadSession: "tab-a" };
  assert.equal(workspaceContentRevision(state, source, [...paths, statePath]), initial);
  assert.notEqual(workspaceContentRevision(state, source, []), initial);
  saveSiteInfo(state, source, { ...readSiteInfo(source), email: "changed@example.com" });
  assert.notEqual(workspaceContentRevision(state, source, paths), initial);
});

test("missing photo and sponsor files hold only the associated sections", () => {
  const state = seedWorkspace(source);
  const image = "/assets/admin/absent.webp";
  const heroImages = source.settings.hero_images.map((photo, index) =>
    index ? photo : { ...photo, image },
  );
  saveHeroImages(state, source.settings, heroImages);
  const siteInfo = readSiteInfo(source);
  siteInfo.sponsors[0].web_image = image;
  saveSiteInfo(state, source, siteInfo);
  const project = projectInput(state);
  project.record.title = "독립 프로젝트 수정";
  saveItem(state, project, source.settings);
  const canRead = (file) => file !== image;
  const plan = planWorkspace(state, source, canRead);
  assert.equal(plan.publishable, 1);
  assert.deepEqual([...plan.conflicts.keys()], ["hero-images", "site-info"]);
  const data = publishedContent(state, source, plan);
  assert.deepEqual(data.settings.hero_images, source.settings.hero_images);
  assert.deepEqual(data.sponsors, source.sponsors);
  assert.equal(data.projects.find(({ id }) => id === project.id).title, project.record.title);
  const next = markPublished(plan.state, data, plan.conflicts);
  assert.deepEqual(next.siteInfo.draft, siteInfo);
  const nextPlan = planWorkspace(next, data, canRead);
  discardWorkspaceConflict(nextPlan, "site-info");
  assert.deepEqual([...planWorkspace(nextPlan.state, data, canRead).conflicts.keys()], ["hero-images"]);
});

test("legacy settings drafts migrate safely and uncertain baselines survive a partial publication", () => {
  const state = seedWorkspace(source);
  const images = structuredClone(source.settings.hero_images);
  images[0].alt = "local photo edit";
  saveHeroImages(state, source.settings, images);
  saveSiteInfo(state, source, { ...readSiteInfo(source), email: "local@example.com" });
  const external = structuredClone(source);
  external.projects[0].description = "unrelated Git change";
  assert.equal(planWorkspace(state, external).conflicts.size, 0);
  delete state.heroImagesBaseline;
  const plan = planWorkspace(state, external);
  assert.ok(plan.conflicts.has("hero-images"));
  assert.deepEqual(plan.state.heroImages, images);
  assert.equal(plan.publishable, 1);
  const data = publishedContent(state, external, plan);
  assert.deepEqual(data.settings.hero_images, external.settings.hero_images);
  const next = markPublished(plan.state, data, plan.conflicts);
  const nextPlan = planWorkspace(next, data);
  assert.ok(nextPlan.conflicts.has("hero-images"));
  discardWorkspaceConflict(nextPlan, "hero-images");
  assert.equal(planWorkspace(nextPlan.state, data).conflicts.size, 0);
});
test("encrypted draft files are confidential and reject tampering or wrong keys", () => {
  const key = "a".repeat(48),
    state = seedWorkspace(source),
    encoded = seal(state, key);
  assert.ok(
    !Buffer.from(encoded, "base64").includes(
      Buffer.from(source.projects[0].title),
    ),
  );
  assert.deepEqual(unseal(encoded, key), state);
  assert.throws(() => unseal(encoded, "b".repeat(48)));
  const raw = Buffer.from(encoded, "base64");
  raw[40] ^= 1;
  assert.throws(() => unseal(raw.toString("base64"), key));
});
test("legacy photos and AI downloads use encrypted draft blobs until published or discarded", async () => {
  const key = "a".repeat(48);
  const store = new GitHubStore({
    repository: "example/site", branch: "main", token: "fixture", key,
  });
  const state = seedWorkspace(source);
  const uploads = Array.from({ length: 9 }, (_, index) => {
    const id = `0000000${index}-0000-4000-8000-000000000000`;
    const image = `/assets/admin/${id}.${index === 0 ? "ai" : "webp"}`;
    const bytes = Buffer.alloc(899_999, index + 1);
    state.assets[image] = { data: bytes.toString("base64"), width: 100, height: 100 };
    return { image, bytes, file: `.ludens-admin/media/${id}.enc` };
  });
  assert.ok(Buffer.byteLength(seal(state, key)) > 12 * 1024 * 1024);

  const contents = new Map();
  let tree;
  store.readRevision = async () => "original";
  store.api = async (route, method = "GET", body) => {
    if (route === "/git/blobs") {
      const sha = `blob-${contents.size}`;
      contents.set(sha, Buffer.from(body.content, body.encoding));
      return { sha };
    }
    if (route.startsWith("/git/blobs/")) {
      return { content: contents.get(route.split("/").at(-1)).toString("base64") };
    }
    if (route === "/git/trees") tree = body.tree;
    return { sha: method };
  };
  const original = { revision: "original", tree: "old-tree", blobs: {}, state };
  assert.deepEqual(await store.readDraftMedia(original, uploads[0].image), uploads[0].bytes);
  await store.write(original, state);
  const blobs = Object.fromEntries(tree.map(({ path, sha }) => [path, sha]));
  assert.equal(tree.length, 10);
  const workspaceBytes = contents.get(blobs[statePath]);
  assert.ok(workspaceBytes.length < 1024 * 1024);
  const savedState = unseal(workspaceBytes.toString("utf8"), key);
  const saved = { ...original, blobs, state: savedState };
  for (const { image, bytes, file } of uploads) {
    assert.equal(savedState.assets[image].data, undefined);
    assert.deepEqual(await store.readDraftMedia(saved, image), bytes);
    assert.notDeepEqual(contents.get(blobs[file]), bytes);
  }

  const [published, discarded, retained] = uploads;
  delete savedState.assets[published.image].stored;
  delete savedState.assets[discarded.image];
  const publicFile = "public" + published.image;
  await store.write(saved, savedState, {
    [publicFile]: { content: published.bytes.toString("base64"), encoding: "base64" },
  });
  const changes = new Map(tree.map(({ path, sha }) => [path, sha]));
  assert.equal(changes.get(published.file), null);
  assert.equal(changes.get(discarded.file), null);
  assert.ok(!changes.has(retained.file));
  assert.deepEqual(contents.get(changes.get(publicFile)), published.bytes);
});
test("GitHub publication creates a single tree and non-forced ref update; stale heads never write", async () => {
  const calls = [],
    head = "a".repeat(40);
  let writes = 0, blobsInFlight = 0, maxBlobsInFlight = 0;
  const fetcher = async (url, options) => {
    const route = new URL(url).pathname.replace("/repos/example/site", "");
    calls.push({
      route,
      method: options.method,
      body: options.body && JSON.parse(options.body),
    });
    const files = Object.fromEntries(
      Object.entries(contentFiles).map(([key, file]) => [
        file,
        key === "sections" ? { ...source[key], large: "x".repeat(1_100_000) } : source[key],
      ]),
    );
    let data;
    if (route === "/git/ref/heads/main") data = { object: { sha: head } };
    else if (route === `/git/commits/${head}`)
      data = { tree: { sha: "old-tree" } };
    else if (route === "/git/trees/old-tree")
      data = {
        tree: Object.keys(files).map((file) => ({ path: `website/content/${file}.json`, type: "blob", sha: file })),
        truncated: false,
      };
    else if (files[route.split("/").at(-1)] && route.startsWith("/git/blobs/"))
      data = {
        content: Buffer.from(JSON.stringify(files[route.split("/").at(-1)])).toString("base64"),
      };
    else if (route === "/git/blobs") {
      maxBlobsInFlight = Math.max(maxBlobsInFlight, ++blobsInFlight);
      await new Promise((resolve) => setImmediate(resolve));
      blobsInFlight--;
      if (JSON.parse(options.body).content === "reject")
        return new Response(null, { status: 503 });
      data = { sha: "blob-" + ++writes };
    } else if (options.method === "POST") {
      writes++;
      data = { sha: "new-" + writes };
    } else if (options.method === "PATCH") data = {};
    else throw new Error(route);
    return Response.json(data);
  };
  const store = new GitHubStore({
    repository: "example/site",
    branch: "main",
    token: "test-token",
    key: "x".repeat(48),
    fetcher,
  });
  const initial = await store.read();
  assert.equal(initial.source.sections.large.length, 1_100_000);
  calls.length = 0;
  await assert.rejects(store.write({ ...initial, revision: "stale" }, initial.state), /다른 변경/);
  assert.equal(writes, 0);
  assert.deepEqual(calls.map((call) => call.route), ["/git/ref/heads/main"]);
  calls.length = 0;
  await store.write(initial, initial.state, {
    "website/content/projects.json": { content: "[]", encoding: "utf-8" },
  });
  assert.equal(calls.length, 6);
  assert.deepEqual(
    calls.filter((call) => call.method === "GET").map((call) => call.route),
    ["/git/ref/heads/main"],
  );
  const tree = calls.find(
    (c) => c.route === "/git/trees" && c.method === "POST",
  );
  assert.equal(tree.body.base_tree, "old-tree");
  assert.deepEqual(
    tree.body.tree.map((e) => e.path).sort(),
    [statePath, "website/content/projects.json"].sort(),
  );
  const ref = calls.find((c) => c.method === "PATCH");
  assert.equal(ref.body.force, false);
  assert.equal(calls.filter((c) => c.method === "PATCH").length, 1);
  const photos = Object.fromEntries(
    Array.from({ length: 9 }, (_, index) => [
      `public/assets/admin/photo-${index}.webp`,
      { content: "ZmlsZQ==", encoding: "base64" },
    ]),
  );
  calls.length = 0;
  await store.write(initial, initial.state, photos);
  assert.equal(maxBlobsInFlight, 4);
  assert.equal(calls.filter((call) => call.route === "/git/blobs").length, 10);
  assert.equal(calls.filter((call) => call.method === "PATCH").length, 1);
  calls.length = 0;
  await assert.rejects(store.write(initial, initial.state, {
    ...photos,
    "rejected.json": { content: "reject", encoding: "utf-8" },
  }), /접근하지 못했습니다/);
  assert.ok(!calls.some((call) => call.route === "/git/trees" || call.method === "PATCH"));
});
