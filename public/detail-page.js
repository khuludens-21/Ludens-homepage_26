/* Keep the fullscreen controls usable on direct visits and modal reloads. */
(() => {
  const panel = document.querySelector('.fullscreen-detail');
  if (!panel) return;
  const activity = panel.dataset.detailKind === 'activity';
  const close = panel.querySelector('.dialog-close');
  const [previous, next] = panel.querySelectorAll('.dialog-bottom .text-link');
  const key = 'ludens-detail-navigation';
  const recordURL = () => location.pathname + location.search;
  let context = window.LudensDetailContext;
  try {
    const transfer = JSON.parse(sessionStorage.getItem(key) ?? 'null');
    sessionStorage.removeItem(key);
    if (transfer?.url === recordURL()) context = transfer.context;
  } catch {}
  if (!context) {
    const state = window.LudensDetailHistory || history.state || {};
    context = {
      returnURL: activity ? state.ludensActivityReturnURL : state.ludensReturnURL,
      back: Boolean(activity ? state.ludensActivityHistoryOwner : state.ludensHistoryOwner),
      sequence: activity ? state.ludensActivitySequence : undefined,
    };
  }

  function listURL(value) {
    try {
      const url = new URL(value, location.href);
      if (url.origin === location.origin && /^\/(?:about|activity|project)?\/?$/.test(url.pathname))
        return url.pathname + url.search + url.hash;
    } catch {}
    return null;
  }
  const returnURL = context.returnURL ? listURL(context.returnURL) : null;
  close.href = returnURL || (activity ? '/activity' + location.search : '/project');

  if (activity) {
    let index = -1;
    const sequence = context.sequence;
    if (Array.isArray(sequence)) {
      const id = decodeURIComponent(location.pathname.replace(/\/$/, '').split('/').pop());
      index = sequence.findIndex(item => item.id === id);
    }
    function setNeighbor(link, item, direction) {
      if (item) {
        link.href = '/activity/' + encodeURIComponent(item.id) + location.search;
        link.setAttribute('aria-label', `${direction} 활동: ${item.title}`);
        link.removeAttribute('role');
        link.removeAttribute('aria-disabled');
      } else {
        link.removeAttribute('href');
        link.setAttribute('aria-label', `${direction} 활동 없음`);
        link.setAttribute('role', 'link');
        link.setAttribute('aria-disabled', 'true');
      }
    }
    if (index >= 0) {
      setNeighbor(previous, sequence[index - 1], '이전');
      setNeighbor(next, sequence[index + 1], '다음');
    } else {
      for (const link of [previous, next]) {
        if (link.hasAttribute('href')) link.href = new URL(link.href).pathname + location.search;
      }
    }
    import('/site-markup.mjs').then(markup => markup.watchActivityDetailImage(panel)).catch(() => {});
  }

  const normalClick = event => !event.defaultPrevented && event.button === 0 &&
    !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey;
  close.addEventListener('click', event => {
    if (!normalClick(event) || !returnURL || !context.back || history.length < 2) return;
    event.preventDefault();
    history.back();
  });
  for (const link of [previous, next]) {
    link.addEventListener('click', event => {
      if (!normalClick(event) || !returnURL || !link.hasAttribute('href')) return;
      try {
        const url = new URL(link.href);
        sessionStorage.setItem(key, JSON.stringify({url: url.pathname + url.search, context}));
      } catch { return; }
      event.preventDefault();
      location.replace(link.href);
    });
  }
  const keyLinks = new Map([['Escape', close], ['ArrowLeft', previous], ['ArrowRight', next]]);
  document.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey ||
      event.target.closest?.('input, textarea, select, video, audio')) return;
    const link = keyLinks.get(event.key);
    if (!link?.hasAttribute('href')) return;
    event.preventDefault();
    link.click();
  });
  if (document.activeElement === document.body) panel.focus({preventScroll: true});

  // Preserve the archive context if this page is reloaded after Previous/Next.
  window.LudensDetailContext = context;
})();
