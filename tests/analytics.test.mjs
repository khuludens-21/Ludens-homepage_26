import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import ts from 'typescript';

// Run the actual TS/TSX modules with a small React adapter, including builds
// without a GA ID and calls made before the external script is ready.
function analytics(id, mode = 'production') {
  const calls = [];
  const window = {};
  const process = {env: {NODE_ENV: mode, NEXT_PUBLIC_GA_ID: id}};
  const react = {useRef: current => ({current}), useEffect: callback => callback()};
  const jsx = (type, props) => ({type, props});
  const dependencies = {
    react, 'next/navigation': {usePathname: () => '/project'},
    'next/script': {default: 'Script'}, 'react/jsx-runtime': {jsx, jsxs: jsx, Fragment: 'Fragment'},
  };
  function load(file) {
    const exports = {};
    const code = ts.transpileModule(readFileSync(new URL(`../src/components/ga/${file}`, import.meta.url), 'utf8'), {
      compilerOptions: {module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX},
    }).outputText;
    vm.runInNewContext(code, {exports, require: name => {
      assert.ok(name in dependencies, `unexpected dependency: ${name}`);
      return dependencies[name];
    }, window, process, URL});
    return exports;
  }
  const gtag = load('gtag.ts');
  dependencies['./gtag'] = gtag;
  const Component = load('googleAnalytics.tsx').default;
  return {gtag, render: Component, calls, ready() {window.gtag = (...args) => calls.push(args);}};
}

for (const id of [undefined, '', '   ']) {
  test(`analytics is omitted with ${JSON.stringify(id)} as its ID`, () => {
    const app = analytics(id);
    assert.equal(app.render(), null);
    app.gtag.pageView(new URL('https://khuludens.com/project'));
    app.gtag.event('select_content', {});
    app.ready();
    app.gtag.event('select_content', {});
    assert.equal(app.calls.length, 0);
  });
}

test('configured analytics renders scripts and safely waits for initialization', () => {
  const app = analytics(' G-TEST123 ');
  const scripts = app.render().props.children;
  assert.equal(scripts[0].props.src, 'https://www.googletagmanager.com/gtag/js?id=G-TEST123');
  assert.match(scripts[1].props.dangerouslySetInnerHTML.__html, /gtag\('config', "G-TEST123"/);
  app.gtag.pageView(new URL('https://khuludens.com/project'));
  app.gtag.event('select_content', {});
  app.ready();
  app.gtag.pageView(new URL('https://khuludens.com/activity'));
  app.gtag.event('select_content', {});
  assert.equal(app.calls.length, 2);
  assert.equal(app.calls[0][1], 'G-TEST123');
});

test('development mode disables analytics even with a configured ID', () => {
  const app = analytics('G-TEST123', 'development');
  app.ready();
  assert.equal(app.render(), null);
  app.gtag.event('select_content', {});
  assert.equal(app.calls.length, 0);
});
