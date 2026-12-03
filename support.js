/* Shared support chooser; no payment credentials or personal analytics data. */
(() => {
  const cloudtips = 'https://pay.cloudtips.ru/p/fdadfe9d';
  const yoomoney = 'https://yoomoney.ru/quickpay/fundraise/button?billNumber=1LUE8M64OO6.261203&';
  const track = (name, params = {}) => {
    if (typeof window.ym === 'function') window.ym(99841001, 'reachGoal', name, { ui_version: '2026-v3', ...params });
  };
  document.addEventListener('DOMContentLoaded', () => {
    const dialog = document.createElement('dialog');
    dialog.id = 'supportDialog'; dialog.className = 'support-dialog';
    dialog.setAttribute('aria-labelledby', 'supportTitle');
    dialog.innerHTML = `<form method="dialog"><button class="dialog-close" aria-label="Закрыть поддержку">×</button></form><p class="eyebrow">СПАСИБО, ЧТО ТЫ ЗДЕСЬ</p><h2 id="supportTitle">Поддержать автора</h2><p>Понравились итоги? Помоги сервису встретить следующий год ☕</p><div class="support-methods"><button class="support-yoomoney" id="chooseYoomoney"><strong>ЮMoney</strong><span>Открыть кнопку перевода</span></button><div class="support-payment" id="yoomoneyPayment" hidden><p>Сумму выберешь на странице ЮMoney.</p><div id="yoomoneyButton"></div><p class="support-fallback">Кнопка не загрузилась? <a href="https://yoomoney.ru/to/410016256312437" target="_blank" rel="noopener noreferrer" data-support-provider="yoomoney">Открыть ЮMoney</a></p></div><a class="support-cloudtips" href="${cloudtips}" target="_blank" rel="noopener noreferrer" data-support-provider="cloudtips"><strong>CloudTips</strong><span>Другой способ поддержки</span></a></div><p class="support-note">Поддержка добровольная. Все итоги остаются бесплатными.</p>`;
    document.body.appendChild(dialog);
    let scrollBefore = 0, hadOverlay = false, startedOutside = false;
    const outside = (event) => {
      const r = dialog.getBoundingClientRect();
      return event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom;
    };
    dialog.addEventListener('pointerdown', (event) => { startedOutside = event.isPrimary && event.button === 0 && outside(event); });
    dialog.addEventListener('pointercancel', () => { startedOutside = false; });
    dialog.addEventListener('click', (event) => { if (startedOutside && outside(event)) dialog.close(); startedOutside = false; });
    dialog.addEventListener('close', () => {
      startedOutside = false;
      // Main app handles its own overlay scroll; articles use this standalone fallback.
      if (!document.getElementById('mainResults') && !hadOverlay && !document.querySelector('dialog[open]')) {
        document.documentElement.classList.remove('overlay-open'); document.body.classList.remove('overlay-open');
        window.scrollTo({ top: scrollBefore, behavior: 'instant' });
      }
    });
    document.getElementById('chooseYoomoney').onclick = () => {
      const host = document.getElementById('yoomoneyButton');
      if (!host.firstElementChild) {
        const frame = document.createElement('iframe'); frame.src = yoomoney; frame.width = '330'; frame.height = '50';
        frame.title = 'Поддержать автора через ЮMoney'; frame.setAttribute('frameborder', '0');
        frame.setAttribute('allowtransparency', 'true'); frame.setAttribute('scrolling', 'no');
        frame.referrerPolicy = 'no-referrer'; host.appendChild(frame);
      }
      document.getElementById('yoomoneyPayment').hidden = false;
      document.getElementById('chooseYoomoney').setAttribute('aria-expanded', 'true');
      track('support_method', { provider: 'yoomoney', action: 'show_button' });
    };
    document.addEventListener('click', (event) => {
      const link = event.target.closest('a'); if (!link) return;
      if (link.dataset.supportProvider) { track('support_method', { provider: link.dataset.supportProvider, action: 'open_provider' }); return; }
      if (link.href !== cloudtips) return;
      event.preventDefault();
      if (dialog.open) return;
      scrollBefore = window.scrollY; hadOverlay = document.documentElement.classList.contains('overlay-open');
      dialog.showModal();
      if (!document.getElementById('mainResults')) {
        document.documentElement.classList.add('overlay-open'); document.body.classList.add('overlay-open');
      }
      track('open_support');
    });
  });
})();
