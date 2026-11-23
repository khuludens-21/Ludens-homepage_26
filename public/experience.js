/* Shared scroll enhancements. Wheel/touch input is never blocked. */
(() => {
  'use strict';
  const selection = window.LUDENS_HERO_SELECTION;
  if (selection?.hero) {
    document.querySelector('.home-hero-photo')?.setAttribute('aria-label',selection.hero.alt);
  }
  if (selection?.join) {
    document.querySelector('.home-join-photo')?.setAttribute('aria-label',selection.join.alt);
  }
  const rail = document.querySelector('.home-project-rail');
  const track = rail?.querySelector('.home-project-track');
  if (!rail || !track) return;
  // Keep one keyboard-accessible set; the duplicate makes the loop seamless.
  const duplicate = track.cloneNode(true);
  duplicate.setAttribute('aria-hidden', 'true');
  duplicate.querySelectorAll('a').forEach(link => link.tabIndex = -1);
  rail.appendChild(duplicate);
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const mobilePreview = location.pathname === '/__mobile-preview.html';
  const strip = rail.closest('.home-project-strip');
  const hint = strip?.querySelector('.project-strip-hint');
  // Each page visit starts with visible instructions, even after an earlier visit.
  if (hint) hint.hidden = false;
  function dismissHint() {
    if (hint) hint.hidden = true;
  }
  hint?.addEventListener('pointerenter', dismissHint);
  hint?.addEventListener('pointerdown', event => {
    // Tapping the guide dismisses it without opening a thumbnail underneath.
    event.stopPropagation();
    dismissHint();
  });

  const tooltip = document.createElement('div');
  tooltip.className = 'project-pointer-tooltip';
  tooltip.id = 'project-pointer-tooltip';
  tooltip.setAttribute('role', 'tooltip');
  tooltip.hidden = true;
  const tipTitle = document.createElement('strong');
  const tipDescription = document.createElement('p');
  tooltip.append(tipTitle, tipDescription);
  document.body.appendChild(tooltip);
  let tipTarget = null;
  let point = null;
  let keyboardTarget = null;
  let heldTip = null;
  let holdTimer = 0;
  let suppressClick = false;
  let lastTipPoint = null;
  function hideTooltip() {
    if (tipTarget) {
      tipTarget.removeAttribute('aria-describedby');
      tipTarget.classList.remove('is-highlighted');
    }
    tipTarget = null;
    tooltip.hidden = true;
    lastTipPoint = null;
  }
  function showTooltip(link, x, y, fromHold = false) {
    if (!link?.dataset.title) { hideTooltip(); return; }
    const changed = tipTarget !== link;
    if (changed) {
      hideTooltip();
      tipTarget = link;
      tipTitle.textContent = link.dataset.title;
      tipDescription.textContent = link.dataset.description;
      link.setAttribute('aria-describedby', tooltip.id);
    }
    link.classList.toggle('is-highlighted', fromHold || keyboardTarget !== link);
    tooltip.hidden = false;
    if (!changed && lastTipPoint?.x === x && lastTipPoint?.y === y && lastTipPoint.fromHold === fromHold) return;
    const bounds = rail.getBoundingClientRect();
    const idealLeft = fromHold ? x - tooltip.offsetWidth / 2 : x + 16;
    const above = y - tooltip.offsetHeight - 16;
    const idealTop = fromHold && above >= 8 ? above : y + 18;
    const left = Math.max(bounds.left + 8, Math.min(idealLeft, bounds.right - tooltip.offsetWidth - 8));
    const top = Math.max(8, Math.min(idealTop, innerHeight - tooltip.offsetHeight - 12));
    tooltip.style.left = `${left}px`;
    tooltip.style.top = `${top}px`;
    lastTipPoint = {x, y, fromHold};
  }
  function cancelHold() {
    clearTimeout(holdTimer);
    holdTimer = 0;
  }
  function dismissHeldTip() {
    if (!heldTip) return;
    heldTip = null;
    hideTooltip();
  }
  function refreshTooltip() {
    if (document.querySelector('dialog[open]')) { dismissHeldTip(); hideTooltip(); return; }
    if (heldTip) return;
    if (pointer) { hideTooltip(); return; }
    if (keyboardTarget) {
      const rect = keyboardTarget.getBoundingClientRect();
      showTooltip(keyboardTarget, rect.left, rect.bottom);
    } else if (point) {
      const target = document.elementFromPoint(point.x, point.y)?.closest('.home-project-thumbnail');
      if (target && rail.contains(target)) showTooltip(target, point.x, point.y);
      else hideTooltip();
    } else hideTooltip();
  }

  let visible = false;
  let pointer = null;
  let dragged = false;
  let frame = 0;
  let last = 0;
  let travel = 0;
  let velocity = 0;
  let nativeUntil = 0;
  let cycle = 0;
  const measureCycle = () => { cycle = duplicate.offsetLeft - track.offsetLeft; };
  const resizeObserver = new ResizeObserver(measureCycle);
  resizeObserver.observe(track);
  resizeObserver.observe(rail);
  measureCycle();
  const canAnimate = () => visible && !document.hidden && !document.querySelector('dialog[open]');
  function moveBy(delta) {
    if (cycle > 0) rail.scrollLeft = ((rail.scrollLeft + delta) % cycle + cycle) % cycle;
  }
  function tick(now) {
    frame = 0;
    if (!canAnimate()) { sync(); return; }
    const dt = last ? Math.min(now - last, 50) : 0;
    // Mouse hover never pauses the strip. Hold and keyboard previews stay still for reading.
    if (!pointer && !heldTip && !keyboardTarget && !motion.matches && now >= nativeUntil) {
      // Drag inertia fades into the fixed leftward autoplay, regardless of drag direction.
      travel += dt * (.022 + velocity);
      const pixels = Math.trunc(travel);
      if (pixels) moveBy(pixels);
      travel -= pixels;
      velocity *= Math.exp(-dt / 300);
      if (Math.abs(velocity) < .003) velocity = 0;
    }
    last = now;
    refreshTooltip();
    if (!motion.matches || point || keyboardTarget) frame = requestAnimationFrame(tick);
  }
  function sync() {
    if (canAnimate()) {
      if (!frame) frame = requestAnimationFrame(tick);
      return;
    }
    cancelAnimationFrame(frame);
    frame = 0;
    last = 0;
    cancelHold();
    dismissHeldTip();
    hideTooltip();
  }
  new IntersectionObserver(entries => { visible = entries[0].isIntersecting; sync(); }).observe(rail);
  rail.addEventListener('pointerenter', event => {
    if (event.pointerType === 'mouse' && !mobilePreview) point = {x: event.clientX, y: event.clientY};
    sync();
  });
  rail.addEventListener('pointerleave', event => {
    point = null;
    if (event.pointerType === 'mouse' && pointer?.id === event.pointerId && !dragged) {
      cancelHold();
      dismissHeldTip();
    }
    if (!keyboardTarget && !heldTip) hideTooltip();
  });
  rail.addEventListener('focusin', event => {
    keyboardTarget = event.target.matches(':focus-visible') ? event.target.closest('.home-project-thumbnail') : null;
    refreshTooltip();
    sync();
  });
  rail.addEventListener('focusout', () => {
    keyboardTarget = null;
    requestAnimationFrame(() => { refreshTooltip(); sync(); });
  });
  rail.addEventListener('wheel', () => {
    cancelHold();
    dismissHeldTip();
    nativeUntil = performance.now() + 1000;
    velocity = 0;
  }, {passive: true});
  rail.addEventListener('pointerdown', event => {
    if (event.button !== 0 || pointer) return;
    dismissHint();
    keyboardTarget = null;
    dragged = false;
    suppressClick = false;
    velocity = 0;
    travel = 0;
    nativeUntil = 0;
    // Horizontal touch and mouse drags share one inertia loop; CSS leaves vertical touch scrolling native.
    pointer = {id: event.pointerId, x: event.clientX, y: event.clientY, previousX: event.clientX, time: performance.now()};
    hideTooltip();
    const target = event.target.closest('.home-project-thumbnail[data-title]');
    if (target && (event.pointerType === 'touch' || mobilePreview)) {
      point = null;
      holdTimer = window.setTimeout(() => {
        holdTimer = 0;
        if (!visible || document.hidden || document.querySelector('dialog[open]')) return;
        heldTip = target;
        suppressClick = true;
        showTooltip(target, event.clientX, event.clientY, true);
      }, 500);
    }
  });
  rail.addEventListener('pointermove', event => {
    if (event.pointerType === 'mouse' && !mobilePreview) point = {x: event.clientX, y: event.clientY};
    if (!pointer || pointer.id !== event.pointerId) { refreshTooltip(); sync(); return; }
    const dx = event.clientX - pointer.x;
    const dy = event.clientY - pointer.y;
    if (Math.abs(dx) > 6 || Math.abs(dy) > 6) {
      cancelHold();
      dismissHeldTip();
    }
    if (!dragged && Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(dy)) {
      dragged = true;
      rail.setPointerCapture(event.pointerId);
      rail.classList.add('is-dragging');
    }
    const now = performance.now();
    if (dragged) {
      event.preventDefault();
      const delta = pointer.previousX - event.clientX;
      moveBy(delta);
      const instantaneous = Math.max(-2.5, Math.min(2.5, delta / Math.max(1, now - pointer.time)));
      velocity = velocity * .25 + instantaneous * .75;
    }
    pointer.previousX = event.clientX;
    pointer.time = now;
  });
  function release(event) {
    if (!pointer || pointer.id !== event.pointerId) return;
    cancelHold();
    dismissHeldTip();
    if (event.type === 'pointercancel' || motion.matches || performance.now() - pointer.time > 100) velocity = 0;
    pointer = null;
    rail.classList.remove('is-dragging');
    if (rail.hasPointerCapture(event.pointerId)) rail.releasePointerCapture(event.pointerId);
    last = performance.now();
    sync();
  }
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);
  window.addEventListener('pointerdown', () => {
    cancelHold();
    dismissHeldTip();
    sync();
  }, true);
  rail.addEventListener('click', event => {
    dismissHint();
    if (event.detail !== 0 && (dragged || suppressClick)) {
      event.preventDefault();
      event.stopPropagation();
      dragged = false;
      suppressClick = false;
    }
  }, true);
  rail.addEventListener('contextmenu', event => {
    if (!event.target.closest('.home-project-thumbnail')) return;
    if (event.pointerType === 'touch' || holdTimer || heldTip) event.preventDefault();
  });
  rail.addEventListener('dragstart', event => event.preventDefault());
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') { cancelHold(); dismissHeldTip(); sync(); }
  });
  document.addEventListener('visibilitychange', sync);
  document.addEventListener('close', sync, true);
  window.addEventListener('scroll', () => {
    cancelHold();
    dismissHeldTip();
    if (!visible) hideTooltip();
    sync();
  }, {passive: true});
  motion.addEventListener('change', () => { velocity = 0; sync(); });
})();

/* Home only: settle across a section boundary when it reaches mid-screen. */
(() => {
  const main = document.querySelector('.page-about #main-content');
  if (!main) return;
  const sections = Array.from(main.children).filter(node => node.tagName === 'SECTION');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let previousY = scrollY;
  let intentUntil = 0;
  let intentDirection = 0;
  let lastWheelAt = -Infinity;
  let gestureUsed = false;
  let moving = false;
  let frame = 0;
  let settled = 0;
  let touchStart = null;
  const blocked = () => motion.matches || document.hidden || document.querySelector('dialog[open], .home-project-rail.is-dragging');

  function finish() {
    clearTimeout(settled);
    moving = false;
    intentUntil = 0;
    intentDirection = 0;
    previousY = scrollY;
  }
  function reset() {
    finish();
    gestureUsed = true;
  }
  function check() {
    frame = 0;
    const delta = scrollY - previousY;
    const direction = Math.sign(delta);
    previousY = scrollY;
    if (moving) {
      clearTimeout(settled);
      settled = setTimeout(finish, 180);
      return;
    }
    if (!direction || direction !== intentDirection || gestureUsed || performance.now() > intentUntil || blocked()) return;
    // Anchor links keep their reading margin; automatic settling meets the actual header edge.
    const offset = Math.max(0, (document.querySelector('.site-header')?.getBoundingClientRect().bottom || 0) - 1);
    const halfway = innerHeight * .5;
    // Trigger on a crossing, never merely because a boundary is already in this half.
    // Reconstruct its prior position from the scroll delta so reading back within a
    // long section cannot jump to its top when the next boundary is already below us.
    const boundaries = sections.slice(1).filter(section => {
      const edge = section.getBoundingClientRect().top;
      const previousEdge = edge + delta;
      return direction > 0
        ? previousEdge > halfway && edge <= halfway && edge > offset + 8
        : previousEdge < halfway && edge >= halfway && edge < innerHeight - 8;
    });
    const boundary = direction > 0 ? boundaries.at(-1) : boundaries[0];
    if (!boundary) return;
    const target = direction > 0 ? boundary : sections[sections.indexOf(boundary) - 1];
    const rect = target.getBoundingClientRect();
    const destination = rect.top - offset;
    const top = Math.min(document.documentElement.scrollHeight - innerHeight,
      Math.max(0, scrollY + destination));
    if ((top - scrollY) * direction <= 8) return;
    moving = true;
    gestureUsed = true;
    intentUntil = 0;
    // No cascading jumps from the remaining momentum of this same gesture.
    settled = setTimeout(finish, 1000);
    window.scrollTo({top, behavior: 'smooth'});
  }
  window.addEventListener('scroll', () => {
    if (!frame) frame = requestAnimationFrame(check);
  }, {passive: true});
  window.addEventListener('scrollend', () => { if (moving) finish(); });
  window.addEventListener('wheel', event => {
    const now = performance.now();
    if (!moving && now - lastWheelAt > 260) gestureUsed = false;
    lastWheelAt = now;
    intentDirection = Math.sign(event.deltaY);
    intentUntil = !gestureUsed && Math.abs(event.deltaY) > Math.abs(event.deltaX) ? now + 1000 : 0;
  }, {passive: true});
  window.addEventListener('touchstart', event => {
    const touch = event.touches[0];
    touchStart = touch ? {x: touch.clientX, y: touch.clientY} : null;
    if (!moving) gestureUsed = false;
    intentUntil = 0;
  }, {passive: true});
  window.addEventListener('touchmove', event => {
    const touch = event.touches[0];
    if (!touch || !touchStart || gestureUsed) return;
    const dy = touchStart.y - touch.clientY;
    intentDirection = Math.sign(dy);
    intentUntil = Math.abs(dy) > 6 && Math.abs(dy) > Math.abs(touchStart.x - touch.clientX) ? performance.now() + 1200 : 0;
  }, {passive: true});
  window.addEventListener('keydown', event => {
    if (event.target.closest('input, textarea, select, button, a, [contenteditable="true"]')) return;
    if (['ArrowDown', 'PageDown', 'ArrowUp', 'PageUp', ' '].includes(event.key)) {
      if (!event.repeat && !moving) gestureUsed = false;
      intentDirection = ['ArrowUp', 'PageUp'].includes(event.key) || (event.key === ' ' && event.shiftKey) ? -1 : 1;
      if (!gestureUsed) intentUntil = performance.now() + 1000;
    } else if (['Home', 'End'].includes(event.key)) reset();
  });
  document.addEventListener('click', reset, true);
  window.addEventListener('hashchange', reset);
  window.addEventListener('popstate', reset);
  window.addEventListener('resize', reset);
  motion.addEventListener('change', reset);
})();
