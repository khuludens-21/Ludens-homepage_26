/* Preserve links shared before the archive expanded into a complete website. */
(() => {
  if (location.pathname === '/' && /^#(?:project=|archive(?:$|\?)|selected(?:$|\?))/.test(location.hash)) {
    location.replace('/project/' + location.search + location.hash);
  }
})();
