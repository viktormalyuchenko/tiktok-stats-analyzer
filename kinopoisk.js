const cinemaCampaign = {
  // Activate only after both creatives are approved and registered.
  erid: { A: 'gdfg8798g7fd', B: 'fgh8794f69t98' },
  end: Date.parse('2027-02-01T00:00:00+03:00'),
  code: 'NRSFPTBU49',
  url: 'https://www.kinopoisk.ru/special/new/?type=cpa_kp_45_perf&utm_source=DI&utm_medium=paid_performance&utm_content=goal-KP&utm_campaign=MSCAMP-1257&promocode=NRSFPTBU49&clid=15675745'
};

function cinemaCard(group, hours, preview = false) {
  const card = document.createElement('section');
  card.className = 'kp-slot ym-hide-content';
  const count = Math.floor(hours / 2);
  const noun = ({one:'фильм', few:'фильма'})[new Intl.PluralRules('ru').select(count)] || 'фильмов';
  const creative = group === 'A'
    ? `<div class="kp-art"><img class="kp-wide" src="images/kp-600x90.png" width="600" height="90" alt="Кинопоиск · 45 дней бесплатно"><img class="kp-small" src="images/kp-300x250.png" width="300" height="250" alt="Кинопоиск и Яндекс Плюс. Новым пользователям 45 дней бесплатно. Если подписка закончилась больше месяца назад, 30 дней за 1 ₽."><b>${cinemaCampaign.code}</b></div>`
    : `<div class="kp-ticket">
        <div class="kp-screen${count >= 100 ? ' kp-long' : ''}">
          <span>≈ ${hours.toLocaleString('ru')} ч в TikTok</span>
          <strong>${count.toLocaleString('ru')} ${noun}</strong>
          <span>по два часа каждый</span>
          <svg viewBox="0 0 60 80" fill="currentColor" aria-hidden="true">
            <path d="M30 8 Q31 35 53 37 Q31 40 30 68 Q27 40 6 37 Q27 35 30 8"/>
            <path d="M9 0 Q10 10 18 12 Q10 13 9 24 Q8 13 0 12 Q8 10 9 0M48 52 Q49 64 59 66 Q49 68 48 80 Q47 68 37 66 Q47 64 48 52"/>
          </svg>
        </div>
        <div class="kp-stub">
          <span>Кинопоиск</span>
          <strong>45 дней бесплатно</strong>
          <small>для новых пользователей Плюса</small>
        </div>
      </div>`;
  card.innerHTML = `<a class="kp-link" target="_blank" rel="noopener noreferrer sponsored">${creative}
    <span class="kp-action"><b class="${group === 'A' ? 'kp-wide' : ''}">${cinemaCampaign.code}</b>Открыть предложение ↗</span></a>
    <div class="kp-meta"><span>18+ · Реклама · <a href="https://yandex.ru/company/contacts" target="_blank" rel="noopener">ООО «Яндекс»</a></span>
    <details class="kp-terms"><summary>Условия</summary>
      <div>Новым пользователям Плюса — 45 дней бесплатно. Если предыдущая подписка закончилась больше месяца назад — 30 дней за 1 ₽. Предложение до 31.01.2027.
      <br>ИНН 7736207543 · <a href="https://clck.ru/FMQND">Условия Плюса</a> · <a href="https://ya.cc/pk">Промокод</a> · <a href="https://clck.ru/3Mjzmh">Ограничения</a></div>
    </details></div>`;
  if (!preview) {
    const url = new URL(cinemaCampaign.url);
    url.searchParams.set('erid', cinemaCampaign.erid[group]);
    card.querySelector('.kp-link').href = url.href;
  }
  return card;
}

let stopCinema;
const cinemaLocal = ['localhost', '127.0.0.1'].includes(location.hostname);
const cinemaPreview = cinemaLocal && new URLSearchParams(location.search).get('kp');
if (['A','B'].includes(cinemaPreview)) {
  window.addEventListener('DOMContentLoaded', () => {
    demoReport();
    requestAnimationFrame(() => document.querySelector('.kp-slot')?.scrollIntoView({block:'center',behavior:'instant'}));
  });
}

function mountCinemaExperiment(anchor, hours, demo) {
  stopCinema?.();
  const local = cinemaLocal;
  const { erid, end } = cinemaCampaign;
  if (!anchor || (demo && !local) || !Number.isFinite(hours) || hours < 2 || Date.now() >= end ||
      (!local && (!erid.A || !erid.B || erid.A === erid.B))) return;
  const group = ['A','B'].includes(cinemaPreview) ? cinemaPreview : experimentGroup('kp_v1');
  const card = cinemaCard(group, hours, local);
  anchor.after(card);
  if (local) return;

  const link = card.querySelector('.kp-link');
  let seen = false;
  function track(action) {
    goal('kp_v1_' + group.toLowerCase() + '_' + action, { kp_v1: group });
  }
  function view() {
    if (seen) return;
    seen = true;
    track('view');
    stopCinema();
  }
  const observer = new IntersectionObserver(entries => {
    if (!document.hidden && !document.querySelector('dialog[open]') &&
        entries.some(e => e.intersectionRatio >= 0.5)) view();
  }, {threshold: 0.5});
  function refresh() {
    observer.disconnect();
    if (!document.hidden && !document.querySelector('dialog[open]')) observer.observe(link);
  }
  stopCinema = () => {
    observer.disconnect();
    document.removeEventListener('visibilitychange', refresh);
    document.removeEventListener('close', refresh, true);
  };
  document.addEventListener('visibilitychange', refresh);
  document.addEventListener('close', refresh, true);
  link.addEventListener('click', () => { view(); track('click'); });
  refresh();
}
