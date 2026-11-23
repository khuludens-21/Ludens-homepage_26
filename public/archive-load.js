(() => {
  'use strict';
  // Keep the loading motion, without visible batch labels or notifications.
  window.LudensAutoLoad = (sentinel, hasMore, load, {grid, cardSelector, label} = {}) => {
    if (!sentinel) return () => {};
    sentinel.classList.add('archive-load-zone');
    sentinel.removeAttribute('aria-hidden');
    sentinel.setAttribute('role', 'status');
    sentinel.setAttribute('aria-live', 'polite');
    sentinel.innerHTML = '<span class="archive-loading-spinner" aria-hidden="true"></span><span class="archive-load-message sr-only"></span>';
    const message = sentinel.querySelector('.archive-load-message');
    let busy = false;
    let armed = true;
    let pending = 0;
    let total = 0;
    let shown = 0;
    const cards = () => Array.from(grid.querySelectorAll(cardSelector));
    const nearEnd = () => {
      const rect = sentinel.getBoundingClientRect();
      return rect.top <= innerHeight - 40;
    };
    function update(shownCount, totalCount) {
      shown = shownCount;
      total = totalCount;
      sentinel.hidden = !busy && shown >= total;
      sentinel.classList.toggle('is-loading', busy);
      sentinel.classList.toggle('is-complete', shown >= total);
      const next = Math.min(12, total - shown);
      message.textContent = busy ? `${label} ${next}개를 추가하고 있어요…` : shown < total ? `아래로 스크롤하면 ${label} ${next}개를 더 볼 수 있어요` : `마지막 ${label}까지 모두 확인했어요`;
    }
    const check = () => {
      if (!nearEnd()) { armed = true; return; }
      if (!armed || busy || !hasMore() || document.querySelector('dialog[open]')) return;
      busy = true;
      armed = false;
      grid.setAttribute('aria-busy', 'true');
      update(shown, total);
      pending = window.setTimeout(() => {
        pending = 0;
        if (!nearEnd() || document.querySelector('dialog[open]') || !hasMore()) { check.reset(); return; }
        const before = cards().length;
        load();
        const after = cards();
        const added = after.length - before;
        busy = false;
        grid.removeAttribute('aria-busy');
        update(after.length, total);
        if (added > 0) {
          after.slice(before).forEach(card => card.classList.add('is-new-batch'));
          // A tall viewport may still contain the sentinel after adding a batch.
          armed = true;
          requestAnimationFrame(check);
        }
      }, 500);
    };
    check.update = update;
    check.reset = () => {
      clearTimeout(pending);
      pending = 0;
      busy = false;
      armed = true;
      grid.removeAttribute('aria-busy');
      update(shown, total);
    };
    if ('IntersectionObserver' in window) {
      const observer = new IntersectionObserver(check, {threshold: [0, .5, 1]});
      observer.observe(sentinel);
    }
    window.addEventListener('scroll', check, {passive: true});
    window.addEventListener('resize', check, {passive: true});
    document.addEventListener('close', check, true);
    return check;
  };
})();
