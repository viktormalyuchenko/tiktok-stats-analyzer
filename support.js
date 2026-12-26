(() => {
  const preview = ['localhost', '127.0.0.1'].includes(location.hostname)
    ? new URLSearchParams(location.search).get('donate') : null;
  const bills = { '10':'1MD9CAFH62A.261226', '50':'1LUE8M64OO6.261203', free:'1MD8A5OUVPV.261225' };
  function assign(key, options, override) {
    if (options.includes(override)) return override;
    try {
      const saved = localStorage.getItem(key);
      if (options.includes(saved)) return saved;
    } catch {}
    const choice = options[Math.floor(Math.random() * options.length)];
    try { localStorage.setItem(key, choice); } catch {}
    return choice;
  }
  const copy = assign('support_copy_v1', ['project','author'], preview);
  const amount = assign('support_amount_v3', Object.keys(bills), preview && new URLSearchParams(location.search).get('amount'));
  const bill = bills[amount];
  const width = amount === 'free' ? 155 : 256;
  const params = { support_copy_v1:copy, support_amount_v3:amount, support_test_v1:copy + '_' + amount };
  const pitch = copy === 'author'
    ? '<img src="/images/viktor.png" alt="" width="46" height="46"><div><strong>Привет, я Виктор 👋</strong><span>Я сделал эти итоги в свободное время. Рад, что тебе понравилось!</span></div>'
    : '<b aria-hidden="true">♥</b><div><strong>Итоги TikTok и в 2027-м</strong><span>Помоги сохранить сервис бесплатным и добавить новые разделы.</span></div>';
  function testGoal(action, source) {
    if (!preview && typeof window.ym === 'function')
      window.ym(99841001, 'reachGoal', 'donate_test_' + action, { ...params, support_place:source });
  }
  window.mountFinalSupport = (box, feedback) => {
    box.parentElement.querySelector('.final-pitch').innerHTML = pitch;
    const frame = document.createElement('iframe');
    frame.title = 'Поддержать автора через ЮMoney';
    frame.width = width;
    frame.height = 50;
    frame.src = 'https://yoomoney.ru/quickpay/fundraise/button?billNumber=' + bill;
    function track(action) {
      if (feedback[action] || !frame.isConnected || !frame.closest('dialog[open]')) return;
      feedback[action] = true;
      testGoal(action, 'final');
      if (!preview && typeof window.ym === 'function') window.ym(99841001, 'reachGoal', 'donate_final_' + action,
        { ...params, provider:'yoomoney', source:'story_feedback' });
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
        .pitch { display:flex; align-items:center; gap:12px; margin:48px 20px 12px; text-align:left }
        .pitch img,.pitch b {flex:none; width:52px; height:52px; object-fit:cover; object-position:center 25%; border-radius:50%}
        .pitch b {display:grid;place-items:center;background:#e9fa49;font-size:26px}
        .pitch strong {display:block;font-size:17px}
        p { margin:8px 22px 18px; color:#605c70 }
        section { position:relative; margin:0 auto 16px; background:white }
        section::before { content:'Загружаем ЮMoney…'; position:absolute; inset:0; display:grid; place-items:center; color:#605c70 }
        section.ready::before { display:none }
        iframe { position:relative; display:block; max-width:100%; border:0; margin:auto; opacity:0; pointer-events:none }
        .ready iframe { opacity:1; pointer-events:auto }
      </style>
      <dialog aria-labelledby="title">
        <button aria-label="Закрыть">×</button>
        <div class="pitch" id="title">${pitch}</div>
        <p>Разовый перевод на сайте ЮMoney. Данные карты мне не передаются.</p>
        <section><iframe title="Поддержка через ЮMoney" width="${width}" height="50"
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
        window.ym(99841001, 'reachGoal', name, { ui_version:'2026-v3', ...params, provider:'yoomoney', action:'show_widget' });
        if (name === 'open_support') testGoal('view','modal');
        if (name === 'donate_widget_loaded') testGoal('loaded','modal');
        if (name === 'donate_widget_interaction') testGoal('interaction','modal');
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
          window.ym(99841001, 'reachGoal', 'fund_report_interaction', { fund_report_v1:reportGroup, ...params });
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
  if (['author','project'].includes(preview)) showSupport();
})();
