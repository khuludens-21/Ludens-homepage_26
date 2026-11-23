// Runs in <head>, before CSS requests a background; never downloads a discarded image.
export function createHeroBootstrap(heroImages, joinImages = []) {
  function initialize(photos) {
    if (!['/', '/about', '/about/', '/__mobile-preview.html'].includes(location.pathname)) return;
    const width = (location.pathname === '/__mobile-preview.html' ? 390 : innerWidth) * Math.min(devicePixelRatio || 1, 2);
    const selection = {};
    for (const [name, options] of Object.entries(photos)) {
      if (!options.length) continue;
      const storageKey = `ludens-last-${name}`;
      let previous = '';
      try { previous = sessionStorage.getItem(storageKey) || ''; } catch {}
      const candidates = options.filter(item => item.image !== previous);
      const choices = candidates.length ? candidates : options;
      const item = choices[Math.floor(Math.random() * choices.length)];
      try { sessionStorage.setItem(storageKey, item.image); } catch {}
      const imageURL = item.image_variants?.find(v => v.width >= width)?.src || item.image;
      document.documentElement.style.setProperty(`--home-${name}-image`, `url("${imageURL}")`);
      document.documentElement.style.setProperty(`--home-${name}-position`, item.position || 'center');
      selection[name] = item;
    }
    window.LUDENS_HERO_SELECTION = selection;
  }
  return `(${initialize.toString()})(${JSON.stringify({hero: heroImages, join: joinImages}).replace(/</g,'\\u003c')});`;
}
