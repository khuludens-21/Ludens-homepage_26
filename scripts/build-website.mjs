import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { validateContent } from '../website/lib/validate-content.mjs';
import { brandColorsSchema, defaultBrandColors, readLogoDesignCredits, readSiteCredits } from '../website/lib/admin-model.mjs';
import { projectGenreLabels } from '../website/lib/project-genres.mjs';
import { createHeroBootstrap } from '../website/lib/hero-bootstrap.mjs';
import { homeActivityImages } from '../website/lib/home-activity-images.mjs';
import { renderArchiveCard, renderActivityCard, renderAwardCard, renderProjectDetail, renderActivityDetail, imageMarkup, awardBadge, categoryLabels, activityURL, projectURL } from '../public/site-markup.mjs';

// Node-only build so the editable package also works on Next.js hosting.
const root = fileURLToPath(new URL('../', import.meta.url));
const read = file => readFileSync(path.join(root, file), 'utf8');
const content = name => JSON.parse(read(`website/content/${name}.json`));
const settings = content('site-settings');
const sponsors = content('sponsors');
const projectData = content('projects');
const projects = Array.isArray(projectData) ? projectData : projectData.projects;
const activities = content('activities');
const awards = content('awards');
const projectDetails = content('project-details');
const resolvedAwards = awards;
const awardCounts = new Map(projects.map(item => [item.id, resolvedAwards.filter(award => award.project_id === item.id).length]));
const sections = content('sections');
const variants = content('image-variants');
validateContent({projects, activities, awards, projectDetails, settings, sponsors, sections, imageVariants:variants}, {root});
const genreLabels = projectGenreLabels(settings);
const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[c]);
const asset = value => /^(https?:|data:)/.test(value) ? value : '/' + value.replace(/^\/+/, '');
const withImage = item => {
  const imageVariants=variants[asset(item.image)];
  const original=imageVariants?.at(-1);
  return {...item,image:asset(item.image),image_variants:imageVariants,...(original ? {image_width:original.width,image_height:original.height} : {})};
};
const withDescriptionImages = item => item.descriptionBlocks
  ? {...item, descriptionBlocks: item.descriptionBlocks.map(block => block.type === 'image' ? withImage(block) : block)}
  : item;
// The activity grid has two columns through 1000px and four on wider screens.
const homeActivitySizes = '(max-width: 380px) calc(50vw - 27px), (max-width: 760px) calc(50vw - 31px), (max-width: 1000px) calc(45vw - 27px), min(calc(22.5vw - 25px), 326px)';
const homeActivityMarkup = Object.fromEntries(Object.entries(homeActivityImages(settings)).map(([key, photo]) =>
  [key, imageMarkup(withImage(photo), {...photo, sizes: homeActivitySizes})],
));
const publicDetail = detail => withDescriptionImages(Object.fromEntries(Object.entries(detail).filter(([key]) => !['source_urls','metadata_source','source_notes'].includes(key))));
const runtimeProjects = projects.map(item => withImage({id:item.id,title:item.title,description:item.description,categories:item.categories,tags:item.tags,links:item.links,image:item.image,image_width:item.image_width,image_height:item.image_height,...(item.video ? {video:asset(item.video)} : {}),detail:publicDetail(projectDetails[item.id]),award_count:awardCounts.get(item.id)}));
const projectSummaries = runtimeProjects.map(({ detail, ...project }) => project);
const runtimeActivities = activities.map(item => withDescriptionImages(withImage(item)));
const activitySummaries = runtimeActivities.map(({
  id, title, category, categoryId, categories, cohorts, generationNumbers,
  date, dateStart, date_as_recorded, description, image, image_width, image_height, image_variants,
  descriptionBlocks, externalLinks,
}) => ({
  id, title, category, categoryId, categories, cohorts, generationNumbers,
  date, dateStart, date_as_recorded, description, image, image_width, image_height, image_variants,
  hasDetailExtras: Boolean(descriptionBlocks?.length || externalLinks?.length),
}));
const template = name => read(`website/src/${name}.html`);
const contact = sponsors.inquiry.contact;
const president = sponsors.president;
const creditName = ({ name, url }) => url
  ? `<a href="${escape(url)}" target="_blank" rel="noopener noreferrer">${escape(name)}</a>`
  : escape(name);
const siteCredits = readSiteCredits(settings);
const shared = {
  ...Object.fromEntries(Object.entries(sections).flatMap(([key, section]) => [
    [`${key.toUpperCase()}_TITLE`, escape(section.title)],
    [`${key.toUpperCase()}_DESCRIPTION`, escape(section.description)],
    [`${key.toUpperCase()}_HOME_DESCRIPTION`, escape(section.home_description ?? section.description)],
  ])),
  FORM: escape(sponsors.application.url), EMAIL: escape(contact.email),
  SITE_CREDIT: siteCredits.length ? `<span>Created by ${siteCredits.map(creditName).join(', ')}</span>` : '',
  PRESIDENT_CREDIT: president?.name ? `<span>회장 ${creditName(president)}</span>` : '',
  PHONE: escape(contact.phone), KAKAO: escape(contact.kakao),
  NOTION: escape(sponsors.external_channels.notion_header),
  INSTAGRAM: escape(sponsors.external_channels.instagram),
  YOUTUBE: escape(sponsors.external_channels.youtube),
};
const fill = (source, values) => source.replace(/\{\{(\w+)\}\}/g, (_, key) => {
  if (!(key in values)) throw new Error(`Unknown template placeholder: ${key}`);
  return values[key];
});

function sponsorCards(home = false) {
  return sponsors.sponsors.map(item => {
    const src = asset(item.web_image);
    const image = `<img src="${escape(src)}" alt="${escape(item.name)}" width="${item.width}" height="${item.height}" loading="lazy">`;
    // Keep the university's colored crest; brighten only the wordmark on dark surfaces.
    const logo = src === '/assets/sponsor/khu.webp' ? `<span class="sponsor-wordmark-khu">${image}<img class="sponsor-wordmark-contrast" src="${escape(src)}" alt="" aria-hidden="true" width="${item.width}" height="${item.height}" loading="lazy"></span>` : image;
    const surface = escape(item.suggested_surface);
    const appearance = src.startsWith('/assets/admin/')
      ? `sponsor-uploaded-${surface}`
      : `surface-${surface}${['/assets/sponsor/smilegate-futurelab.webp', '/assets/sponsor/backend.webp', '/assets/sponsor/lemon-sound.webp'].includes(src) ? ' logo-on-light' : ''}`;
    return `<a class="${home ? 'home-sponsor-card' : 'sponsor-card'}" href="${escape(item.url)}" target="_blank" rel="noopener noreferrer" aria-label="${escape(item.name)} 공식 사이트 새 창으로 열기"><div class="sponsor-logo ${appearance}">${logo}</div></a>`;
  }).join('');
}

const projectMap = new Map(projects.map(item => [item.id, item]));
const homeProjects = [...settings.featured_projects.map(id => {
  if (!projectMap.has(id)) throw new Error(`Featured project does not exist: ${id}`);
  return projectMap.get(id);
}), ...projects.filter(item => !settings.featured_projects.includes(item.id))].map(item => {
  return `<article class="home-project"><a class="home-project-thumbnail" href="/project/${escape(item.id)}" data-project="${escape(item.id)}" aria-label="${escape(item.title)}${awardCounts.get(item.id) ? ' 수상' : ''} 프로젝트 자세히 보기" data-title="${escape(item.title)}" data-description="${escape(item.home_description ?? item.description)}" draggable="false">${imageMarkup(withImage(item))}${awardCounts.get(item.id) ? awardBadge : ''}</a></article>`;
}).join('');
const stats = (settings.home_stats || []).map(item => `<div class="home-stat"><dt>${escape(item.label)}</dt><dd>${escape(item.value)}</dd></div>`).join('');
const brandColors = brandColorsSchema.parse(settings.brand_colors ?? defaultBrandColors);
const logoDesignCredits = readLogoDesignCredits(settings);
const logoCards = (settings.brand_logos ?? []).map(({ name, file, filename, preview, surface }) => {
  const originalPreview = preview === '/assets/brand/ludens-controller-mono.png';
  const artwork = preview
    ? `<div class="logo-download-preview${originalPreview ? ' logo-download-preview--controller' : ''}" data-surface="${escape(surface)}">
        <img src="${escape(asset(preview))}" alt="" loading="lazy" decoding="async">
      </div>`
    : '';
  return `<li class="logo-download-item">
    ${artwork}
    <h3>${escape(name)}</h3>
    <a class="text-link" href="${escape(file)}" download="${escape(filename)}" aria-label="${escape(name)} AI 다운로드">AI 다운로드 <span aria-hidden="true">↓</span></a>
  </li>`;
}).join('');
const years = ['all', ...[...new Set(awards.map(item => Number(item.year)))].sort((a, b) => b - a)];
const yearButtons = years.map(year => `<button data-year="${year}" aria-pressed="${year === 'all'}"${year === 'all' ? ' class="is-active"' : ''}>${year === 'all' ? '전체' : year}</button>`).join('');
const awardsSection = fill(template('awards-section'), { AWARD_YEARS: yearButtons, AWARD_CARDS: awards.map(renderAwardCard).join('') });
const generations = ['all', ...[...new Set(activities.flatMap(item => item.generationNumbers))].sort((a, b) => b - a)];
const generationButtons = generations.map(value => `<button type="button" data-generation="${value}" aria-pressed="${value === 'all'}">${value === 'all' ? '전체' : value + '기'}</button>`).join('');
const initialArchiveSize = 12;
function archiveFallback(items, url, label) {
  const remaining = items.slice(initialArchiveSize);
  if (!remaining.length) return '';
  const links = remaining.map(({id, title}) => `<li><a href="${url(id)}">${escape(title)}</a></li>`).join('');
  return `<details class="archive-fallback"><summary>${label}</summary><ul>${links}</ul></details>`;
}

const definitions = {
  home: ['경희대학교 게임 제작 동아리', '경희대학교 게임 제작 동아리 루덴스. 대표 활동, 게임 포트폴리오, 활동 커리큘럼과 스폰서를 한눈에 살펴보세요.', 'home-body', {
    ...homeActivityMarkup,
    PROJECTS: homeProjects, STATS: stats, SPONSORS: sponsorCards(true), AWARDS: awardsSection,
  }],
  project: [sections.project.title, sections.project.description, 'project-body', {
    AWARDS: awardsSection,
    PROJECT_COUNT: String(projects.length),
    PROJECT_FILTERS: Object.entries(genreLabels).map(([id, label]) =>
      `<button data-filter="${escape(id)}" aria-pressed="false">${escape(id === 'vr' && label === categoryLabels.vr ? 'VR' : label)}</button>`,
    ).join(''),
    PROJECT_CARDS: runtimeProjects.slice(0, initialArchiveSize).map(project => renderArchiveCard(project, {genreLabels})).join(''),
    ARCHIVE_FALLBACK: archiveFallback(projects, projectURL, '나머지 프로젝트'),
  }],
  activity: [sections.activity.title, sections.activity.description, 'activity-body', {
    GENERATIONS: generationButtons,
    ACTIVITY_COUNT: String(activities.length),
    ACTIVITY_CARDS: runtimeActivities.slice(0, initialArchiveSize).map(renderActivityCard).join(''),
    ARCHIVE_FALLBACK: archiveFallback(activities, activityURL, '나머지 활동 기록'),
  }],
  sponsor: [sections.sponsor.title, sections.sponsor.description, 'sponsor-body', { SPONSORS: sponsorCards() }],
  join: [sections.join.title, '루덴스 공식 지원서와 문의 채널을 안내합니다.', 'join-body', {}],
  logos: ['루덴스 로고 다운로드', '루덴스 공식 로고의 Adobe Illustrator 원본과 브랜드 컬러, 로고 사용 안내를 확인할 수 있습니다.', 'logos-body', {
    LOGO_DESIGN_CREDIT: logoDesignCredits.length
      ? `<p class="logo-design-credit">Designed by ${logoDesignCredits.map(creditName).join(', ')}</p>` : '',
    BRAND_COLORS_HIDDEN: brandColors.length ? '' : ' hidden',
    BRAND_COLORS: brandColors.map((color) => `<li>
      <span class="brand-color-swatch" style="background-color: ${color}" aria-hidden="true"></span>
      <code>${color}</code>
    </li>`).join(''),
    LOGOS: logoCards ? `<ul class="logo-download-list">${logoCards}</ul>` : '<p>등록된 로고가 없습니다.</p>',
  }],
  error: ['페이지를 찾을 수 없습니다', '루덴스 홈페이지로 돌아가 주세요.', 'error-body', {}],
};
const pages = {};
for (const [key, [title, description, bodyTemplate, values]] of Object.entries(definitions)) {
  const body = fill(template(bodyTemplate), { ...shared, ...values });
  pages[key] = {
    title: `${title} — LUDENS`, description,
    className: `page-${key === 'home' ? 'about' : key} clarity-edition`,
    html: fill(template('shell'), { ...shared, BODY: body, HOME_PREFIX: key === 'home' ? '' : '/' }),
  };
}
mkdirSync(path.join(root, 'src/generated'), { recursive: true });
writeFileSync(path.join(root, 'src/generated/website-pages.json'), JSON.stringify(pages));

function detailPages(items, kind, renderer) {
  const project = kind === 'project';
  const label = project ? '프로젝트' : '활동';
  const titleID = project ? 'detail-title' : 'activity-detail-title';
  const shell = template('detail-shell');
  return Object.fromEntries(items.map((item,index) => {
    const adjacent = (direction, text, position) => {
      const target = items[project ? (position + items.length) % items.length : position];
      const name = target ? `${direction} ${label}: ${target.title}` : `${direction} ${label} 없음`;
      const destination = target ? `href="/${kind}/${escape(target.id)}"` : 'role="link" aria-disabled="true"';
      return `<a class="text-link" ${destination} aria-label="${escape(name)}">${text}</a>`;
    };
    const html = fill(shell, {
      DETAIL: renderer(item),
      DETAIL_KIND: kind,
      DETAIL_LABEL: label,
      TITLE_ID: titleID,
      LIST_URL: `/${kind}`,
      PREVIOUS: adjacent('이전', '← 이전', index - 1),
      NEXT: adjacent('다음', '다음 →', index + 1),
    });
    return [item.id,{title:`${item.title} — LUDENS`,description:(item.detail?.introduction || item.description || item.title).slice(0,180),image:item.image,className:`page-${kind} clarity-edition`,html}];
  }));
}
writeFileSync(path.join(root,'src/generated/project-pages.json'),JSON.stringify(detailPages(runtimeProjects,'project',item => renderProjectDetail(item,awards,{standalone:true,fullscreen:true,genreLabels}))));
writeFileSync(path.join(root,'src/generated/project-detail-data.json'),JSON.stringify(
  Object.fromEntries(runtimeProjects.map(({ id, detail }) => [id, detail])),
));
writeFileSync(path.join(root,'src/generated/activity-pages.json'),JSON.stringify(detailPages(runtimeActivities,'activity',item => renderActivityDetail(item,{fullscreen:true}))));
writeFileSync(path.join(root,'src/generated/activity-detail-data.json'),JSON.stringify(
  Object.fromEntries(runtimeActivities.map(({ id, descriptionBlocks, externalLinks }) => [id, {descriptionBlocks, externalLinks}])),
));
const heroInit = createHeroBootstrap(settings.hero_images.map(withImage), settings.join_images?.map(withImage));
writeFileSync(path.join(root,'src/generated/hero-init.json'),JSON.stringify(heroInit));
writeFileSync(path.join(root,'src/generated/scroll-reset.json'),JSON.stringify(read('public/scroll-reset.js')));
writeFileSync(path.join(root,'public/hero-init.js'),heroInit);

// Shared module URLs let browsers reuse data and controllers across documents.
const json = value => JSON.stringify(value).replace(/</g, '\\u003c');
const writeRuntime = (name, lines) => writeFileSync(path.join(root,`public/website-runtime-${name}.js`), lines.join('\n') + '\n');
const markupImport = "import * as markup from '/site-markup.mjs';";
writeRuntime('project-data', [
  markupImport,
  'window.LudensMarkup = markup;',
  `window.LUDENS_DATA = ${json({projects:projectSummaries,awards:resolvedAwards,genreLabels,hasSeparateProjectDetails:true})};`,
]);
writeRuntime('activity-data', [
  markupImport,
  "import * as navigation from '/activity-navigation.mjs';",
  'window.LudensMarkup = markup;',
  'window.LudensActivityNavigation = navigation;',
  `window.LUDENS_SITE_DATA = ${json({activities:activitySummaries})};`,
]);
const shellScripts = ['navigation.js', 'site-shell.js'];
const runtimes = {
  home: [...shellScripts, 'website-runtime-project-data.js', 'experience.js', 'main.js', 'detail-media.js'],
  project: [...shellScripts, 'website-runtime-project-data.js', 'archive-load.js', 'project-archive.js', 'main.js', 'detail-media.js'],
  activity: [...shellScripts, 'website-runtime-activity-data.js', 'archive-load.js', 'activities.js', 'detail-media.js'],
  sponsor: shellScripts,
  join: shellScripts,
  logos: shellScripts,
  error: shellScripts,
  detail: ['navigation.js', 'detail-page.js', 'detail-media.js'],
};
for (const [page, scripts] of Object.entries(runtimes)) {
  writeRuntime(page, scripts.map(script => `import '/${script}';`));
}
console.log(`Built LUDENS: ${Object.keys(pages).length} page templates, ${projects.length} projects, ${activities.length} activities.`);
// An existing local preview opts this checkout into refreshing its ignored files.
if (existsSync(path.join(root, 'public/__mobile-preview.html'))) {
  await import('./build-mobile-preview.mjs');
}
