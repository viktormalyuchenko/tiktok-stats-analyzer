(() => {
  const track = (name, params = {}) => {
    if (typeof window.ym === 'function') window.ym(99841001, 'reachGoal', name, { ui_version: '2026-v3', ...params });
  };
  document.addEventListener('click', event => {
    if (!event.target.closest('a[data-open-support]')) return;
    track('open_support');
    track('support_method', { provider: 'yoomoney', action: 'open_provider' });
  });
})();
