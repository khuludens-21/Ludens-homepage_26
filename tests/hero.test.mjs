import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {createHeroBootstrap} from '../website/lib/hero-bootstrap.mjs';

const images = ['a','b','c'].map(id=>({image:`/assets/${id}.webp`,alt:id,image_variants:[{src:`/assets/${id}-400.webp`,width:400}]}));
const joinImages = ['d','e'].map(id=>({image:`/assets/${id}.webp`,alt:id}));
function context(pathname='/') {
  const styles={}, stored=new Map();
  return {styles,window:{},location:{pathname},innerWidth:390,devicePixelRatio:1,document:{documentElement:{style:{setProperty:(k,v)=>{styles[k]=v;}}}},sessionStorage:{getItem:key=>stored.get(key),setItem:(key,value)=>stored.set(key,value)}};
}
test('hero and join select images from separate lists before CSS loads',()=>{
  const c=context();vm.runInNewContext(createHeroBootstrap(images,joinImages),c);
  const {hero,join}=c.window.LUDENS_HERO_SELECTION;
  assert.ok(images.some(photo=>photo.image===hero.image));
  assert.ok(joinImages.some(photo=>photo.image===join.image));
  assert.match(c.styles['--home-hero-image'],/-400\.webp/);
});
test('a refresh excludes each area’s previous image',()=>{
  const c=context(),code=createHeroBootstrap(images,joinImages);vm.runInNewContext(code,c);
  const previous=c.window.LUDENS_HERO_SELECTION;vm.runInNewContext(code,c);
  assert.notEqual(c.window.LUDENS_HERO_SELECTION.hero.image,previous.hero.image);
  assert.notEqual(c.window.LUDENS_HERO_SELECTION.join.image,previous.join.image);
});
test('legacy settings without join images leave that area unset',()=>{
  const c=context();vm.runInNewContext(createHeroBootstrap(images),c);
  assert.ok(c.window.LUDENS_HERO_SELECTION.hero);
  assert.equal(c.styles['--home-join-image'],undefined);
});
test('detail pages do not initialize or download home backgrounds',()=>{
  const c=context('/project/wizard');vm.runInNewContext(createHeroBootstrap(images),c);
  assert.deepEqual(c.styles,{});assert.equal(c.window.LUDENS_HERO_SELECTION,undefined);
});
