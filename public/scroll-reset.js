/* Keep the reading position on details and reset archive scroll on reload. */
(() => {
  const key = 'ludens-detail-scroll';
  const currentURL = () => location.pathname + location.search + location.hash;
  window.addEventListener('pagehide', () => {
    try {
      const dialog = document.querySelector('dialog.project-dialog[open]');
      const panel = dialog || document.querySelector('.fullscreen-detail');
      if (!panel) {
        sessionStorage.removeItem(key);
        return;
      }
      const {
        ludensReturnURL, ludensHistoryOwner, ludensActivityReturnURL,
        ludensActivityHistoryOwner, ludensActivitySequence,
      } = history.state || {};
      sessionStorage.setItem(key, JSON.stringify({
        url: currentURL(),
        top: panel.scrollTop,
        context: window.LudensDetailContext,
        history: dialog ? {
          ludensReturnURL, ludensHistoryOwner, ludensActivityReturnURL,
          ludensActivityHistoryOwner, ludensActivitySequence,
        } : undefined,
      }));
    } catch {}
  });
  if (performance.getEntriesByType('navigation')[0]?.type !== 'reload') return;

  let saved;
  try {
    const position = JSON.parse(sessionStorage.getItem(key) ?? 'null');
    sessionStorage.removeItem(key);
    if (position?.url === currentURL() && Number.isFinite(position.top)) saved = position;
  } catch {}

  const standalone = /^\/(?:project|activity)\/[^/]+\/?$/.test(location.pathname);
  if (standalone) {
    if (!saved) return;
    window.LudensDetailContext = saved.context;
    window.LudensDetailHistory = saved.history;
    restoreOnLoad(() => {
      const panel = document.querySelector('.fullscreen-detail');
      if (panel) panel.scrollTop = saved.top;
    });
    return;
  }
  if (saved) {
    window.LudensRestoreDetailDialog = dialog => {
      delete window.LudensRestoreDetailDialog;
      if (saved.url === currentURL()) dialog.scrollTop = saved.top;
    };
  }

  // Section anchors can scroll the document. Detail hashes select a record.
  if (location.hash && !/^#(?:project|activity)=/.test(location.hash))
    history.replaceState(history.state, '', location.pathname + location.search);
  restoreOnLoad(() => window.scrollTo({top: 0, left: 0, behavior: 'instant'}));

  function restoreOnLoad(reset) {
    const restoration = history.scrollRestoration;
    history.scrollRestoration = 'manual';
    reset();
    document.addEventListener('DOMContentLoaded', reset, {once: true});
    window.addEventListener('pageshow', () => {
      reset();
      requestAnimationFrame(() => {
        reset();
        history.scrollRestoration = restoration;
      });
    }, {once: true});
  }
})();
