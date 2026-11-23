import { readFileSync, writeFileSync, mkdirSync, existsSync, unlinkSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {normalizeImageSource,imageVariantFilename} from '../website/lib/image-assets.mjs';
import {homeActivityImages} from '../website/lib/home-activity-images.mjs';
import {publishedDescriptionImages} from '../website/lib/admin-model.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const requireNext = createRequire(createRequire(import.meta.url).resolve('next/package.json'));
const sharp = requireNext('sharp');
const read = name => JSON.parse(readFileSync(path.join(root, `website/content/${name}.json`), 'utf8'));
const settings = read('site-settings');
const activities = read('activities');
const sources = new Set([
  ...read('projects'), ...activities, ...settings.hero_images, ...(settings.join_images ?? []),
  ...Object.values(homeActivityImages(settings)),
].map(({image}) => normalizeImageSource(image)).concat(
  publishedDescriptionImages({activities, projectDetails: read('project-details')}).map(normalizeImageSource),
));
const output = path.join(root, 'public/assets/responsive');
mkdirSync(output, {recursive:true});
const manifest = {};
const previous = existsSync(path.join(root,'website/content/image-variants.json')) ? read('image-variants') : {};
for (const source of sources) {
  const input = path.join(root, 'public', source.replace(/^\//, ''));
  const bytes = readFileSync(input);
  const metadata = await sharp(bytes).metadata();
  const variants = [];
  for (const width of [400,800]) {
    if (metadata.width <= width) continue;
    const filename = imageVariantFilename(source,bytes,width);
    const target = path.join(output,filename);
    if (!existsSync(target)) await sharp(bytes).resize({width,withoutEnlargement:true}).webp({quality:78}).toFile(target);
    variants.push({src:`/assets/responsive/${filename}`,width,height:Math.round(width * metadata.height / metadata.width)});
  }
  variants.push({src:'/'+source.replace(/^\//,''),width:metadata.width,height:metadata.height});
  manifest['/'+source.replace(/^\//,'')] = variants;
}
const favicon = sharp(path.join(root, 'public/assets/ludens-controller.svg'));
for (const size of [48, 180, 192, 512]) {
  await favicon.clone().resize(size, size).png().toFile(path.join(root, `public/assets/ludens-controller-${size}.png`));
}

// The root ICO contains one 32×32 PNG for browsers that request /favicon.ico.
const faviconSize = 32;
const faviconPng = await favicon.clone().resize(faviconSize, faviconSize).png().toBuffer();
const icoHeader = Buffer.alloc(22);
icoHeader.writeUInt16LE(1, 2); // ICO image type
icoHeader.writeUInt16LE(1, 4); // Image count
icoHeader[6] = faviconSize;
icoHeader[7] = faviconSize;
icoHeader.writeUInt16LE(1, 10); // Color planes
icoHeader.writeUInt16LE(32, 12); // Bits per pixel
icoHeader.writeUInt32LE(faviconPng.length, 14);
icoHeader.writeUInt32LE(icoHeader.length, 18);
writeFileSync(path.join(root, 'public/assets/ludens-controller.ico'), Buffer.concat([icoHeader, faviconPng]));
writeFileSync(path.join(root,'website/content/image-variants.json'), JSON.stringify(manifest,null,2)+'\n');
const retained = new Set(Object.values(manifest).flat().map(v=>v.src));
for (const variant of Object.values(previous).flat()) {
  if (!variant.src.startsWith('/assets/responsive/') || retained.has(variant.src)) continue;
  const obsolete = path.resolve(root,'public',variant.src.slice(1));
  if (obsolete.startsWith(path.resolve(output)+path.sep) && existsSync(obsolete)) unlinkSync(obsolete);
}
console.log(`Prepared responsive images for ${sources.size} sources and site icons.`);
