import { existsSync } from 'node:fs';
import path from 'node:path';
import { parseProjectGenres, projectGenreLabels } from './project-genres.mjs';
import { brandColorsSchema, brandLogosSchema, creditListSchema, defaultBrandColors, descriptionBlocksSchema, siteInfoSchema } from './admin-model.mjs';
import { homeActivityImages } from './home-activity-images.mjs';

/** @param {any} data @param {{root?: string, fileExists?: typeof existsSync}} [options] */
export function validateContent(data, {root = process.cwd(), fileExists = existsSync} = {}) {
  const errors = [];
  const requireValue = (condition, label) => { if (!condition) errors.push(label); };
  const text = value => typeof value === 'string' && value.trim().length > 0;
  const media = (value, label) => {
    if (!text(value) || /^(?:https?:)?\/\//.test(value) || value.includes('..')) { errors.push(`${label}: 로컬 미디어 경로가 필요합니다`); return; }
    requireValue(fileExists(path.join(root, 'public', value.replace(/^\//, ''))), `${label}: 파일 없음 (${value})`);
  };
  const url = (value, label) => {
    try { requireValue(['http:', 'https:'].includes(new URL(value).protocol), `${label}: HTTP(S) URL이 필요합니다`); } catch { errors.push(`${label}: 올바르지 않은 URL`); }
  };
  const descriptionBlocks = (value, label) => {
    const parsed = descriptionBlocksSchema.safeParse(value);
    requireValue(parsed.success, `${label}: 설명 콘텐츠 형식이 올바르지 않습니다`);
    if (!parsed.success) return;
    for (const block of parsed.data ?? []) if (block.type === 'image') media(block.image, label);
  };
  const unique = (items, label) => {
    requireValue(Array.isArray(items), `${label}: 배열이 필요합니다`);
    const seen = new Set();
    for (const item of items || []) {
      requireValue(text(item.id) && /^[a-z0-9-]+$/.test(item.id), `${label}: 잘못된 ID (${item.id})`);
      requireValue(!seen.has(item.id), `${label}: 중복 ID (${item.id})`);
      seen.add(item.id);
      requireValue(text(item.title), `${label}/${item.id}: 제목 누락`);
    }
    return seen;
  };
  const ids = unique(data.projects, 'projects');
  const activityIds = unique(data.activities, 'activities');
  let genres = projectGenreLabels();
  try {
    const definitions = data.settings.project_genres === undefined ? [] : data.settings.project_genres;
    genres = projectGenreLabels({}, parseProjectGenres(definitions));
  } catch (error) {
    errors.push(`project_genres: ${error.message}`);
  }
  for (const p of data.projects) {
    requireValue(text(p.description), `${p.id}: 설명 누락`);
    requireValue(Array.isArray(p.categories) && p.categories.length > 0 &&
      new Set(p.categories).size === p.categories.length &&
      p.categories.every(v => typeof v === 'string' && Object.hasOwn(genres, v)), `${p.id}: 잘못된 장르`);
    requireValue(Array.isArray(p.tags) && p.tags.every(text), `${p.id}: 잘못된 태그`);
    requireValue(Number.isInteger(p.image_width) && p.image_width > 0 && Number.isInteger(p.image_height) && p.image_height > 0, `${p.id}: 이미지 크기 누락`);
    media(p.image, `${p.id}/image`);
    if (p.video) media(p.video, `${p.id}/video`);
    for (const [type, value] of Object.entries(p.links || {})) url(value, `${p.id}/links/${type}`);
    const detail = data.projectDetails[p.id];
    requireValue(text(detail?.introduction), `${p.id}: 상세 소개 누락`);
    descriptionBlocks(detail?.descriptionBlocks, `${p.id}/descriptionBlocks`);
    for (const field of ['systems','development','facts','milestones']) {
      if (detail?.[field] !== undefined) {
        requireValue(Array.isArray(detail[field]), `${p.id}/${field}: 배열이 필요합니다`);
        for (const entry of Array.isArray(detail[field]) ? detail[field] : []) {
          const keys = field === 'facts' ? ['label','value'] : field === 'milestones' ? ['label','body'] : ['title','body'];
          requireValue(keys.every(k => text(entry[k])), `${p.id}/${field}: 필수 텍스트 누락`);
        }
      }
    }
  }
  for (const id of Object.keys(data.projectDetails)) requireValue(ids.has(id), `project-details: 알 수 없는 프로젝트 ${id}`);
  for (const a of data.awards) {
    requireValue(Number.isInteger(a.year) && a.year >= 2021, `awards: 잘못된 연도 ${a.year}`);
    requireValue(text(a.award) && text(a.event), 'awards: 수상명·대회명 누락');
    requireValue(a.project_id === null ? text(a.unlinked_reason) : ids.has(a.project_id), `awards/${a.project}: 올바른 project_id 또는 미연결 사유가 필요합니다`);
    if (a.source_url) url(a.source_url, `awards/${a.project ?? a.event}/source_url`);
  }
  const activityAliases = new Set();
  for (const a of data.activities) {
    if (a.sourceId && a.sourceId !== a.id) {
      requireValue(typeof a.sourceId === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(a.sourceId), `activities/${a.id}: 잘못된 이전 주소 ID`);
      requireValue(!activityIds.has(a.sourceId) && !activityAliases.has(a.sourceId), `activities/${a.id}: 이전 주소 ID 충돌 (${a.sourceId})`);
      activityAliases.add(a.sourceId);
    }
    requireValue(['seminar','study','event','community','academic','other'].includes(a.categoryId), `${a.id}: 잘못된 활동 분류`);
    requireValue(Array.isArray(a.cohorts) && a.cohorts.every(text), `${a.id}: 잘못된 기수 표시`);
    requireValue(a.generationNumbers?.length && a.generationNumbers.every(n => Number.isInteger(n) && n > 0), `${a.id}: 잘못된 기수`);
    requireValue(text(a.date), `${a.id}: 날짜 표시 누락`);
    if (a.dateStart) requireValue(/^\d{4}-\d{2}-\d{2}$/.test(a.dateStart), `${a.id}: 잘못된 시작일`);
    media(a.image, `${a.id}/image`);
    descriptionBlocks(a.descriptionBlocks, `${a.id}/descriptionBlocks`);
    for (const link of a.externalLinks || []) url(typeof link === 'string' ? link : link.url, `${a.id}/externalLinks`);
  }
  url(data.settings.site_url, 'site_url');
  requireValue(siteInfoSchema.shape.homeStats.safeParse(data.settings.home_stats ?? []).success, 'home_stats: 통계 카드의 제목과 표시값을 확인하세요');
  requireValue(brandColorsSchema.safeParse(data.settings.brand_colors ?? defaultBrandColors).success, 'brand_colors: 각 색상은 6자리 HEX 코드여야 합니다');
  requireValue(siteInfoSchema.shape.logoDesignCredit.safeParse(data.settings.logo_design_credit).success, 'logo_design_credit: 로고 디자이너 이름은 200자 이내여야 합니다');
  for (const field of ['logo_design_credits', 'site_credits']) {
    requireValue(creditListSchema.optional().safeParse(data.settings[field]).success, `${field}: 크레딧 이름과 링크를 확인하세요`);
  }
  const logos = brandLogosSchema.safeParse(data.settings.brand_logos ?? []);
  requireValue(logos.success, 'brand_logos: 로고 이름과 다운로드 파일을 확인하세요');
  for (const logo of logos.data ?? []) {
    media(logo.file, `brand_logos/${logo.id}`);
    if (logo.preview) media(logo.preview, `brand_logos/${logo.id}/preview`);
  }
  for (const id of data.settings.featured_projects) requireValue(ids.has(id), `featured_projects: 알 수 없는 ID ${id}`);
  for (const [field, minimum] of [['hero_images', 2], ['join_images', 1]]) {
    const photos = data.settings[field];
    if (field === 'join_images' && photos === undefined) continue;
    requireValue(Array.isArray(photos), `${field}: 사진 목록이 필요합니다`);
    if (!Array.isArray(photos)) continue;
    const distinct = new Set(photos.map(photo => photo?.image?.replace?.(/^\//, '')));
    requireValue(photos.length >= minimum && distinct.size === photos.length, `${field}: 서로 다른 사진을 최소 ${minimum}개 지정하세요`);
    for (const photo of photos) {
      media(photo?.image, field);
      requireValue(text(photo?.alt), `${field}: 대체 텍스트 누락`);
    }
  }
  for (const {image} of Object.values(homeActivityImages(data.settings))) media(image, 'home-activities');
  if (data.sponsors.president !== undefined)
    requireValue(siteInfoSchema.shape.president.safeParse(data.sponsors.president).success, 'president: 회장 이름과 링크를 확인하세요');
  requireValue(siteInfoSchema.shape.email.safeParse(data.sponsors.inquiry.contact.email).success, 'inquiry: 문의 이메일을 확인하세요');
  requireValue(siteInfoSchema.shape.applicationURL.safeParse(data.sponsors.application?.url).success, 'application: 지원하기 링크를 확인하세요');
  const sponsors = siteInfoSchema.shape.sponsors.safeParse(data.sponsors.sponsors);
  requireValue(sponsors.success, 'sponsors: 후원사 이름, 링크, 로고 또는 중복 ID를 확인하세요');
  for (const sponsor of sponsors.data ?? []) media(sponsor.web_image, `${sponsor.id}/logo`);
  for (const [key, s] of Object.entries(data.sections)) requireValue(text(s.title) && typeof s.description === 'string' && (key === 'join' || text(s.description)), `sections/${key}: 제목·설명 누락`);
  for (const [source, variants] of Object.entries(data.imageVariants || {})) {
    media(source,'image-variants/source');
    requireValue(Array.isArray(variants) && variants.length > 0, `image-variants/${source}: 변환 정보 누락`);
    for (const variant of Array.isArray(variants) ? variants : []) {
      media(variant.src,`image-variants/${source}`);
      requireValue(Number.isInteger(variant.width) && variant.width > 0 && Number.isInteger(variant.height) && variant.height > 0, `image-variants/${source}: 잘못된 이미지 크기`);
    }
  }
  if (errors.length) throw new Error(`콘텐츠 검증 실패:\n- ${errors.join('\n- ')}`);
  return data;
}
