import { youtubeVideoID } from './detail-content.mjs';

// Shared by the HTML build and browser controllers: one source for each card/detail.
export const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const categoryLabels = {action:'액션', adventure:'어드벤처', puzzle:'퍼즐', horror:'공포', simulation:'시뮬레이션', vr:'VR / XR'};
export const genreOf = (project, labels = categoryLabels) => (project.categories || []).map(value => labels[value] || value).join(' · ');
export const projectURL = id => `/project/${encodeURIComponent(id)}`;
export const activityURL = id => `/activity/${encodeURIComponent(id)}`;
export const awardBadge = '<span class="project-award-badge"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path d="m3 6 5 4 4-7 4 7 5-4-2 12H5L3 6Z" fill="currentColor"/><path d="M6 21h12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg><span class="sr-only">수상 프로젝트</span></span>';
export function safeURL(value) {
  if (typeof value !== 'string') return '';
  if (value.startsWith('/')) {
    // Browsers normalize backslashes and remove tabs/newlines in URLs.
    return value.startsWith('//') || /[\\\t\r\n]/.test(value) ? '' : value;
  }
  try { return ['https:', 'http:'].includes(new URL(value).protocol) ? value : ''; } catch { return ''; }
}
export function imageSources(item, {detailed = false, standalone = false} = {}) {
  if (!item.image_variants?.length) return null;
  return {
    srcset: item.image_variants.map(variant => `${variant.src} ${variant.width}w`).join(', '),
    sizes: detailed
      ? standalone ? '(max-width: 1110px) 100vw, 1110px' : '100vw'
      : '(max-width: 760px) 50vw, (max-width: 1000px) 25vw, 360px',
  };
}
export function imageMarkup(item, {alt = `${item.title} 프로젝트 이미지`, detailed = false, standalone = false, sizes, className} = {}) {
  const sources = imageSources(item, {detailed, standalone});
  const responsive = sources ? ` srcset="${escapeHTML(sources.srcset)}" sizes="${escapeHTML(sizes ?? sources.sizes)}"` : '';
  return `<img${className ? ` class="${escapeHTML(className)}"` : ''} src="${escapeHTML(safeURL(item.image))}"${responsive} alt="${escapeHTML(alt)}" width="${item.image_width || 1400}" height="${item.image_height || 900}" loading="${detailed ? 'eager' : 'lazy'}" decoding="async">`;
}
export function renderArchiveCard(project, {genreLabels} = {}) {
  return `<a class="archive-card" href="${projectURL(project.id)}" data-project="${escapeHTML(project.id)}" aria-label="${escapeHTML(project.title)}${project.award_count ? ' 수상' : ''} 프로젝트 상세 보기"><span class="archive-media">${imageMarkup(project)}${project.award_count ? awardBadge : ''}</span><span class="archive-meta"><span class="archive-category">${escapeHTML(genreOf(project, genreLabels))}</span><h3>${escapeHTML(project.title)}</h3><p>${escapeHTML(project.description)}</p></span><span class="archive-arrow" aria-hidden="true">↗</span></a>`;
}
export function renderAwardCard(award) {
  const id = award.project_id;
  const source = id ? '' : safeURL(award.source_url);
  const tag = id || source ? 'a' : 'div';
  const attributes = id
    ? ` href="${projectURL(id)}" data-project="${escapeHTML(id)}" aria-label="${escapeHTML(award.project)} · ${award.year} ${escapeHTML(award.award)} 프로젝트 보기"`
    : source ? ` href="${escapeHTML(source)}" target="_blank" rel="noopener noreferrer" aria-label="${escapeHTML(award.project || award.event)} · ${award.year} ${escapeHTML(award.award)} 수상 공지 보기"` : '';
  const caption = award.project || (source ? '수상 공지' : '—');
  return `<${tag} class="award-card"${attributes}><span class="award-card-top"><span class="award-card-prize">${escapeHTML(award.source_label || award.award)}</span><span class="award-card-year">${award.year}</span></span><span class="award-card-event">${escapeHTML(award.event)}</span><span class="award-card-project">${escapeHTML(caption)}${source ? ' <span aria-hidden="true">↗</span>' : ''}</span></${tag}>`;
}
export function renderActivityCard(item) {
  const note = item.date_as_recorded === true ? ' (원문 표기)' : '';
  return `<a class="activity-card" href="${activityURL(item.id)}" data-activity="${escapeHTML(item.id)}" aria-label="${escapeHTML(item.title)} 활동 상세 보기"><span class="activity-image">${imageMarkup(item, {alt:`${item.title} 활동 사진`})}</span><span class="activity-card-body"><span class="activity-tags"><span class="activity-category">${escapeHTML(item.category)}</span>${(item.cohorts || []).map(c => `<span class="activity-cohort">${escapeHTML(c)}</span>`).join('')}</span><h3>${escapeHTML(item.title)}</h3><time class="activity-date"${item.dateStart ? ` datetime="${escapeHTML(item.dateStart)}"` : ''}>${escapeHTML(item.date)}${note}</time></span></a>`;
}
function renderYouTube(url) {
  const watch = escapeHTML(url);
  return `<div class="detail-youtube"><div class="detail-youtube-player"><a class="detail-youtube-play" href="${watch}" target="_blank" rel="noopener noreferrer"><span aria-hidden="true">▶</span> YouTube 재생</a></div><a class="detail-youtube-link" href="${watch}" target="_blank" rel="noopener noreferrer">YouTube에서 보기 ↗</a></div>`;
}

function renderDescriptionBlocks(blocks = [], urls = []) {
  const embedded = new Set();
  const video = url => {
    const id = youtubeVideoID(url);
    if (!id || embedded.has(id)) return '';
    embedded.add(id);
    return renderYouTube(url);
  };
  const body = blocks.map(block => {
    if (block.type === 'text') return `<p class="detail-description">${escapeHTML(block.text)}</p>`;
    if (block.type === 'image') {
      return `<figure class="detail-body-image">${imageMarkup(block, {alt: block.alt, sizes: '(max-width: 760px) calc(100vw - 44px), min(100vw, 1050px)'})}</figure>`;
    }
    return block.type === 'youtube' ? video(block.url) : '';
  }).join('');
  const content = body + urls.map(video).join('');
  return content ? `<div class="detail-body-media">${content}</div>` : '';
}

/** @param {any} detail @param {{links?: Record<string,string>}} [project] */
export function renderProjectSections(detail, project) {
  const paragraph = (title, body) => body ? `<section class="detail-section"><h3>${escapeHTML(title)}</h3><p>${escapeHTML(body)}</p></section>` : '';
  const entries = (title, values) => values?.length ? `<section class="detail-section"><h3>${title}</h3><div class="detail-entries">${values.map(v => `<div class="detail-entry"><h4>${escapeHTML(v.title)}</h4><p>${escapeHTML(v.body)}</p></div>`).join('')}</div></section>` : '';
  const facts = detail.facts?.length ? `<section class="detail-section detail-project-info"><h3>개발·제작 정보</h3><dl class="detail-facts">${detail.facts.map(f => `<div${f.label === '팀 구성' ? ' class="detail-fact-wide"' : ''}><dt>${escapeHTML(f.label)}</dt><dd>${escapeHTML(f.value)}</dd></div>`).join('')}</dl></section>` : '';
  const features = !detail.systems?.length && detail.features?.length
    ? `<section class="detail-section"><h3>주요 특징</h3><ul>${detail.features.map(f => `<li>${escapeHTML(f)}</li>`).join('')}</ul></section>`
    : '';
  const milestones = detail.milestones?.length
    ? `<section class="detail-section"><h3>출시·전시 이력</h3><dl class="detail-milestones">${detail.milestones.map(m => `<div><dt>${escapeHTML(m.label)}</dt><dd>${escapeHTML(m.body)}</dd></div>`).join('')}</dl></section>`
    : '';
  return renderDescriptionBlocks(detail.descriptionBlocks, Object.values(project?.links || {}))
    + facts + paragraph(detail.planning_title || '기획 의도', detail.planning)
    + paragraph('플레이 방식', detail.gameplay) + entries('핵심 시스템', detail.systems)
    + features + entries('개발 및 제작', detail.development) + milestones;
}
/** @param {{standalone?: boolean, fullscreen?: boolean, genreLabels?: Record<string, string>, deferSections?: boolean}} [options] */
export function renderProjectDetail(project, awards, options = {}) {
  const {standalone = false, fullscreen = !standalone, genreLabels, deferSections = false} = options;
  const detail = project.detail || {};
  const labels = {youtube:'소개 영상 보기', github:'GitHub', steam:'Steam에서 보기', itch:'itch.io에서 플레이', results:'수상 공지 보기', coverage:'행사 기사 보기'};
  const links = Object.entries(project.links || {}).filter(([,url]) => safeURL(url) && !youtubeVideoID(url)).map(([type,url]) => `<a href="${escapeHTML(url)}" target="_blank" rel="noopener noreferrer">${escapeHTML(labels[type] || type)} <span aria-hidden="true">↗</span></a>`).join('');
  const related = awards.filter(a => a.project_id === project.id);
  const heading = standalone ? 'h1' : 'h2';
  const visual = project.video ? `<video controls playsinline preload="none" poster="${escapeHTML(project.image)}" aria-label="${escapeHTML(project.title)} 게임플레이 미리보기"><source src="${escapeHTML(safeURL(project.video))}" type="video/mp4"></video>` : imageMarkup(project, {detailed:true, standalone:!fullscreen});
  const sections = deferSections ? '' : renderProjectSections(detail, project);
  return `<div class="detail-visual">${visual}</div><div class="detail-content"><p class="eyebrow">${escapeHTML(genreOf(project, genreLabels))}</p><${heading} id="detail-title">${escapeHTML(project.title)}</${heading}><p class="detail-description">${escapeHTML(detail.introduction || project.description)}</p><div class="detail-tags">${(project.tags || []).map(t => `<span>${escapeHTML(t)}</span>`).join('')}</div>${links ? `<div class="detail-links">${links}</div>` : ''}<div class="detail-sections">${sections}</div>${related.length ? `<div class="detail-awards"><h3>수상 기록</h3><ul>${related.map(a => `<li><span>${a.year} · ${escapeHTML(a.award)}</span><span>${escapeHTML(a.event)}</span></li>`).join('')}</ul></div>` : ''}</div>`;
}
export function renderActivityDetailExtras(item) {
  const external = item.externalLinks || [];
  const links = external.map(link => {
    const url = safeURL(typeof link === 'string' ? link : link.url);
    if (!url || youtubeVideoID(url)) return '';
    const name = typeof link === 'string' ? '관련 링크 열기' : link.label || link.title || '관련 링크 열기';
    return `<a class="text-link" href="${escapeHTML(url)}" target="_blank" rel="noopener noreferrer">${escapeHTML(name)} ↗</a>`;
  }).join('');
  const body = renderDescriptionBlocks(item.descriptionBlocks, external.map(link => typeof link === 'string' ? link : link.url));
  return body + (links ? `<div class="activity-detail-links">${links}</div>` : '');
}
export function renderActivityDetail(item, {standalone = true, fullscreen = !standalone} = {}) {
  const note = item.date_as_recorded === true;
  const heading = standalone ? 'h1' : 'h2';
  const category = item.category ? `<span class="activity-category">${escapeHTML(item.category)}</span>` : '';
  const cohorts = (item.cohorts || []).map(value => `<span class="activity-cohort">${escapeHTML(value)}</span>`).join('');
  const date = escapeHTML(item.date || '일정 미표기') + (note ? ' (원문 표기)' : '');
  const dateTime = /^\d{4}-\d{2}-\d{2}$/.test(item.dateStart || '') ? ` datetime="${escapeHTML(item.dateStart)}"` : '';
  const extras = renderActivityDetailExtras(item);
  const visual = imageMarkup(item, {detailed:true, standalone:!fullscreen, alt:`${item.title} 활동 사진`});
  return `<figure class="activity-detail-image">${visual}</figure><div class="activity-detail-content"><div class="activity-tags">${category}${cohorts}</div><${heading} id="activity-detail-title">${escapeHTML(item.title)}</${heading}><time class="activity-date"${dateTime}>${date}</time>${item.description ? `<p class="activity-description">${escapeHTML(item.description)}</p>` : ''}<div class="activity-detail-extra">${extras}</div>${note ? '<p class="activity-source-note">이 활동의 일정은 원문 표기입니다.</p>' : ''}</div>`;
}

export function watchActivityDetailImage(root) {
  const image = root.querySelector('.activity-detail-image img');
  if (!image) return;
  const showFallback = () => {
    const wrapper = image.parentElement;
    wrapper.classList.add('is-unavailable');
    image.hidden = true;
    if (wrapper.querySelector('.activity-image-fallback')) return;
    const fallback = document.createElement('span');
    fallback.className = 'activity-image-fallback';
    fallback.textContent = '이미지를 불러오지 못했습니다.';
    fallback.setAttribute('role', 'img');
    fallback.setAttribute('aria-label', `${image.alt}을 불러오지 못했습니다.`);
    wrapper.appendChild(fallback);
  };
  const handleError = () => {
    if (image.getAttribute('src') && image.srcset && image.currentSrc !== image.src) {
      image.addEventListener('error', showFallback, {once: true});
      image.removeAttribute('srcset');
    } else showFallback();
  };
  if (image.complete && !image.naturalWidth) handleError();
  else image.addEventListener('error', handleError, {once: true});
}
