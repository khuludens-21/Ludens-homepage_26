import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import * as navigation from '../public/activity-navigation.mjs';
import {renderActivityCard, renderActivityDetail, watchActivityDetailImage} from '../public/site-markup.mjs';

test('activity modal URLs preserve filters and resolve the real detail page',()=>{
  const url=navigation.activityDetailURL('https://khuludens.com/activity?generation=11','activity-58');
  assert.equal(url,'/activity/activity-58?generation=11');
  assert.equal(navigation.activityIDFromURL('https://khuludens.com'+url),'activity-58');
});
test('shared links use canonical details, including from mobile previews',()=>{
  for(const value of ['https://khuludens.com/activity?generation=11#activity=activity-58','https://khuludens.com/__mobile-activity.html#activity=activity-58'])
    assert.equal(navigation.activityShareURL(value,'activity-58'),'https://khuludens.com/activity/activity-58');
});
test('legacy links and annotation-friendly mobile previews remain supported',()=>{
  assert.equal(navigation.activityIDFromURL('https://khuludens.com/activity#activity=activity-58'),'activity-58');
  assert.equal(navigation.activityIDFromURL('https://khuludens.com/activity#activity=%E0%A4%A'),null);
  assert.equal(navigation.activityDetailURL('https://khuludens.com/__mobile-activity.html?generation=11','activity-58'),'/__mobile-activity.html?generation=11#activity=activity-58');
});

test('archive loads another batch when the viewport still contains the sentinel', () => {
  const cards = [];
  const timers = [];
  const frames = [];
  const classList = {add(){}, toggle(){}};
  const sentinel = {
    classList,
    setAttribute(){},
    removeAttribute(){},
    querySelector(){ return {}; },
    getBoundingClientRect(){ return {top: 500}; },
  };
  const grid = {setAttribute(){}, removeAttribute(){}, querySelectorAll(){ return cards; }};
  const window = {addEventListener(){}, setTimeout: callback => timers.push(callback)};
  const document = {addEventListener(){}, querySelector(){ return null; }};
  const code = readFileSync(new URL('../public/archive-load.js', import.meta.url), 'utf8');
  vm.runInNewContext(code, {window, document, innerHeight: 1600, requestAnimationFrame: callback => frames.push(callback)});
  const check = window.LudensAutoLoad(sentinel, () => cards.length < 2, () => cards.push({classList}), {
    grid, cardSelector: '.activity-card', label: '활동',
  });
  check.update(0, 2);
  check();
  timers.shift()();
  assert.equal(cards.length, 1);
  frames.shift()();
  timers.shift()();
  assert.equal(cards.length, 2);
  assert.equal(sentinel.hidden, true);
});

// Execute the actual controller against a minimal DOM/history adapter. This catches
// default-filter restoration, rather than merely checking generated HTML strings.
test('the activity controller replaces a filtered list when history returns to all',()=>{
  const activities=JSON.parse(readFileSync(new URL('../website/content/activities.json',import.meta.url),'utf8'));
  const listeners=new Map();
  let currentURL=new URL('https://khuludens.com/activity');
  const location={get href(){return currentURL.href;},get pathname(){return currentURL.pathname;},get search(){return currentURL.search;},get hash(){return currentURL.hash;}};
  const node=id=>({dataset:{activity:id},classList:{add(){},remove(){}}});
  const initialCards=activities.slice(0,12).map(a=>node(a.id));
  const grid={dataset:{},children:initialCards,querySelectorAll(){return this.children;},replaceChildren(...children){this.children=children;},append(...children){this.children.push(...children);}};
  const count={textContent:''};
  const document={
    readyState:'complete',
    getElementById:id=>id==='activity-grid'?grid:null,
    querySelector:selector=>selector==='#activity-count'?count:null,
    addEventListener(){},
    createElement(tag){
      assert.equal(tag,'template');
      return {content:{},set innerHTML(html){this.content.firstElementChild=node(html.match(/data-activity="([^"]+)"/)[1]);}};
    },
  };
  const window={
    LUDENS_SITE_DATA:{activities},LudensMarkup:{renderActivityCard,renderActivityDetail,watchActivityDetailImage},LudensActivityNavigation:navigation,
    LudensAutoLoad:()=>Object.assign(()=>{},{reset(){},update(){}}),
    addEventListener:(type,callback)=>listeners.set(type,callback),
  };
  const history={state:{},replaceState(_state,_title,url){currentURL=new URL(url,currentURL);}};
  vm.runInNewContext(readFileSync(new URL('../public/activities.js',import.meta.url),'utf8'),{document,window,location,history,URL,URLSearchParams,requestAnimationFrame:callback=>callback()});
  assert.equal(grid.children,initialCards,'initial server HTML is preserved');
  currentURL=new URL('https://khuludens.com/activity?generation=11');listeners.get('popstate')();
  assert.equal(grid.children.length,activities.filter(a=>a.generationNumbers.includes(11)).length);
  currentURL=new URL('https://khuludens.com/activity');listeners.get('popstate')();
  assert.equal(grid.children.length,12);
  assert.equal(count.textContent,String(activities.length));
  assert.deepEqual(grid.children.map(c=>c.dataset.activity),activities.slice(0,12).map(a=>a.id));
  currentURL=new URL('https://khuludens.com/activity?q=all');listeners.get('popstate')();
  assert.equal(currentURL.searchParams.get('q'), 'all', 'the search query is independent of the all-filter value');
});
