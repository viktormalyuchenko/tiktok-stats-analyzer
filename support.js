document.addEventListener('click', event => {
  const link = event.target.closest('a[data-open-support]');
  if (!link || typeof window.ym !== 'function') return;
  const source = link.dataset.coffee || (location.pathname.startsWith('/articles/') ? 'article'
    : link.closest('footer') ? 'footer' : link.closest('dialog') ? 'export' : 'nav');
  const params = { provider: 'donationalerts', action: 'open_provider', support_place: source };
  if (link.dataset.pitch) params.da_pitch_v1 = link.dataset.pitch;
  for (const goal of ['open_support', 'support_method', 'donationalerts_click']) {
    window.ym(99841001, 'reachGoal', goal, params);
  }
});
