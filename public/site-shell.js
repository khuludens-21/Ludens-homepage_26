/* Common navigation only. Archive data/controllers are loaded on their own pages. */
(() => {
  const $ = selector => document.querySelector(selector);
  const menu = $('#mobile-menu');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const locks = new Set();
  let overflow = '';
  let menuFocus = null;
  function lockBody(key) {
    if (!locks.size) overflow = document.body.style.overflow;
    locks.add(key);
    document.body.style.overflow = 'hidden';
    document.body.classList.add('modal-open');
  }
  function unlockBody(key) {
    locks.delete(key);
    if (!locks.size) { document.body.style.overflow = overflow; document.body.classList.remove('modal-open'); }
  }
  function closeMenu(restore = true) {
    if (!menu?.open) return;
    menu.close();
    unlockBody('menu');
    $('#menu-toggle')?.setAttribute('aria-expanded','false');
    if (restore && menuFocus instanceof HTMLElement && menuFocus.isConnected) menuFocus.focus({preventScroll:true});
  }
  $('#menu-toggle')?.addEventListener('click', () => {
    if (!menu || menu.open) return;
    menuFocus = document.activeElement;
    lockBody('menu');
    menu.showModal();
    $('#menu-toggle')?.setAttribute('aria-expanded','true');
    $('#menu-close')?.focus();
  });
  $('#menu-close')?.addEventListener('click', () => closeMenu());
  menu?.addEventListener('cancel', event => { event.preventDefault(); closeMenu(); });
  menu?.addEventListener('click', event => {
    if (event.target.closest('a[href]')) closeMenu(false);
    else if (event.target === menu) {
      const r = menu.getBoundingClientRect();
      if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) closeMenu();
    }
  });
  const backTop = $('#back-top');
  const header = $('.site-header');
  const hero = $('.home-hero');
  let queued = false;
  function updateScroll() {
    queued = false;
    header?.classList.toggle('is-over-hero', Boolean(hero) && scrollY <= 36);
    document.body.classList.toggle('has-scrolled', scrollY > 36);
    backTop?.classList.toggle('is-visible', scrollY > innerHeight * .8);
  }
  function schedule() { if (!queued) { queued = true; requestAnimationFrame(updateScroll); } }
  window.addEventListener('scroll',schedule,{passive:true});
  window.addEventListener('resize',schedule,{passive:true});
  backTop?.addEventListener('click', event => {
    event.preventDefault();
    scrollTo({top:0,behavior:motion.matches ? 'auto' : 'smooth'});
    $('.brand')?.focus({preventScroll:true});
  });
  if ($('#archive-grid') || $('#activity-grid')) {
    const controls = document.createElement('nav');
    controls.className = 'archive-scroll-controls';
    controls.setAttribute('aria-label','페이지 위아래 이동');
    controls.innerHTML = '<button type="button" aria-label="페이지 맨 위로"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20V4m-6 6 6-6 6 6"/></svg></button><button type="button" aria-label="페이지 맨 아래로"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v16m-6-6 6 6 6-6"/></svg></button>';
    document.body.appendChild(controls);
    controls.children[0].addEventListener('click',()=>scrollTo({top:0,behavior:motion.matches?'auto':'smooth'}));
    controls.children[1].addEventListener('click',()=>scrollTo({top:Math.max(0,document.documentElement.scrollHeight-innerHeight),behavior:motion.matches?'auto':'smooth'}));
  }
  const applyMotion = () => document.documentElement.classList.toggle('reduced-motion',motion.matches);
  motion.addEventListener('change',applyMotion);
  applyMotion();
  updateScroll();
  document.documentElement.classList.add('is-ready');
  window.LudensShell = {lockBody,unlockBody,closeMenu};
})();
