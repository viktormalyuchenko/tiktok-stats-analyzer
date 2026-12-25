(() => {
  const preview = ['localhost', '127.0.0.1'].includes(location.hostname)
    ? new URLSearchParams(location.search).get('donate') : null;
  const valid = value => value === 'A' || value === 'B';
  // Set only after verifying a separate YooMoney button with no preset amount.
  const freeAmountBill = '1MD8A5OUVPV.261225';
  const experiment = freeAmountBill ? 'support_amount_v1' : 'support_widget_v1';
  let group;
  function variant() {
    if (valid(preview)) return preview;
    if (group) return group;
    const key = experiment;
    try { group = localStorage.getItem(key); } catch {}
    if (!valid(group)) {
      group = Math.random() < .5 ? 'A' : 'B';
      try { localStorage.setItem(key, group); } catch {}
    }
    return group;
  }
  let openDialog;
  function prepare() {
    if (openDialog || !window.HTMLDialogElement?.prototype.showModal) return;
    const test = variant();
    const button = test === 'A' || Boolean(freeAmountBill);
    const bill = test === 'A' ? '1LUE8M64OO6.261203' : freeAmountBill || '1MBTO4LR7BC.261223';
    const description = freeAmountBill
      ? 'Я сделал этот сервис бесплатным. Если тебе понравились итоги, можешь поддержать его развитие.'
      : 'Угости автора кофе за 50 ₽. Это разовый перевод через ЮMoney.';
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
        section { position:relative; margin:0 auto 16px; background:white }
        section::before { content:'Загружаем ЮMoney…'; position:absolute; inset:0; display:grid; place-items:center; color:#605c70 }
        section.ready::before { display:none }
        iframe { position:relative; display:block; max-width:100%; border:0; margin:auto; opacity:0; pointer-events:none }
        .ready iframe { opacity:1; pointer-events:auto }
        .widget { width:min(100vw,476px); background:transparent; box-shadow:none; border-radius:0 }
        .widget button { position:static; display:block; margin:0 8px 8px auto }
        .widget section { margin:0 8px; border-radius:16px; overflow:hidden }
        .widget iframe { margin:0 -8px; width:calc(100% + 16px); max-width:none }
      </style>
      <dialog ${button ? 'aria-labelledby="title"' : 'class="widget" aria-label="Поддержать проект"'}>
        <button aria-label="Закрыть">×</button>
        ${button ? '<h2 id="title">Спасибо, что провёл этот год с нами ❤️</h2><p>' + description + '</p>' : ''}
        <section><iframe title="Поддержка через ЮMoney" width="${button ? (test === 'A' ? 256 : 155) : 476}" height="${button ? 50 : 480}"
          src="https://yoomoney.ru/quickpay/fundraise/${button ? 'button' : 'widget'}?billNumber=${encodeURIComponent(bill)}&amp;"></iframe>
        </section>
      </dialog>`;
    const dialog = root.querySelector('dialog');
    root.querySelector('button').onclick = () => dialog.close();
    dialog.onclick = e => {
      const r = dialog.getBoundingClientRect();
      if (e.target === dialog && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) dialog.close();
    };
    const frame = root.querySelector('iframe');
    let loaded = false;
    let interacted = false;
    function track(name) {
      if (!preview && typeof window.ym === 'function') {
        window.ym(99841001, 'reachGoal', name, { ui_version:'2026-v3', [experiment]:test, provider:'yoomoney', action:'show_widget' });
      }
    }
    frame.addEventListener('load', () => {
      loaded = true;
      frame.parentElement.classList.add('ready');
      if (dialog.open) track('donate_widget_loaded');
    }, { once:true });
    function checkFocus() {
      if (dialog.open && loaded && !interacted && root.activeElement === frame) {
        interacted = true;
        track('donate_widget_interaction');
      }
    }
    frame.addEventListener('focus', checkFocus);
    window.addEventListener('blur', () => setTimeout(checkFocus, 0));
    dialog.onclose = () => track('donate_widget_close');
    openDialog = () => {
      if (dialog.open) return;
      interacted = false;
      dialog.showModal();
      track('open_support');
      track('support_method');
      if (loaded) track('donate_widget_loaded');
    };
    document.body.append(host);
  }
  document.addEventListener('support:prepare', prepare, { once:true });
  document.addEventListener('pointerover', e => {
    if (!openDialog && e.target.closest('a[data-open-support]')) prepare();
  });
  function showSupport() { prepare(); openDialog?.(); }
  document.addEventListener('click', event => {
    if (!event.target.closest('a[data-open-support]') || !window.HTMLDialogElement?.prototype.showModal) return;
    event.preventDefault();
    showSupport();
  });
  if (valid(preview)) showSupport();
})();
