(() => {
  'use strict';

  const $ = (selector, scope = document) => scope.querySelector(selector);
  const $$ = (selector, scope = document) => Array.from(scope.querySelectorAll(selector));
  const root = document.documentElement;
  const supplied = window.LUDENS_DATA || {};
  const projects = Array.isArray(supplied.projects) ? supplied.projects : [];
  const awards = Array.isArray(supplied.awards) ? supplied.awards : [];
  const projectMap = new Map(projects.map(project => [project.id, project]));
  const genreLabels = supplied.genreLabels;
  const status = $('#live-status');
  let announceTimer = 0;
  function announce(message) {
    if (!status) return;
    window.clearTimeout(announceTimer);
    status.textContent = '';
    announceTimer = window.setTimeout(() => { status.textContent = message; }, 35);
  }

  // Only ordinary scrolling and optional gameplay previews use motion.
  // Follow the device preference without a separate animation control.
  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let reducedMotion = motionQuery.matches;

  function pausePreviews() {
    $$('video[data-hover-video]').forEach(video => {
      video.pause();
      video.closest('.work-card, .archive-card')?.classList.remove('is-playing');
    });
  }

  function applyMotion() {
    root.classList.toggle('reduced-motion', reducedMotion);
    root.dataset.motion = reducedMotion ? 'reduced' : 'full';
    if (reducedMotion) {
      pausePreviews();
      $$('#project-dialog video').forEach(video => video.pause());
    }
  }
  motionQuery.addEventListener('change', event => {
    reducedMotion = event.matches;
    applyMotion();
  });

  const archive = window.LudensMountProjectArchive?.({projects, genreLabels, announce, isDetailRoute: projectFromHash, localURL});

  // Award labels retain their published event, year, prize, and project name.
  const awardsSection = $('#awards');
  const awardsToggle = $('#awards-toggle');
  const awardsToggleLabel = awardsToggle?.querySelector('span');
  let awardYear = 'all';
  function setAwardsExpanded(expanded) {
    awardsSection.dataset.expanded = String(expanded);
    awardsToggle.setAttribute('aria-expanded', String(expanded));
    awardsToggleLabel.textContent = expanded ? '접기' : '더보기';
  }
  if (awardsSection && awardsToggle) {
    setAwardsExpanded(false);
    awardsToggle.hidden = false;
    awardsToggle.addEventListener('click', () => {
      const expanded = awardsToggle.getAttribute('aria-expanded') === 'true';
      setAwardsExpanded(!expanded);
      if (expanded) awardsToggle.scrollIntoView({block: 'nearest'});
    });
  }
  function renderAwards(shouldAnnounce = true) {
    const list = $('#awards-list');
    if (!list) return;
    const matches = awards.filter(award => awardYear === 'all' || String(award.year) === awardYear);
    if (shouldAnnounce || !list.children.length) list.innerHTML = matches.map(window.LudensMarkup.renderAwardCard).join('');
    if ($('#award-total')) $('#award-total').textContent = String(matches.length);
    $$('#award-years [data-year]').forEach(button => {
      const active = button.dataset.year === awardYear;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    if (shouldAnnounce) announce(`${awardYear === 'all' ? '전체' : awardYear + '년'} 수상 기록 ${matches.length}개를 표시합니다.`);
  }
  $$('#award-years [data-year]').forEach(button => button.addEventListener('click', () => {
    awardYear = button.dataset.year || 'all';
    if (awardsToggle) setAwardsExpanded(false);
    renderAwards();
  }));
  renderAwards(false);

  // Native dialogs keep keyboard focus inside the active panel.
  const projectDialog = $('#project-dialog');
  const projectDetail = $('#project-detail');
  const mobileMenu = $('#mobile-menu');
  const {lockBody, unlockBody, closeMenu} = window.LudensShell;
  let projectFocus = null;
  let activeProjectID = null;
  let returnURL = location.pathname + location.search;
  const historyOwner = `ludens-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,7)}`;

  function localURL() { return location.pathname + location.search + location.hash; }
  function projectFromHash() {
    const pathID = location.pathname.match(/^\/project\/([^/]+)\/?$/)?.[1];
    // A newly selected legacy hash takes precedence over the currently open path.
    const id = location.hash.startsWith('#project=') ? location.hash.slice(9) : pathID;
    try { return projectMap.get(decodeURIComponent(id)) || null; } catch { return null; }
  }
  const projectDetailMarkup = project => window.LudensMarkup.renderProjectDetail(project, awards, {
    genreLabels,
    deferSections: supplied.hasSeparateProjectDetails,
  });
  const loadedDetails = new Map();
  const detailRequests = new Map();
  function requestProjectDetail(id) {
    if (!detailRequests.has(id)) {
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 8000);
      const request = fetch(`${window.LudensMarkup.projectURL(id)}/data`, {signal: controller.signal})
        .then(response => {
          if (!response.ok) throw new Error('Project detail request failed');
          return response.json();
        })
        .then(detail => {
          if (typeof detail?.introduction !== 'string') throw new Error('Missing project introduction');
          const rendered = {
            introduction: detail.introduction,
            sections: window.LudensMarkup.renderProjectSections(detail, projectMap.get(id)),
          };
          loadedDetails.set(id, rendered);
          return rendered;
        })
        .finally(() => {
          window.clearTimeout(timeout);
          detailRequests.delete(id);
        });
      detailRequests.set(id, request);
    }
    return detailRequests.get(id);
  }
  function showProjectContent(project) {
    projectDetail.innerHTML = projectDetailMarkup(project);
    if (!supplied.hasSeparateProjectDetails) return false;

    const introduction = $('.detail-description', projectDetail);
    const sections = $('.detail-sections', projectDetail);
    const apply = detail => {
      introduction.textContent = detail.introduction || project.description;
      sections.innerHTML = detail.sections;
    };
    const cached = loadedDetails.get(project.id);
    if (cached) {
      apply(cached);
      return false;
    }
    const feedback = document.createElement('p');
    feedback.className = 'detail-fetch-status';
    feedback.setAttribute('role', 'status');
    feedback.textContent = '상세 정보를 불러오는 중…';
    sections.append(feedback);
    const stillOpen = () => projectDialog.open && feedback.isConnected;
    requestProjectDetail(project.id).then(detail => {
      if (!stillOpen()) return;
      apply(detail);
      window.LudensRestoreDetailDialog?.(projectDialog);
    }).catch(() => {
      if (!stillOpen()) return;
      const link = document.createElement('a');
      link.className = 'text-link';
      link.href = window.LudensMarkup.projectURL(project.id);
      link.textContent = '전체 상세 페이지 열기';
      feedback.replaceChildren('상세 정보를 불러오지 못했습니다. ', link);
      window.LudensRestoreDetailDialog?.(projectDialog);
    });
    return true;
  }
  function openProject(id, {historyMode = 'push'} = {}) {
    const project = projectMap.get(id);
    if (!project || !projectDialog || !projectDetail) return;
    const wasOpen = projectDialog.open;
    if (!wasOpen) {
      projectFocus = document.activeElement;
      returnURL = projectFromHash() ? (history.state?.ludensReturnURL || location.pathname + location.search) : localURL();
      closeMenu(false);
    }
    activeProjectID = id;
    $$('video', projectDetail).forEach(video => video.pause());
    const waitingForDetail = showProjectContent(project);
    projectDialog.setAttribute('aria-labelledby', 'detail-title');
    if (historyMode !== 'none') {
      const projectURL = location.pathname.startsWith('/__mobile-') ? location.pathname + location.search + '#project=' + encodeURIComponent(id) : window.LudensMarkup.projectURL(id);
      const nextState = {...(history.state || {}), ludensProject: id, ludensReturnURL: returnURL};
      if (!wasOpen && historyMode === 'push') {
        nextState.ludensHistoryOwner = historyOwner;
        history.pushState(nextState, '', projectURL);
      } else history.replaceState(nextState, '', projectURL);
    }
    if (!wasOpen) {
      lockBody('project');
      projectDialog.showModal();
    }
    projectDialog.scrollTop = 0;
    projectDetail.scrollTop = 0;
    if (!wasOpen || !projectDialog.contains(document.activeElement)) {
      $('#dialog-close')?.focus({preventScroll: true});
    }
    if (!waitingForDetail) window.LudensRestoreDetailDialog?.(projectDialog);
    announce(`${project.title} 프로젝트를 열었습니다.`);
  }
  function closeProject({updateHistory = true, restoreFocus = true} = {}) {
    if (!projectDialog?.open) return;
    $$('video', projectDialog).forEach(video => video.pause());
    $$('iframe.detail-youtube-frame', projectDetail).forEach(frame => frame.remove());
    activeProjectID = null;
    projectDialog.close();
    unlockBody('project');
    if (restoreFocus && projectFocus instanceof HTMLElement && projectFocus.isConnected) projectFocus.focus({preventScroll: true});
    if (updateHistory && projectFromHash()) {
      if (history.state?.ludensHistoryOwner === historyOwner) history.back();
      else {
        const cleanState = {...(history.state || {})};
        delete cleanState.ludensProject;
        delete cleanState.ludensReturnURL;
        delete cleanState.ludensHistoryOwner;
        history.replaceState(cleanState, '', returnURL);
      }
    }
  }
  function navigateProject(direction) {
    const index = projects.findIndex(project => project.id === activeProjectID);
    if (index < 0 || !projects.length) return;
    openProject(projects[(index + direction + projects.length) % projects.length].id, {historyMode: 'replace'});
  }
  $('#dialog-close')?.addEventListener('click', () => closeProject());
  $('#dialog-prev')?.addEventListener('click', () => navigateProject(-1));
  $('#dialog-next')?.addEventListener('click', () => navigateProject(1));
  projectDialog?.addEventListener('cancel', event => { event.preventDefault(); closeProject(); });
  projectDialog?.addEventListener('click', event => {
    if (event.target !== projectDialog) return;
    const rect = projectDialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) closeProject();
  });
  projectDialog?.addEventListener('keydown', event => {
    if (event.target.closest('input, textarea, select, video, audio')) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      navigateProject(event.key === 'ArrowLeft' ? -1 : 1);
    }
  });
  function syncProjectRoute() {
    const project = projectFromHash();
    if (project) {
      // Upgrade old shared hashes without adding another history entry. Preview
      // documents keep hashes so browser annotations stay on the same document.
      const legacyHash = location.hash.startsWith('#project=') && !location.pathname.startsWith('/__mobile-');
      if (legacyHash || activeProjectID !== project.id || !projectDialog?.open) {
        openProject(project.id, {historyMode: legacyHash ? 'replace' : 'none'});
      }
      return;
    }
    closeProject({updateHistory: false});
    archive?.syncLocation();
  }
  window.addEventListener('popstate', syncProjectRoute);
  window.addEventListener('hashchange', syncProjectRoute);

  document.addEventListener('click', event => {
    const trigger = event.target.closest('[data-project]');
    if (!trigger || !projectMap.has(trigger.dataset.project) || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    openProject(trigger.dataset.project);
  });
  document.addEventListener('keydown', event => {
    if (projectDialog?.open || mobileMenu?.open || event.ctrlKey || event.altKey || event.metaKey) return;
    if (event.key === '/' && !event.target.closest('input, textarea, select, [contenteditable="true"]')) {
      const currentSearch = archive?.searchInput;
      if (currentSearch) {
        event.preventDefault();
        currentSearch.focus();
      }
    }
  });

  // Gameplay previews remain optional content, without pointer-follow effects.
  // Pages without preview videos do not install these handlers.
  if ($('video[data-hover-video]')) {
    const pointerQuery = window.matchMedia('(hover: hover) and (pointer: fine)');
    document.addEventListener('pointerover', event => {
      if (reducedMotion || !pointerQuery.matches || event.pointerType === 'touch') return;
      const card = event.target.closest('.work-card');
      if (!card || (event.relatedTarget instanceof Node && card.contains(event.relatedTarget))) return;
      const video = $('video[data-hover-video]', card);
      if (!video) return;
      if (!video.getAttribute('src')) video.src = video.dataset.src;
      video.muted = true;
      video.play().then(() => {
        if (!reducedMotion && !document.hidden && card.matches(':hover')) card.classList.add('is-playing');
        else video.pause();
      }).catch(() => card.classList.remove('is-playing'));
    });
    document.addEventListener('pointerout', event => {
      const card = event.target.closest('.work-card');
      if (!card || (event.relatedTarget instanceof Node && card.contains(event.relatedTarget))) return;
      const video = $('video[data-hover-video]', card);
      if (video) { video.pause(); card.classList.remove('is-playing'); }
    });
    pointerQuery.addEventListener('change', () => { if (!pointerQuery.matches) pausePreviews(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) pausePreviews(); });
  }

  applyMotion();
  // Existing archive markup must be readable immediately, even before scrolling.
  $$('.reveal').forEach(element => element.classList.add('is-visible'));
  root.classList.add('is-ready');
  syncProjectRoute();
})();
