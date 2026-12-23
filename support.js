(() => {
  const preview = ['localhost', '127.0.0.1'].includes(location.hostname)
    ? new URLSearchParams(location.search).get('donate') : null;
  const valid = value => value === 'A' || value === 'B';
  let group;
  function variant() {
    if (valid(preview)) return preview;
    if (group) return group;
    const key = 'support_widget_v1';
    try { group = localStorage.getItem(key); } catch {}
    if (!valid(group)) {
      group = Math.random() < .5 ? 'A' : 'B';
      try { localStorage.setItem(key, group); } catch {}
    }
    return group;
  }
  function showSupport() {
    const test = variant();
    const button = test === 'A';
    const host = document.createElement('div');
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `
      <style>
        dialog { box-sizing:border-box; width:min(calc(100vw - 16px),${button ? 378 : 524}px);
          max-width:none; max-height:94dvh; padding:0; border:0; border-radius:24px;
          background:white; color:#19182a; font:15px/1.45 system-ui,sans-serif;
          text-align:center; box-shadow:0 16px 80px #0003; }
        dialog::backdrop { background:#131123a8; backdrop-filter:blur(5px) }
        button { position:absolute; top:12px; right:12px; border:0; border-radius:50%;
          background:#f1eff8; color:#282438; cursor:pointer; font:24px/36px Arial; width:36px; padding:0 }
        h2 { margin:26px 42px 6px; font-size:21px; line-height:1.2 }
        p { margin:8px 22px 18px; color:#605c70 }
        iframe { display:block; max-width:100%; border:0; margin:0 auto 16px }
        .widget { width:min(100vw,476px); background:transparent; box-shadow:none; border-radius:0 }
        .widget button { position:static; display:block; margin:0 0 8px auto }
        .widget iframe { margin:0 auto; background:transparent }
        .widget button { margin-right:8px }
      </style>
      <dialog ${button ? 'aria-labelledby="title"' : 'class="widget" aria-label="Поддержать проект"'}>
        <button aria-label="Закрыть">×</button>
        ${button ? '<h2 id="title">Поддержать проект</h2><p>Угости автора кофе за 50 ₽. Это разовый перевод через ЮMoney.</p>' : ''}
        <iframe title="Поддержка через ЮMoney" allowtransparency="true" width="${button ? 256 : 476}" height="${button ? 50 : 480}"
          src="https://yoomoney.ru/quickpay/fundraise/${button ? 'button?billNumber=1LUE8M64OO6.261203' : 'widget?billNumber=1MBTO4LR7BC.261223'}&amp;"></iframe>
      </dialog>`;
    const dialog = root.querySelector('dialog');
    root.querySelector('button').onclick = () => dialog.close();
    dialog.onclick = e => {
      const r = dialog.getBoundingClientRect();
      if (e.target === dialog && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) dialog.close();
    };
    dialog.onclose = () => host.remove();
    document.body.append(host);
    dialog.showModal();
    if (!preview && typeof window.ym === 'function') {
      for (const name of ['open_support', 'support_method']) {
        window.ym(99841001, 'reachGoal', name, { ui_version:'2026-v3', support_widget_v1:test, provider:'yoomoney', action:'show_widget' });
      }
    }
  }
  document.addEventListener('click', event => {
    if (!event.target.closest('a[data-open-support]') || !window.HTMLDialogElement?.prototype.showModal) return;
    event.preventDefault();
    showSupport();
  });
  if (valid(preview)) showSupport();
})();
