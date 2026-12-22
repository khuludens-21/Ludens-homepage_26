import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {validateContent} from '../website/lib/validate-content.mjs';
import {readLogoDesignCredits,readSiteCredits} from '../website/lib/admin-model.mjs';
import {renderArchiveCard,renderActivityCard,renderProjectDetail,renderAwardCard,safeURL,escapeHTML} from '../public/site-markup.mjs';
import {youtubeVideoID} from '../public/detail-content.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const read=name=>JSON.parse(readFileSync(new URL(`../website/content/${name}.json`,import.meta.url),'utf8'));
const source={projects:read('projects'),activities:read('activities'),awards:read('awards'),projectDetails:read('project-details'),settings:read('site-settings'),sponsors:read('sponsors'),sections:read('sections'),imageVariants:read('image-variants')};
test('all current content passes deployment validation',()=>assert.doesNotThrow(()=>validateContent(source,{root})));
test('duplicate IDs, broken media and foreign keys are rejected',()=>{
  for(const mutate of [d=>d.projects.push(d.projects[0]),d=>d.projects[0].image='/assets/missing.webp',d=>d.awards[0].project_id='does-not-exist']){
    const data=structuredClone(source);mutate(data);assert.throws(()=>validateContent(data,{root}),/콘텐츠 검증 실패/);
  }
});
test('previous activity URLs cannot share an address with another record', () => {
  const data = structuredClone(source);
  const original = data.activities.find(({sourceId}) => sourceId === '6');
  const {sourceId, ...record} = original;
  data.activities.push({...record, id: sourceId});
  assert.throws(() => validateContent(data, {root}), /이전 주소 ID 충돌 \(6\)/);
  data.activities.pop();
  data.activities.push({...original, id: 'new-activity'});
  assert.throws(() => validateContent(data, {root}), /이전 주소 ID 충돌 \(6\)/);
});
test('renaming a project leaves its award association intact',()=>{
  const data=structuredClone(source),award=data.awards.find(a=>a.project_id);
  data.projects.find(p=>p.id===award.project_id).title='새 프로젝트 이름';
  assert.doesNotThrow(()=>validateContent(data,{root}));
  assert.match(renderAwardCard(award),new RegExp(`/project/${award.project_id}`));
});
test('unlinked awards can open the source without starting a project dialog',()=>{
  const award={project_id:null,year:2022,award:'우수상',event:'대회',source_url:'https://example.com/results?a=1&b=2'};
  const html=renderAwardCard(award);
  assert.match(html,/href="https:\/\/example.com\/results\?a=1&amp;b=2"/);
  assert.doesNotMatch(html,/data-project=/);
  assert.doesNotMatch(renderAwardCard({...award,source_url:'javascript:alert(1)'}),/href=/);
});
test('renderers escape editable text and reject executable links',()=>{
  const project={...source.projects[0],title:'<script>alert(1)</script>',links:{github:'javascript:alert(1)'},detail:{introduction:'<img src=x onerror=alert(1)>'}};
  const html=renderArchiveCard(project)+renderProjectDetail(project,[]);
  assert.ok(!html.includes('<script>'));assert.ok(!html.includes('javascript:'));assert.match(html,/&lt;script&gt;/);
  assert.equal(safeURL('/assets/photo.webp'), '/assets/photo.webp');
  for (const value of ['//example.com/photo.webp', '/\\example.com/photo.webp', '/\t/example.com/photo.webp'])
    assert.equal(safeURL(value), '');
});
test('cards have real detail URLs, dimensions and lazy loading',()=>{
  for(const html of [renderArchiveCard(source.projects[0]),renderActivityCard(source.activities[0])]){
    assert.match(html,/href="\/(project|activity)\//);assert.match(html,/width="\d+" height="\d+"/);assert.match(html,/loading="lazy"/);
  }
});
test('description photos and videos render in order and legacy YouTube links embed only once',()=>{
  const project=source.projects[0];
  const url=project.links.youtube;
  const blocks=[
    {type:'text',text:'첫 문단'},
    {type:'image',image:project.image,alt:'게임 화면',image_width:900,image_height:600},
    {type:'youtube',url},
  ];
  const html=renderProjectDetail({...project,detail:{introduction:'개요',descriptionBlocks:blocks}},[]);
  assert.match(html,/첫 문단.*detail-body-image.*alt="게임 화면".*width="900".*loading="lazy".*detail-youtube-play/s);
  assert.equal((html.match(/class="detail-youtube-player"/g)||[]).length,1);
  assert.doesNotMatch(html,/<iframe\b/);
  const shell=renderProjectDetail(project,[],{deferSections:true});
  assert.doesNotMatch(shell,/detail-youtube-play/);
  assert.equal(youtubeVideoID('https://youtube.com.evil.example/watch?v=BJxZDun471U'),null);
  assert.equal(youtubeVideoID('https://youtu.be/BJxZDun471U'),'BJxZDun471U');
  assert.equal(youtubeVideoID('https://www.youtube.com/shorts/BJxZDun471U'),'BJxZDun471U');
});
test('generated initial archives contain exactly 12 readable cards',()=>{
  const pages=JSON.parse(readFileSync(new URL('../src/generated/website-pages.json',import.meta.url),'utf8'));
  assert.equal((pages.project.html.match(/class="archive-card"/g)||[]).length,12);
  assert.equal((pages.activity.html.match(/class="activity-card"/g)||[]).length,12);
  assert.ok(!pages.project.html.includes('{{'));assert.ok(!pages.activity.html.includes('{{'));
});
test('archives expose every remaining record as a lightweight link before scripts load', () => {
  const pages = JSON.parse(readFileSync(new URL('../src/generated/website-pages.json', import.meta.url), 'utf8'));
  for (const [kind, records] of [['project', source.projects], ['activity', source.activities]]) {
    const fallback = pages[kind].html.match(/<details class="archive-fallback">(.*?)<\/details>/s)?.[1];
    assert.ok(fallback, kind);
    assert.match(fallback, /^<summary>/);
    assert.doesNotMatch(fallback, /<img\b/);
    const links = [...fallback.matchAll(/<a href="([^"]+)">/g)].map(([, url]) => url);
    assert.deepEqual(links, records.slice(12).map(({id}) => `/${kind}/${id}`));
  }
});
test('home activity photos use responsive sources and reserve space before loading', () => {
  const pages = JSON.parse(readFileSync(new URL('../src/generated/website-pages.json', import.meta.url), 'utf8'));
  const photos = [...pages.home.html.matchAll(/<article class="home-activity">(<img[^>]*>)/g)];
  assert.equal(photos.length, 4);
  for (const [, photo] of photos) {
    assert.match(photo, /srcset="\/assets\/responsive\/[^"]+ 400w,[^"]+ 800w,/);
    assert.match(photo, /sizes="[^"]+"/);
    assert.match(photo, /width="\d+" height="\d+" loading="lazy"/);
  }
});
test('public templates use the same editable site information', () => {
  const pages = JSON.parse(readFileSync(new URL('../src/generated/website-pages.json', import.meta.url), 'utf8'));
  const { president, inquiry, sponsors, application } = source.sponsors;
  const form = escapeHTML(application.url);
  const creditsMarkup = (credits) => credits.map(({ name, url }) => url
    ? `<a href="${escapeHTML(url)}" target="_blank" rel="noopener noreferrer">${escapeHTML(name)}</a>`
    : escapeHTML(name)).join(', ');
  const designers = creditsMarkup(readLogoDesignCredits(source.settings));
  const creators = creditsMarkup(readSiteCredits(source.settings));
  if (designers) assert.ok(pages.logos.html.includes(`<p class="logo-design-credit">Designed by ${designers}</p>`));
  else assert.doesNotMatch(pages.logos.html, /class="logo-design-credit"/);
  assert.doesNotMatch(pages.home.html, /class="logo-design-credit"/);
  for (const {html} of Object.values(pages)) {
    if (creators) assert.ok(html.includes(`<span>Created by ${creators}</span>`));
    else assert.ok(!html.includes('<span>Created by '));
    assert.ok(html.includes(`<span>회장 ${creditsMarkup([president])}</span>`));
    assert.ok(html.includes(`href="${form}" class="header-join"`));
    assert.ok(html.includes(`class="menu-apply primary-action" href="${form}"`));
  }
  for (const page of ['sponsor', 'join']) {
    assert.ok(pages[page].html.includes(`href="mailto:${inquiry.contact.email}"`));
  }
  for (const page of ['home', 'join']) {
    assert.ok(pages[page].html.includes(`class="primary-action" href="${form}"`));
  }
  for (const sponsor of sponsors) {
    for (const page of ['home', 'sponsor']) {
      assert.ok(pages[page].html.includes(`href="${sponsor.url}"`));
      assert.ok(pages[page].html.includes(`src="/${sponsor.web_image}" alt="${sponsor.name}"`));
    }
  }
});
test('every detail is rendered with one h1 and full introduction',()=>{
  const pages=JSON.parse(readFileSync(new URL('../src/generated/project-pages.json',import.meta.url),'utf8'));
  assert.equal(Object.keys(pages).length,source.projects.length);
  for(const p of source.projects){assert.equal((pages[p.id].html.match(/<h1[ >]/g)||[]).length,1);assert.ok(pages[p.id].html.includes('detail-description'));assert.equal(pages[p.id].image,p.image);}
});
test('direct activity and project details share the fullscreen layout and close control', () => {
  for (const kind of ['activity','project']) {
    const pages = JSON.parse(readFileSync(new URL(`../src/generated/${kind}-pages.json`, import.meta.url), 'utf8'));
    for (const {html} of Object.values(pages)) {
      assert.match(html, /class="project-dialog fullscreen-detail"/);
      assert.match(html, new RegExp(`class="dialog-close" href="/${kind}"`));
      const controls = html.match(/<nav class="dialog-bottom"[^>]*>(.*?)<\/nav>/)[1];
      assert.equal((controls.match(/class="text-link"/g) || []).length, 2);
      assert.ok(!html.includes('class="site-header"'));
    }
  }
});
test('home and project runtimes share summaries and load route-specific controls', () => {
  const details = JSON.parse(readFileSync(new URL('../src/generated/project-detail-data.json', import.meta.url), 'utf8'));
  const runtime = name => readFileSync(new URL(`../public/website-runtime-${name}.js`, import.meta.url), 'utf8');
  assert.match(runtime('home'), /project-data\.js';\nimport '\/experience\.js';\nimport '\/main\.js'/);
  assert.match(runtime('project'), /project-data\.js';\nimport '\/archive-load\.js';\nimport '\/project-archive\.js';\nimport '\/main\.js'/);
  assert.match(runtime('activity'), /activity-data\.js';\nimport '\/archive-load\.js';\nimport '\/activities\.js'/);

  const data = JSON.parse(runtime('project-data').match(/^window\.LUDENS_DATA = (.+);$/m)[1]);
  assert.equal(data.hasSeparateProjectDetails, true);
  assert.deepEqual(new Set(data.projects.map(({id}) => id)), new Set(Object.keys(details)));
  for (const project of data.projects) {
    assert.ok(!Object.hasOwn(project, 'detail'));
    assert.equal(details[project.id].introduction, source.projectDetails[project.id].introduction);
    for (const key of ['source_urls', 'metadata_source', 'source_notes'])
      assert.ok(!Object.hasOwn(details[project.id], key));
  }
});
test('activity archives keep searchable descriptions while loading body media per record', () => {
  const runtime = readFileSync(new URL('../public/website-runtime-activity-data.js', import.meta.url), 'utf8');
  const data = JSON.parse(runtime.match(/^window\.LUDENS_SITE_DATA = (.+);$/m)[1]);
  const details = JSON.parse(readFileSync(new URL('../src/generated/activity-detail-data.json', import.meta.url), 'utf8'));
  const originals = new Map(source.activities.map(item => [item.id, item]));
  assert.deepEqual(Object.keys(details), data.activities.map(({id}) => id));
  for (const item of data.activities) {
    assert.equal(item.description, originals.get(item.id).description);
    assert.ok(!Object.hasOwn(item, 'descriptionBlocks'));
    assert.ok(!Object.hasOwn(item, 'externalLinks'));
    const {descriptionBlocks, externalLinks} = details[item.id];
    assert.equal(item.hasDetailExtras, Boolean(descriptionBlocks?.length || externalLinks?.length));
  }
});
