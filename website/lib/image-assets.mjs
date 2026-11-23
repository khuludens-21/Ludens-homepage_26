import {createHash} from 'node:crypto';
import path from 'node:path';

export const normalizeImageSource = source => '/' + source.replace(/\\/g,'/').replace(/^\/+/, '');

export function imageVariantFilename(source, bytes, width) {
  const normalized = normalizeImageSource(source);
  const stem = path.posix.basename(normalized,path.posix.extname(normalized)).replace(/[^a-z0-9_-]/gi,'-');
  // Include both source identity and contents: equal basenames never share an output,
  // and replacing an original invalidates its derivatives and browser cache.
  const digest = createHash('sha256').update(normalized).update('\0').update(bytes).digest('hex').slice(0,16);
  return `${stem}-${digest}-${width}.webp`;
}
