import test from 'node:test';
import assert from 'node:assert/strict';
import {imageVariantFilename} from '../website/lib/image-assets.mjs';

test('equal basenames in distinct source folders never share derivative paths',()=>{
  const bytes=Buffer.from('identical image contents');
  assert.notEqual(imageVariantFilename('/assets/projects/new/thumbnail.webp',bytes,400),imageVariantFilename('/assets/activity/new/thumbnail.webp',bytes,400));
});
test('replacing image contents invalidates its derivative name',()=>{
  assert.notEqual(imageVariantFilename('/assets/example.webp',Buffer.from('old'),400),imageVariantFilename('/assets/example.webp',Buffer.from('new'),400));
});
test('leading slash notation and repeated builds have stable identities',()=>{
  const bytes=Buffer.from('image');
  const expected=imageVariantFilename('/assets/example.webp',bytes,400);
  assert.equal(imageVariantFilename('assets/example.webp',bytes,400),expected);
  assert.equal(imageVariantFilename('/assets/example.webp',bytes,400),expected);
  assert.notEqual(imageVariantFilename('/assets/example.webp',bytes,800),expected);
});
