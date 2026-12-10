(() => {
  let saved;
  try { saved = localStorage.getItem('efb-theme'); } catch {}
  document.documentElement.dataset.theme = saved === 'light' ? 'light' : 'dark';
})();
