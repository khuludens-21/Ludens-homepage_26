import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {validateContent} from '../website/lib/validate-content.mjs';
const read = name => JSON.parse(readFileSync(new URL(`../website/content/${name}.json`,import.meta.url),'utf8'));
validateContent({projects:read('projects'),activities:read('activities'),awards:read('awards'),projectDetails:read('project-details'),settings:read('site-settings'),sponsors:read('sponsors'),sections:read('sections'),imageVariants:read('image-variants')},{root:fileURLToPath(new URL('../',import.meta.url))});
console.log('Content IDs, references, required fields, URLs and local media are valid.');
