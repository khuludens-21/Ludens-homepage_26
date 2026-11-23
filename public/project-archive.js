window.LudensMountProjectArchive = ({projects, genreLabels, announce, isDetailRoute, localURL}) => {
  const $ = (selector, scope = document) => scope.querySelector(selector);
  const $$ = (selector, scope = document) => Array.from(scope.querySelectorAll(selector));
  const normalized = value => String(value || '').toLocaleLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  const categoryOf = project => (project.categories || [String(project.category || '').toLowerCase()]).filter(Boolean);
  const genreOf = project => window.LudensMarkup.genreOf({categories:categoryOf(project)}, genreLabels);

  // Project archive: every project stays available through search and filters.
  const archiveGrid = $('#archive-grid');
  if (!archiveGrid) return;
  const projectSearchText = new Map(projects.map(project => [
    project.id,
    normalized([
      project.title, project.description, project.source_description, project.category, genreOf(project),
      ...(project.tags || []), ...categoryOf(project)
    ].join(' ')),
  ]));
  const searchInput = $('#project-search');
  const filterButtons = $$('#project-filters [data-filter]');
  const validFilters = new Set(filterButtons.map(button => button.dataset.filter));
  let {genre: projectFilter, query: projectQuery} = readArchiveQuery();
  // Keep input entered while the archive script was loading.
  if (searchInput) {
    projectQuery = searchInput.value.trim() || projectQuery;
    searchInput.value = projectQuery;
  }
  const PROJECT_BATCH_SIZE = 12;
  let archiveLimit = PROJECT_BATCH_SIZE;
  let filteredProjects = projects.slice();
  function readArchiveQuery() {
    const params = new URLSearchParams(location.search);
    const genre = params.get('genre');
    return {
      genre: validFilters.has(genre) ? genre : 'all',
      query: (params.get('q') || '').slice(0, 200).trim(),
    };
  }
  function saveArchiveQuery() {
    if (isDetailRoute()) return;
    const url = new URL(location.href);
    if (projectFilter === 'all') url.searchParams.delete('genre');
    else url.searchParams.set('genre', projectFilter);
    if (!projectQuery) url.searchParams.delete('q');
    else url.searchParams.set('q', projectQuery);
    const nextURL = url.pathname + url.search + url.hash;
    if (nextURL !== localURL()) history.replaceState(history.state, '', nextURL);
  }
  function matchesFilter(project, filter) {
    return filter === 'all' || categoryOf(project).includes(filter);
  }
  const archiveCard = project => window.LudensMarkup.renderArchiveCard(project, {genreLabels});
  function updateFilterButtons() {
    filterButtons.forEach(button => {
      const active = button.dataset.filter === projectFilter;
      button.setAttribute('aria-pressed', String(active));
      button.classList.toggle('is-active', active);
    });
  }
  const projectSentinel = $('#project-load-sentinel');
  const projectCount = $('#project-count');
  const emptyState = $('#empty-state');
  let checkProjectLoad = () => {};
  function renderArchive(shouldAnnounce = true, append = false) {
    if (!append) checkProjectLoad.reset?.();
    const query = normalized(projectQuery);
    filteredProjects = projects.filter(project => matchesFilter(project, projectFilter) &&
      (!query || projectSearchText.get(project.id).includes(query)));
    if (append) {
      const shown = $$('.archive-card', archiveGrid).length;
      archiveGrid.insertAdjacentHTML('beforeend', filteredProjects.slice(shown, archiveLimit).map(archiveCard).join(''));
    } else if (shouldAnnounce || !archiveGrid.children.length) {
      archiveGrid.innerHTML = filteredProjects.slice(0, archiveLimit).map(archiveCard).join('');
    }
    archiveGrid.hidden = filteredProjects.length === 0;
    if (projectCount) projectCount.textContent = String(filteredProjects.length);
    if (emptyState) emptyState.hidden = filteredProjects.length !== 0;
    checkProjectLoad.update?.(Math.min(archiveLimit, filteredProjects.length), filteredProjects.length);
    updateFilterButtons();
    if (shouldAnnounce) announce(`${filteredProjects.length}개 프로젝트 중 ${Math.min(archiveLimit, filteredProjects.length)}개를 표시합니다.`);
    requestAnimationFrame(checkProjectLoad);
  }
  function applyArchiveFilters() {
    archiveLimit = PROJECT_BATCH_SIZE;
    saveArchiveQuery();
    renderArchive();
  }
  filterButtons.forEach(button => button.addEventListener('click', () => {
    projectFilter = button.dataset.filter || 'all';
    applyArchiveFilters();
  }));
  function applyProjectSearch() {
    const query = searchInput.value.trim();
    if (query === projectQuery) return;
    projectQuery = query;
    applyArchiveFilters();
  }
  searchInput?.addEventListener('input', event => {
    if (!event.isComposing) applyProjectSearch();
  });
  searchInput?.addEventListener('compositionend', applyProjectSearch);
  $('#clear-filters')?.addEventListener('click', () => {
    projectFilter = 'all';
    projectQuery = '';
    if (searchInput) searchInput.value = '';
    applyArchiveFilters();
    searchInput?.focus({preventScroll: true});
  });
  checkProjectLoad = window.LudensAutoLoad(projectSentinel, () => archiveLimit < filteredProjects.length, () => {
    archiveLimit += PROJECT_BATCH_SIZE;
    renderArchive(true, true);
  }, {grid: archiveGrid, cardSelector: '.archive-card', label: '프로젝트'});
  renderArchive(Boolean(projectQuery || projectFilter !== 'all'));
  saveArchiveQuery();
  const fallback = $('#archive .archive-fallback');
  if (fallback && !fallback.open) fallback.hidden = true;

  return { searchInput, syncLocation };

  function syncLocation() {
    const {genre, query} = readArchiveQuery();
    if (genre === projectFilter && query === projectQuery) return;
    projectFilter = genre;
    projectQuery = query;
    if (searchInput) searchInput.value = query;
    archiveLimit = PROJECT_BATCH_SIZE;
    renderArchive();
  }
};
