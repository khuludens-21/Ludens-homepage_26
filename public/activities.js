/*
 * LUDENS activity archive. The page module initializes data and shared helpers first.
 * Cards use the escaped shared renderer; query text never becomes HTML.
 * The controller exits quietly on pages without #activity-grid.
 */
(() => {
  'use strict';

  function start() {
    const grid = document.getElementById('activity-grid');
    if (!grid || grid.dataset.activityReady === 'true') return;
    const supplied = window.LUDENS_SITE_DATA?.activities;
    if (!Array.isArray(supplied)) return;
    grid.dataset.activityReady = 'true';

    const PAGE_SIZE = 12;
    const navigation = window.LudensActivityNavigation;
    const $ = selector => document.querySelector(selector);
    const normalize = value => String(value ?? '').normalize('NFKC').toLocaleLowerCase('ko-KR').replace(/[^\p{L}\p{N}]/gu, '');
    const localURL = () => location.pathname + location.search + location.hash;
    const formatNumber = value => String(value).padStart(2, '0');
    const generationValues = item => {
      const explicit = item.genNumbers || item.generationNumbers;
      if (Array.isArray(explicit)) return [...new Set(explicit.map(Number).filter(Number.isFinite))];
      return [...new Set((item.cohorts || []).map(value => Number(String(value).match(/\d+/)?.[0])).filter(Number.isFinite))];
    };
    const activities = supplied.filter(item => item && item.id && item.title).map(item => ({
      ...item,
      id: String(item.id),
      generations: generationValues(item),
      searchText: normalize([
        item.title, item.category, ...(item.categories || []), ...(item.cohorts || []),
        item.date, item.description
      ].join(' '))
    }));
    const byID = new Map(activities.map(item => [item.id, item]));
    const activityExtras = new Map();
    const validGenerations = new Set(activities.flatMap(item => item.generations.map(String)));
    const validCategories = new Set(activities.map(item => String(item.categoryId || '')).filter(Boolean));

    const generationControls = $('#activity-generations');
    const categoryControls = $('#activity-categories');
    const search = $('#activity-search');
    const count = $('#activity-count');
    const empty = $('#activity-empty');
    const reset = $('#activity-reset');
    const sentinel = $('#activity-load-sentinel');
    let checkActivityLoad = () => {};
    const status = $('#live-status');
    const dialog = $('#activity-dialog');
    const detail = $('#activity-detail');
    const closeButton = $('#activity-close');
    const previousButton = $('#activity-prev');
    const nextButton = $('#activity-next');
    let announceTimer = 0;
    let filtered = [];
    let initialRender = true;
    let state = { q: '', generation: 'all', category: 'all', page: 1 };
    let activeID = null;
    let focusBeforeDialog = null;
    let returnURL = location.pathname + location.search;
    let lastLocation = '';
    let bodyLocked = false;
    let savedBodyOverflow = '';
    let hadModalClass = false;
    let savedScroll = { x: 0, y: 0 };
    const historyOwner = `ludens-activity-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

    function announce(message) {
      if (!status) return;
      window.clearTimeout(announceTimer);
      status.textContent = '';
      announceTimer = window.setTimeout(() => { status.textContent = message; }, 35);
    }

    function readQuery() {
      const params = new URLSearchParams(location.search);
      const generation = params.get('generation') || 'all';
      const category = params.get('category') || 'all';
      return {
        q: (params.get('q') || '').slice(0, 200),
        generation: validGenerations.has(generation) ? generation : 'all',
        category: validCategories.has(category) ? category : 'all',
        page: 1
      };
    }

    function writeQuery() {
      const url = new URL(location.href);
      // Loaded batches are interaction state, not a page number to preload on arrival.
      url.searchParams.delete('page');
      const values = { q: state.q, generation: state.generation, category: state.category };
      for (const [key, value] of Object.entries(values)) {
        const isDefault = !value || (key !== 'q' && value === 'all');
        if (isDefault) url.searchParams.delete(key);
        else url.searchParams.set(key, value);
      }
      const nextURL = url.pathname + url.search + url.hash;
      if (nextURL !== localURL()) history.replaceState(history.state, '', nextURL);
      lastLocation = location.href;
    }

    function syncControls() {
      for (const button of generationControls?.querySelectorAll('button[data-generation]') || []) {
        const selected = button.dataset.generation === state.generation;
        button.setAttribute('aria-pressed', String(selected));
        button.classList.toggle('is-active', selected);
      }
      for (const button of categoryControls?.querySelectorAll('button[data-category]') || []) {
        const selected = button.dataset.category === state.category;
        button.setAttribute('aria-pressed', String(selected));
        button.classList.toggle('is-active', selected);
      }
      if (search && search.value !== state.q) search.value = state.q;
    }

    function card(item) {
      const template = document.createElement('template');
      template.innerHTML = window.LudensMarkup.renderActivityCard(item);
      return template.content.firstElementChild;
    }

    function render({ announceResults = false, persistQuery = true, append = false } = {}) {
      if (!append) checkActivityLoad.reset?.();
      const query = normalize(state.q);
      filtered = activities.filter(item =>
        (state.generation === 'all' || item.generations.includes(Number(state.generation))) &&
        (state.category === 'all' || String(item.categoryId) === state.category) &&
        (!query || item.searchText.includes(query))
      );
      const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
      state.page = Math.max(1, Math.min(state.page, totalPages));
      const shown = grid.querySelectorAll('.activity-card').length;
      const visible = filtered.slice(append ? shown : 0, state.page * PAGE_SIZE);
      if (append) grid.append(...visible.map(card));
      else if (!initialRender || state.q || state.generation !== 'all' || state.category !== 'all' || !grid.children.length) grid.replaceChildren(...visible.map(card));
      initialRender = false;
      grid.dataset.resultCount = String(filtered.length);
      grid.dataset.page = String(state.page);
      if (count) count.textContent = formatNumber(filtered.length);
      if (empty) empty.hidden = filtered.length > 0;
      checkActivityLoad.update?.(grid.querySelectorAll('.activity-card').length, filtered.length);
      syncControls();
      if (persistQuery) writeQuery();
      if (announceResults) announce(`${filtered.length}개 활동 중 ${grid.querySelectorAll('.activity-card').length}개를 표시합니다.`);
      requestAnimationFrame(checkActivityLoad);
    }

    function resetFilters() {
      state = { q: '', generation: 'all', category: 'all', page: 1 };
      render({ announceResults: true });
      search?.focus({ preventScroll: true });
    }

    function lockBody() {
      if (bodyLocked) return;
      bodyLocked = true;
      savedBodyOverflow = document.body.style.overflow;
      hadModalClass = document.body.classList.contains('modal-open');
      savedScroll = { x: window.scrollX, y: window.scrollY };
      document.body.style.overflow = 'hidden';
      document.body.classList.add('modal-open');
    }

    function unlockBody() {
      if (!bodyLocked) return;
      bodyLocked = false;
      // Keep another native modal's scroll lock if it is still open.
      if (document.querySelector('dialog[open]')) return;
      document.body.style.overflow = savedBodyOverflow;
      if (!hadModalClass) document.body.classList.remove('modal-open');
      if (window.scrollX !== savedScroll.x || window.scrollY !== savedScroll.y) {
        window.scrollTo({ left: savedScroll.x, top: savedScroll.y, behavior: 'instant' });
      }
    }

    function activityFromLocation() {
      return byID.get(navigation.activityIDFromURL(location.href)) || null;
    }

    function buildDetail(item) {
      detail.innerHTML = window.LudensMarkup.renderActivityDetail(item, {standalone: false});
      window.LudensMarkup.watchActivityDetailImage(detail);
    }

    async function requestExtras(id) {
      const response = await fetch(`${window.LudensMarkup.activityURL(id)}/data`, {
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) throw new Error('Activity detail request failed');
      return window.LudensMarkup.renderActivityDetailExtras(await response.json());
    }

    function loadExtras(item) {
      if (!item.hasDetailExtras) return false;
      const target = detail.querySelector('.activity-detail-extra');
      const cached = activityExtras.get(item.id);
      if (typeof cached === 'string') {
        target.innerHTML = cached;
        return false;
      }
      const feedback = document.createElement('p');
      feedback.className = 'detail-fetch-status';
      feedback.setAttribute('role', 'status');
      feedback.textContent = '상세 정보를 불러오는 중…';
      target.append(feedback);
      const request = cached ?? requestExtras(item.id);
      if (!cached) {
        activityExtras.set(item.id, request);
        request.then(
          markup => activityExtras.set(item.id, markup),
          () => activityExtras.delete(item.id),
        );
      }
      const stillOpen = () => dialog.open && activeID === item.id && feedback.isConnected;
      request.then(markup => {
        if (!stillOpen()) return;
        target.innerHTML = markup;
        window.LudensRestoreDetailDialog?.(dialog);
      }, () => {
        if (!stillOpen()) return;
        const link = document.createElement('a');
        link.className = 'text-link';
        link.href = window.LudensMarkup.activityURL(item.id);
        link.textContent = '전체 상세 페이지 열기';
        feedback.replaceChildren('상세 정보를 불러오지 못했습니다. ', link);
        window.LudensRestoreDetailDialog?.(dialog);
      });
      return true;
    }

    function detailSequence() {
      return filtered.some(item => item.id === activeID) ? filtered : activities;
    }

    function updateDetailControls() {
      const sequence = detailSequence();
      const index = sequence.findIndex(item => item.id === activeID);
      const previous = sequence[index - 1];
      const next = sequence[index + 1];
      if (previousButton) {
        previousButton.disabled = !previous;
        previousButton.setAttribute('aria-label', previous ? `이전 활동: ${previous.title}` : '이전 활동 없음');
      }
      if (nextButton) {
        nextButton.disabled = !next;
        nextButton.setAttribute('aria-label', next ? `다음 활동: ${next.title}` : '다음 활동 없음');
      }
    }

    function openActivity(id, { historyMode = 'push' } = {}) {
      const item = byID.get(String(id));
      if (!item || !dialog || !detail || typeof dialog.showModal !== 'function') return;
      const wasOpen = dialog.open;
      if (!wasOpen) {
        focusBeforeDialog = document.activeElement;
        returnURL = activityFromLocation()
          ? (history.state?.ludensActivityReturnURL || location.pathname + location.search)
          : localURL();
      }
      activeID = item.id;
      buildDetail(item);
      dialog.setAttribute('aria-labelledby', 'activity-detail-title');
      updateDetailControls();
      if (historyMode !== 'none') {
        const url = navigation.activityDetailURL(location.href,item.id);
        const nextState = {
          ...(history.state || {}),
          ludensActivity: item.id,
          ludensActivityReturnURL: returnURL,
          ludensActivitySequence: detailSequence().map(({id, title}) => ({id, title})),
        };
        if (!wasOpen && historyMode === 'push') {
          nextState.ludensActivityHistoryOwner = historyOwner;
          history.pushState(nextState, '', url);
        } else history.replaceState(nextState, '', url);
        lastLocation = location.href;
      }
      if (!wasOpen) {
        lockBody();
        try { dialog.showModal(); }
        catch {
          activeID = null;
          unlockBody();
          return;
        }
      }
      dialog.scrollTop = 0;
      detail.scrollTop = 0;
      if (!loadExtras(item)) window.LudensRestoreDetailDialog?.(dialog);
      if (!wasOpen) closeButton?.focus({ preventScroll: true });
      announce(`${item.title} 활동 상세를 열었습니다.`);
    }

    function restoreDialogFocus(closedID) {
      if (focusBeforeDialog instanceof HTMLElement && focusBeforeDialog.isConnected && !['BODY', 'HTML'].includes(focusBeforeDialog.tagName)) {
        focusBeforeDialog.focus({ preventScroll: true });
        return;
      }
      const replacement = [...grid.querySelectorAll('[data-activity]')].find(button => button.dataset.activity === closedID);
      (replacement || search || reset)?.focus({ preventScroll: true });
    }

    function closeActivity({ updateHistory = true, restoreFocus = true } = {}) {
      if (!dialog || (!dialog.open && !activeID && !bodyLocked)) return;
      const closedID = activeID;
      activeID = null;
      detail?.querySelectorAll('iframe.detail-youtube-frame').forEach(frame => frame.remove());
      if (dialog.open) dialog.close();
      unlockBody();
      if (restoreFocus) restoreDialogFocus(closedID);
      if (updateHistory && activityFromLocation()) {
        if (history.state?.ludensActivityHistoryOwner === historyOwner && history.length > 1) history.back();
        else {
          const cleanState = { ...(history.state || {}) };
          delete cleanState.ludensActivity;
          delete cleanState.ludensActivityReturnURL;
          delete cleanState.ludensActivityHistoryOwner;
          delete cleanState.ludensActivitySequence;
          history.replaceState(cleanState, '', returnURL);
          lastLocation = location.href;
        }
      }
    }

    function navigateDetail(direction) {
      const sequence = detailSequence();
      const index = sequence.findIndex(item => item.id === activeID);
      const target = sequence[index + direction];
      if (index >= 0 && target) openActivity(target.id, { historyMode: 'replace' });
    }

    function syncLocation() {
      if (location.href === lastLocation) return;
      const nextState = readQuery();
      const changed = ['q', 'generation', 'category'].some(key => nextState[key] !== state[key]);
      // A detail-only Back/Forward transition must not replace the card that has
      // just received focus when the modal closes.
      if (changed) {
        state = nextState;
        render({ persistQuery: true });
      }
      const item = activityFromLocation();
      if (item) {
        const legacyHash = location.hash.startsWith('#activity=') && !location.pathname.startsWith('/__mobile-');
        if (legacyHash || activeID !== item.id || !dialog?.open) {
          openActivity(item.id, { historyMode: legacyHash ? 'replace' : 'none' });
        }
        else if (changed) updateDetailControls();
      } else closeActivity({ updateHistory: false });
      lastLocation = location.href;
    }

    generationControls?.addEventListener('click', event => {
      const button = event.target.closest('button[data-generation]');
      if (!button || !generationControls.contains(button)) return;
      const generation = button.dataset.generation;
      if (generation !== 'all' && !validGenerations.has(generation)) return;
      state.generation = generation;
      state.page = 1;
      render({ announceResults: true });
    });
    categoryControls?.addEventListener('click', event => {
      const button = event.target.closest('button[data-category]');
      if (!button || !categoryControls.contains(button)) return;
      const category = button.dataset.category;
      if (category !== 'all' && !validCategories.has(category)) return;
      state.category = category;
      state.page = 1;
      render({ announceResults: true });
    });
    const applySearch = () => {
      const query = (search?.value || '').slice(0, 200);
      if (query === state.q) return;
      state.q = query;
      state.page = 1;
      render({ announceResults: true });
    };
    search?.addEventListener('input', event => { if (!event.isComposing) applySearch(); });
    search?.addEventListener('compositionend', applySearch);
    reset?.addEventListener('click', resetFilters);
    checkActivityLoad = window.LudensAutoLoad(sentinel, () => grid.querySelectorAll('.activity-card').length < filtered.length, () => {
      state.page += 1;
      render({ announceResults: true, append: true });
    }, {grid, cardSelector: '.activity-card', label: '활동'});
    document.addEventListener('click', event => {
      const trigger = event.target.closest('[data-activity]');
      if (!trigger || !byID.has(trigger.dataset.activity) || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      openActivity(trigger.dataset.activity);
    });
    closeButton?.addEventListener('click', () => closeActivity());
    previousButton?.addEventListener('click', () => navigateDetail(-1));
    nextButton?.addEventListener('click', () => navigateDetail(1));
    dialog?.addEventListener('cancel', event => { event.preventDefault(); closeActivity(); });
    dialog?.addEventListener('close', () => { if (activeID || bodyLocked) closeActivity(); });
    dialog?.addEventListener('click', event => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) closeActivity();
    });
    dialog?.addEventListener('keydown', event => {
      // Keep page-level shortcuts from leaking into the native modal.
      event.stopPropagation();
      if (event.ctrlKey || event.metaKey || event.altKey || event.target.closest('input, textarea, select, [contenteditable="true"]')) return;
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        navigateDetail(event.key === 'ArrowLeft' ? -1 : 1);
      }
    });
    window.addEventListener('popstate', syncLocation);
    window.addEventListener('hashchange', syncLocation);

    state = readQuery();
    if (search?.value) state.q = search.value.slice(0, 200);
    render();
    const fallback = $('#activity-archive .archive-fallback');
    if (fallback && !fallback.open) fallback.hidden = true;
    const initialActivity = activityFromLocation();
    if (initialActivity) openActivity(initialActivity.id, { historyMode: location.hash.startsWith('#activity=') ? 'replace' : 'none' });
    lastLocation = location.href;
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();
