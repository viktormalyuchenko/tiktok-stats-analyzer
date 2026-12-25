(() => {
  const preview = ['localhost', '127.0.0.1'].includes(location.hostname)
    ? new URLSearchParams(location.search).get('donate') : null;
  const valid = value => value === 'A' || value === 'B';
  const experiment = 'support_amount_v2';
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
  const billFor = test => test === 'A' ? '1LUE8M64OO6.261203' : '1MD9CAFH62A.261226';
  window.mountFinalSupport = (box, feedback) => {
    const test = variant();
    const frame = document.createElement('iframe');
    frame.title = 'Поддержать автора через ЮMoney';
    frame.width = 256;
    frame.height = 50;
    frame.src = 'https://yoomoney.ru/quickpay/fundraise/button?billNumber=' + billFor(test);
    function track(action) {
      if (feedback[action] || !frame.isConnected || !frame.closest('dialog[open]')) return;
      feedback[action] = true;
      if (typeof window.ym === 'function') window.ym(99841001, 'reachGoal', 'donate_final_' + action,
        { [experiment]:test, provider:'yoomoney', source:'story_feedback' });
    }
    frame.addEventListener('load', () => {
      box.classList.add('ready');
      track('loaded');
    }, {once:true});
    frame.addEventListener('focus', () => track('interaction'));
    box.append(frame);
    track('view');
    return () => track('interaction');
  };
  let openDialog;
  function prepare() {
    if (openDialog || !window.HTMLDialogElement?.prototype.showModal) return;
    const test = variant();
    const bill = billFor(test);
    const host = document.createElement('div');
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `
      <style>
        dialog { box-sizing:border-box; width:min(calc(100vw - 16px),378px);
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
      </style>
      <dialog aria-labelledby="title">
        <button aria-label="Закрыть">×</button>
        <h2 id="title">Спасибо за поддержку ❤️</h2>
        <p>Я Виктор, автор проекта. Твоя поддержка помогает мне развивать бесплатные итоги TikTok.</p>
        <p>Разовый перевод на сайте ЮMoney. Данные карты мне не передаются.</p>
        <section><iframe title="Поддержка через ЮMoney" width="256" height="50"
          src="https://yoomoney.ru/quickpay/fundraise/button?billNumber=${bill}&amp;"></iframe>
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
    let reportGroup;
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
        if (reportGroup && !preview && typeof window.ym === 'function') {
          window.ym(99841001, 'reachGoal', 'fund_report_interaction', { fund_report_v1:reportGroup, [experiment]:test });
        }
      }
    }
    frame.addEventListener('focus', checkFocus);
    window.addEventListener('blur', () => setTimeout(checkFocus, 0));
    dialog.onclose = () => track('donate_widget_close');
    openDialog = group => {
      if (dialog.open) return;
      reportGroup = group;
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
  function showSupport(group) { prepare(); openDialog?.(group); }
  document.addEventListener('click', event => {
    if (!event.target.closest('a[data-open-support]') || !window.HTMLDialogElement?.prototype.showModal) return;
    event.preventDefault();
    showSupport(event.target.closest('a[data-open-support]').dataset.fund);
  });
  if (valid(preview)) showSupport();
})();
