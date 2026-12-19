import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

// Local, top-level documents let browser comments target the actual site DOM.
const root = fileURLToPath(new URL('../', import.meta.url));
const read = file => readFileSync(path.join(root, file), 'utf8');
const pages = JSON.parse(read('src/generated/website-pages.json'));
const routes = {
  '/': '/__mobile-preview.html',
  '/about': '/__mobile-preview.html',
  '/activity': '/__mobile-activity.html',
  '/project': '/__mobile-project.html',
  '/sponsor': '/__mobile-sponsor.html',
  '/join': '/__mobile-join.html',
  '/logos': '/__mobile-logos.html',
};

// Resolve width breakpoints against the 390px preview, retaining motion preferences.
let css = [read('public/clarity.css'), read('public/clarity-details.css')].join('\n');
css = css.replace(/\(\s*(max|min)-width\s*:\s*(\d+(?:\.\d+)?)px\s*\)/g, (_, bound, width) => {
  const applies = bound === 'max' ? 390 <= Number(width) : 390 >= Number(width);
  return applies ? '(min-width:0px)' : '(max-width:0px)';
}).replace(/(-?\d*\.?\d+)vw\b/g, (_, value) => `${Number((Number(value) * 3.9).toFixed(4))}px`);
css += `
html{width:390px;margin:0 auto;background:#e9ebef}
body{width:390px;position:relative}
.site-header{left:50%;right:auto;width:390px;transform:translateX(-50%)}
.mobile-menu{width:390px;max-width:390px;margin:0 auto}
dialog.project-dialog{left:50%;right:auto;width:390px;max-width:390px;transform:translateX(-50%)}
.archive-scroll-controls{right:max(12px,calc((100vw - 390px)/2 + 12px))}
@media(prefers-color-scheme:dark){html{background:#101214}}
`;
writeFileSync(path.join(root, 'public/__mobile-preview.css'), css);

function mobileLinks(html) {
  return html.replace(/href="(\/[^"\s]*)"/g, (attribute, href) => {
    const url = new URL(href.replace(/&amp;/g, '&'), 'http://localhost');
    const route = url.pathname.replace(/\/$/, '') || '/';
    const projectDetail = route.match(/^\/project\/([^/]+)$/);
    if (projectDetail) return `href="/__mobile-project.html#project=${encodeURIComponent(projectDetail[1])}"`;
    if (!routes[route]) return attribute;
    return `href="${routes[route]}${url.search.replace(/&/g, '&amp;')}${url.hash}"`;
  });
}

for (const name of ['home', 'activity', 'project', 'sponsor', 'join', 'logos']) {
  const page = pages[name];
  const filename = name === 'home' ? '__mobile-preview.html' : `__mobile-${name}.html`;
  const html = `<!doctype html><html lang="ko" class="mobile-preview"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>모바일 · ${page.title}</title>
<script src="/scroll-reset.js"></script>
<script src="/hero-init.js"></script>
<link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin="anonymous">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css">
<link rel="icon" href="/assets/ludens-controller-48.png" sizes="48x48" type="image/png">
<link rel="apple-touch-icon" href="/assets/ludens-controller-180.png" sizes="180x180">
<link rel="stylesheet" href="/__mobile-preview.css">
</head><body><div class="${page.className}">${mobileLinks(page.html)}</div>
<script src="/website-runtime-${name}.js" type="module"></script></body></html>`;
  writeFileSync(path.join(root, 'public', filename), html);
}
console.log('Built annotation-friendly mobile previews (390px, no iframes).');
