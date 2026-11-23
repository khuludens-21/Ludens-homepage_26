import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import * as markup from '../public/site-markup.mjs';
import * as navigation from '../public/activity-navigation.mjs';

test('reload scrolls to the top and keeps record fragments', () => {
  const code = readFileSync(new URL('../public/scroll-reset.js', import.meta.url), 'utf8');
  for (const [initial, expected] of [
    ['/#activities', '/'],
    ['/activity?generation=11#activity=activity-58', '/activity?generation=11#activity=activity-58'],
    ['/project#project=wizard', '/project#project=wizard'],
  ]) {
    const location = new URL(initial, 'https://khuludens.com');
    const handlers = new Map();
    const positions = [];
    const history = {
      state: {},
      scrollRestoration: 'auto',
      replaceState(_state, _title, value) { location.href = new URL(value, location).href; },
    };
    const addEventListener = (event, callback) => handlers.set(event, callback);
    vm.runInNewContext(code, {
      location, history,
      performance: { getEntriesByType: () => [{type: 'reload'}] },
      window: { scrollTo: position => positions.push(position.top), addEventListener },
      document: { addEventListener },
      requestAnimationFrame: callback => callback(),
    });
    handlers.get('DOMContentLoaded')();
    handlers.get('pageshow')();
    assert.equal(location.pathname + location.search + location.hash, expected);
    assert.ok(positions.length && positions.every(top => top === 0));
    assert.equal(history.scrollRestoration, 'auto');
  }
});

test('canonical detail reloads use browser restoration when there is no modal position', () => {
  const code = readFileSync(new URL('../public/scroll-reset.js', import.meta.url), 'utf8');
  const history = { scrollRestoration: 'auto' };
  vm.runInNewContext(code, {
    location: new URL('https://khuludens.com/project/wizard'),
    history,
    performance: { getEntriesByType: () => [{type: 'reload'}] },
    window: {
      addEventListener() {},
      scrollTo() { assert.fail('Detail reload must leave browser restoration in control'); },
    },
  });
  assert.equal(history.scrollRestoration, 'auto');
});

test('reloading a modal restores scroll inside the fullscreen detail panel', () => {
  const code = readFileSync(new URL('../public/scroll-reset.js', import.meta.url), 'utf8');
  const session = new Map();
  const sessionStorage = {
    getItem: key => session.get(key),
    setItem: (key, value) => session.set(key, value),
    removeItem: key => session.delete(key),
  };
  const handlers = new Map();
  const addEventListener = (event, listener) => handlers.set(event, listener);
  const location = new URL('https://khuludens.com/project/wizard');
  const dialog = {scrollTop: 700};
  const history = { scrollRestoration: 'auto', state: {ludensReturnURL: '/project'} };
  vm.runInNewContext(code, {
    location, sessionStorage, history,
    performance: { getEntriesByType: () => [{type: 'navigate'}] },
    window: { addEventListener },
    document: { querySelector: () => dialog },
  });
  handlers.get('pagehide')();

  const panel = {scrollTop: 0};
  const window = {addEventListener};
  vm.runInNewContext(code, {
    location, sessionStorage, history, window,
    document: { addEventListener, querySelector: selector => selector === '.fullscreen-detail' ? panel : null },
    performance: { getEntriesByType: () => [{type: 'reload'}] },
    requestAnimationFrame: callback => callback(),
  });
  handlers.get('pageshow')();
  assert.equal(panel.scrollTop, 700);
  assert.equal(window.LudensDetailHistory.ludensReturnURL, '/project');
  assert.equal(history.scrollRestoration, 'auto');
  assert.equal(session.size, 0);
});

// Run the real controllers: URL normalization must work at startup, on hash
// changes and while a dialog is already open, without inserting history entries.
function controller(kind, initialURL, {initialSearch, fetchDetails} = {}) {
  let url = new URL(initialURL, 'https://khuludens.com');
  const listeners = new Map();
  const nodes = new Map();
  const timers = new Set();
  const filters = new Map();
  let detailParts;
  class Element {
    constructor() {
      this.dataset = {}; this.style = {}; this.children = []; this.handlers = new Map();
      this.classList = {add(){}, remove(){}, toggle(){}, contains(){return false;}};
    }
    addEventListener(type, fn) { this.handlers.set(type, fn); }
    setAttribute() {}
    querySelectorAll() { return []; }
    querySelector() { return null; }
    contains(child) { return this === child || this.children.some(element => element.contains(child)); }
    appendChild(child) { this.children.push(child); }
    append(...children) { this.children.push(...children); }
    replaceChildren(...children) { this.children = children; }
    get childElementCount() { return this.children.length; }
    focus() { document.activeElement = this; }
    showModal() { this.open = true; }
    close() { this.open = false; }
  }
  for (const id of kind === 'project'
    ? ['project-dialog', 'project-detail', 'dialog-close', 'dialog-next']
    : ['activity-grid', 'activity-dialog', 'activity-detail', 'activity-close']) nodes.set(id, new Element());
  if (kind === 'project') {
    nodes.get('project-dialog').append(nodes.get('dialog-close'), nodes.get('dialog-next'));
  }
  if (kind === 'project' && initialSearch !== undefined) {
    nodes.set('project-search', Object.assign(new Element(), {value: initialSearch}));
    nodes.set('archive-grid', Object.assign(new Element(), {children: [new Element()]}));
    for (const filter of ['all', 'action', 'puzzle']) {
      const button = new Element();
      button.dataset.filter = filter;
      filters.set(filter, button);
    }
    nodes.set('clear-filters', new Element());
  }
  if (fetchDetails) {
    const detail = nodes.get(`${kind}-detail`);
    Object.defineProperty(detail, 'innerHTML', {
      set() {
        for (const child of detailParts?.sections.children ?? []) child.isConnected = false;
        const introduction = new Element();
        const sections = new Element();
        sections.append = child => {
          child.isConnected = true;
          sections.children.push(child);
        };
        detailParts = {introduction, sections};
        detail.querySelector = selector => ({
          '.detail-description': introduction,
          '.detail-sections': sections,
          '.activity-detail-extra': sections,
        })[selector] || null;
      },
    });
  }
  const location = Object.fromEntries(['href', 'pathname', 'search', 'hash'].map(key => [key, '']));
  for (const key of Object.keys(location)) Object.defineProperty(location, key, {get: () => url[key]});
  const history = {
    state: {retained: true}, length: 2, pushes: 0,
    replaceState(state, _title, value) { this.state = state; url = new URL(value, url); },
    pushState() { this.pushes++; },
  };
  const document = {
    readyState: 'complete', body: new Element(), documentElement: new Element(),
    getElementById: id => nodes.get(id) || null,
    querySelector: selector => nodes.get(selector.slice(1)) || null,
    querySelectorAll: selector => selector === '#project-filters [data-filter]' ? [...filters.values()] : [],
    addEventListener(){},
    createElement(tag) {
      const element = new Element();
      if (tag === 'template') {
        element.content = {};
        Object.defineProperty(element, 'innerHTML', {set(html) {
          const child = new Element(); child.dataset.activity = html.match(/data-activity="([^"]+)"/)[1];
          element.content.firstElementChild = child;
        }});
      }
      return element;
    },
  };
  const data = name => JSON.parse(readFileSync(new URL(`../website/content/${name}.json`, import.meta.url), 'utf8'));
  const window = {
    location, scrollX: 0, scrollY: 0,
    LUDENS_DATA: {projects: data('projects'), awards: data('awards'), hasSeparateProjectDetails: Boolean(fetchDetails)},
    LUDENS_SITE_DATA: {activities: data('activities').map(item => ({
      ...item, hasDetailExtras: kind === 'activity' && Boolean(fetchDetails),
    }))}, LudensMarkup: markup, LudensActivityNavigation: navigation,
    LudensShell: {lockBody(){}, unlockBody(){}, closeMenu(){}},
    LudensAutoLoad: () => Object.assign(() => {}, {reset(){}, update(){}}),
    matchMedia: () => ({matches: false, addEventListener(){}}),
    addEventListener: (type, fn) => listeners.set(type, fn),
    setTimeout(fn) { timers.add(fn); return fn; },
    clearTimeout(fn) { timers.delete(fn); },
  };
  const scripts = kind === 'project' ? ['project-archive', 'main'] : ['activities'];
  vm.runInNewContext(scripts.map(name => readFileSync(new URL(`../public/${name}.js`, import.meta.url), 'utf8')).join('\n'),
    {
      document, window, history, location, URL, URLSearchParams, AbortController, AbortSignal,
      fetch: fetchDetails, HTMLElement: Element, requestAnimationFrame: fn => fn(),
    });
  return {
    history, filters, get url(){return url;}, dialog: nodes.get(`${kind}-dialog`), archive: nodes.get('archive-grid'),
    search: nodes.get('project-search'), clear: nodes.get('clear-filters'),
    get detailParts(){ return detailParts; },
    get focusedID() { return [...nodes].find(([, element]) => element === document.activeElement)?.[0]; },
    nextProject() {
      const button = nodes.get('dialog-next');
      button.focus();
      button.handlers.get('click')();
    },
    expireRequests() { for (const timer of [...timers]) timer(); },
    navigate(value, event = 'hashchange') {url = new URL(value, url); listeners.get(event)();},
    close() {nodes.get(kind === 'project' ? 'dialog-close' : 'activity-close').handlers.get('click')();},
  };
}

test('project detail keeps keyboard focus on the next button between records', () => {
  const app = controller('project', '/project#project=wizard');
  assert.equal(app.focusedID, 'dialog-close');
  app.nextProject();
  assert.equal(app.url.pathname, '/project/sekhmet43');
  assert.equal(app.focusedID, 'dialog-next');
});

test('project search keeps input entered before the page script starts', () => {
  const app = controller('project', '/project', {initialSearch: 'ELEMENTAL SOUL'});
  assert.deepEqual(
    [...app.archive.innerHTML.matchAll(/data-project="([^"]+)"/g)].map(match => match[1]),
    ['elemental-soul'],
  );
});

test('project archive preserves search and genre when navigating through a detail', () => {
  const app = controller('project', '/project?ref=home', {initialSearch: ''});
  app.filters.get('action').handlers.get('click')();
  app.search.value = 'ELEMENTAL SOUL';
  app.search.handlers.get('input')({isComposing: false});
  const filteredURL = app.url.pathname + app.url.search;
  assert.equal(filteredURL, '/project?ref=home&genre=action&q=ELEMENTAL+SOUL');

  app.navigate(filteredURL + '#project=elemental-soul');
  assert.equal(app.history.state.ludensReturnURL, filteredURL);
  app.close();
  assert.equal(app.url.pathname + app.url.search, filteredURL);

  const reloaded = controller('project', filteredURL, {initialSearch: ''});
  assert.equal(reloaded.search.value, 'ELEMENTAL SOUL');
  assert.deepEqual(
    [...reloaded.archive.innerHTML.matchAll(/data-project="([^"]+)"/g)].map(match => match[1]),
    ['elemental-soul'],
  );
  reloaded.clear.handlers.get('click')();
  assert.equal(reloaded.url.search, '?ref=home');
  reloaded.navigate(filteredURL, 'popstate');
  assert.equal(reloaded.search.value, 'ELEMENTAL SOUL');
  assert.match(reloaded.archive.innerHTML, /data-project="elemental-soul"/);
});

test('project detail responses preserve the active panel and reuse completed requests', async () => {
  const requests = new Map();
  const app = controller('project', '/project', {
    fetchDetails: url => new Promise(resolve => requests.set(url, resolve)),
  });
  const settle = () => new Promise(resolve => setImmediate(resolve));
  assert.equal(requests.size, 0);
  app.navigate('/project#project=wizard');
  app.navigate('/project/wizard#project=sketcheez');
  const current = app.detailParts;
  requests.get('/project/wizard/data')({
    ok: true, json: async () => ({introduction: 'First result'}),
  });
  await settle();
  assert.equal(current.introduction.textContent, undefined);
  requests.get('/project/sketcheez/data')({
    ok: true,
    json: async () => ({introduction: 'Second result', features: ['New detail section']}),
  });
  await settle();
  assert.equal(app.detailParts, current);
  assert.equal(current.introduction.textContent, 'Second result');
  assert.match(current.sections.innerHTML, /New detail section/);
  requests.clear();
  app.navigate('/project/sketcheez#project=wizard');
  assert.equal(app.detailParts.introduction.textContent, 'First result');
  assert.equal(requests.size, 0);
});

test('a timed-out project detail shows a standalone link and allows another attempt', async () => {
  let requests = 0;
  const app = controller('project', '/project#project=wizard', {
    fetchDetails: (_url, {signal}) => new Promise((_resolve, reject) => {
      requests++;
      signal.addEventListener('abort', () => reject(signal.reason), {once: true});
    }),
  });
  app.expireRequests();
  await new Promise(resolve => setImmediate(resolve));
  const feedback = app.detailParts.sections.children[0];
  assert.match(feedback.children[0], /불러오지 못했습니다/);
  assert.equal(feedback.children[1].href, '/project/wizard');
  app.navigate('/project/wizard#project=wizard');
  assert.equal(requests, 2);
  app.close();
  app.expireRequests();
});

test('activity detail loads only the selected extras and ignores stale requests', async () => {
  const requests = new Map();
  const app = controller('activity', '/activity', {
    fetchDetails: url => new Promise(resolve => requests.set(url, resolve)),
  });
  const settle = () => new Promise(resolve => setImmediate(resolve));
  assert.equal(requests.size, 0);
  app.navigate('/activity#activity=activity-58');
  app.navigate('/activity/activity-58#activity=activity-57');
  const {sections} = app.detailParts;
  requests.get('/activity/activity-58/data')({
    ok: true,
    json: async () => ({descriptionBlocks: [{type: 'text', text: 'First activity'}]}),
  });
  await settle();
  assert.equal(sections.innerHTML, undefined);
  requests.get('/activity/activity-57/data')({
    ok: true,
    json: async () => ({externalLinks: [{url: 'https://youtu.be/BJxZDun471U'}]}),
  });
  await settle();
  assert.match(sections.innerHTML, /detail-youtube-play/);
  requests.clear();
  app.navigate('/activity/activity-57#activity=activity-58');
  assert.match(app.detailParts.sections.innerHTML, /First activity/);
  assert.equal(requests.size, 0);
});

for (const [kind, id] of [['project', 'sketcheez'], ['activity', 'activity-58']]) {
  test(`${kind}: a new legacy hash overrides the open detail path`, () => {
    const otherID = kind === 'project' ? 'wizard' : 'activity-57';
    const app = controller(kind, `/${kind}#${kind}=${id}`);
    for (const [nextID, event] of [[otherID, 'hashchange'], [id, 'popstate']]) {
      app.navigate(`${app.url.pathname}#${kind}=${nextID}`, event);
      assert.equal(app.url.pathname, `/${kind}/${nextID}`);
      assert.equal(app.url.hash, '');
      assert.equal(app.history.state[kind === 'project' ? 'ludensProject' : 'ludensActivity'], nextID);
      assert.equal(app.dialog.open, true); assert.equal(app.history.pushes, 0);
    }
    app.close(); assert.equal(app.url.pathname, `/${kind}`);
  });
  test(`${kind}: initial legacy links become refresh-safe detail URLs`, () => {
    const app = controller(kind, `/${kind}#${kind}=${id}`);
    assert.equal(app.url.pathname, `/${kind}/${id}`);
    assert.equal(app.url.hash, ''); assert.equal(app.dialog.open, true);
    assert.equal(app.history.pushes, 0); assert.equal(app.history.state.retained, true);
    app.close(); assert.equal(app.url.pathname, `/${kind}`);
  });
  test(`${kind}: same-document legacy links normalize, including an already open detail`, () => {
    const app = controller(kind, `/${kind}`);
    for (const event of ['hashchange', 'popstate']) {
      app.navigate(`/${kind}#${kind}=${id}`, event);
      assert.equal(app.url.pathname, `/${kind}/${id}`); assert.equal(app.url.hash, '');
      assert.equal(app.dialog.open, true); assert.equal(app.history.pushes, 0);
    }
    app.close(); assert.equal(app.url.pathname, `/${kind}`);
  });
  test(`${kind}: mobile annotation documents keep their own hash address`, () => {
    const path = kind === 'project' ? '/__mobile-project.html' : '/__mobile-activity.html';
    const app = controller(kind, path);
    app.navigate(`${path}#${kind}=${id}`);
    assert.equal(app.url.pathname, path); assert.equal(app.url.hash, `#${kind}=${id}`);
    assert.equal(app.dialog.open, true);
  });
  test(`${kind}: invalid legacy IDs do not open or rewrite a detail`, () => {
    const app = controller(kind, `/${kind}`);
    for (const id of ['missing-project', '%E0%A4%A']) {
      app.navigate(`/${kind}#${kind}=${id}`);
      assert.equal(app.url.pathname, `/${kind}`); assert.ok(!app.dialog.open);
      assert.equal(app.history.pushes, 0);
    }
  });
}

test('activity: a legacy hash preserves filters and closing restores the filtered archive', () => {
  const app = controller('activity', '/activity?generation=11');
  app.navigate('/activity?generation=11#activity=activity-58');
  assert.equal(app.url.pathname, '/activity/activity-58');
  assert.equal(app.url.search, '?generation=11');
  app.close();
  assert.equal(app.url.pathname, '/activity'); assert.equal(app.url.search, '?generation=11');
});
