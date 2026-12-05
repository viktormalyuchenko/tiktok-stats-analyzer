/* Platform-independent story model and renderer, shared by playback and PNG export. */
const ReportView = (() => {
  const number = (n) => Number(n || 0).toLocaleString('ru-RU');
  const escape = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  const minutes = (n) => n >= 60 ? `${Math.floor(n / 60)} ч ${n % 60 ? `${n % 60} мин` : ''}`.trim() : `${n} мин`;
  const word = (n, forms) => forms[n % 100 >= 11 && n % 100 <= 14 ? 2 : n % 10 === 1 ? 0 : n % 10 >= 2 && n % 10 <= 4 ? 1 : 2];
  const date = (value, timezone) => new Date(value).toLocaleDateString('ru-RU', { timeZone: timezone, day: 'numeric', month: 'long' });
  const weekdays = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
  const months = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
  function build(report, options = {}) {
    const { stats, details: d, type, timezone, year } = report;
    const w = stats.watchHistory.slideInfo;
    const name = options.hideName ? 'Мой год' : (stats.profile.slideInfo.userName || 'Твой год');
    const likes = stats.likes.slideInfo.likeCount;
    const matched = stats.likes.slideInfo.matchedLikeCount;
    const ratio = w.realVideoCount ? Math.round(matched / w.realVideoCount * 100) : 0;
    const peakMonth = w.monthlyActivity.indexOf(Math.max(...w.monthlyActivity));
    const slides = [{ id: 'hello', theme: 'violet', title: `Твой ${year} в ${report.platformName}`, value: options.hideName ? 'Это был твой год.' : `${name}, это было мощно.`, label: 'Все твои «ещё одно видео» собрались здесь.', joke: 'У большого пальца тоже должен быть свой годовой отчёт.', kind: 'intro' }];
    if (w.realVideoCount) {
      slides.push({ id: 'views', theme: 'lime', title: 'Лента не заканчивалась. Ты тоже.', value: number(w.videoCount), label: 'видео в твоих итогах', chips: [`${number(Math.round(w.realVideoCount / Math.max(1, w.estimation.days)))} видео в день`, `${number(w.realVideoCount)} в истории`], joke: `${number(w.videoCount)} видео. Где-то на ${number(Math.max(1, Math.round(w.videoCount * .37)))}-м ты уже забыл, зачем открыл приложение.` });
      slides.push({ id: 'time', theme: 'peach', title: 'Время пролетело незаметно', value: `${number(w.totalWatchTimeHours)} ч`, label: 'в компании твоей ленты', tiles: [{ label: 'целых дней', value: (w.totalWatchTimeHours / 24).toFixed(1) }, { label: 'минут в день', value: Math.round(w.realVideoCount * 0.25 / Math.max(1, w.estimation.days)) }, { label: 'заходов', value: number(w.watchSessions) }], joke: w.totalWatchTimeHours >= 100 ? `${number(w.totalWatchTimeHours)} часов. Фраза «мне некогда» получила неожиданный контекст.` : `${number(w.totalWatchTimeHours)} часов. Это ${Math.round(w.totalWatchTimeHours / 2)} двухчасовых фильмов — только сюжет менялся каждые 15 секунд.` });
    }
    if (d.longestSession) slides.push({ id: 'session', theme: 'violet', title: 'Твой рекордный заход', value: minutes(d.longestSession.minutes), label: `${d.longestSession.weekday} · ${date(d.longestSession.start, timezone)} ${year}`, chips: [`▶ ${number(d.longestSession.count)} видео`, `♥ ${d.longestSession.likes} лайков внутри захода`], joke: d.longestSession.minutes >= 60 ? `${minutes(d.longestSession.minutes)} в одном заходе. Кнопка «выйти» всё это время была на месте.` : `${d.longestSession.minutes} минут. Начиналось всё, конечно, с одного видео.` });
    if (d.latestNight) slides.push({ id: 'night', theme: 'night', title: 'Когда весь город уже спал', value: d.latestNight.time, label: date(d.latestNight.date, timezone), chips: [`${d.nightDays} ${word(d.nightDays, ['ночь', 'ночи', 'ночей'])} в ленте`, `${w.nightPercentage}% просмотров с 00:00 до 05:00`], joke: d.latestNight.minutes >= 180 ? `${d.latestNight.time}. Это уже не «поздно лёг», это «рано начал следующий день».` : `${d.latestNight.time}. Будильник утром будет рад узнать, что видео было очень важным.` });
    if (w.realVideoCount) {
      const weekday = d.weekdayCounts.indexOf(Math.max(...d.weekdayCounts));
      slides.push({ id: 'week', theme: 'cream', title: 'У твоей недели есть любимый день', value: ['Воскресенье', 'Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота'][weekday], label: 'в этот день лента особенно притягивает', bars: [1, 2, 3, 4, 5, 6, 0].map((i) => ({ label: weekdays[i], value: d.weekdayCounts[i] })), chips: [`${d.longestStreak} дней подряд с TikTok`], joke: d.longestStreak >= 7 ? `${d.longestStreak} дней подряд. Даже у сериалов бывают выходные.` : 'В расписании этого дня кто-то явно забронировал время для ленты.' });
      slides.push({ id: 'month', theme: 'sky', title: 'Месяц, который забрал твоё внимание', value: months[peakMonth], label: `${number(w.monthlyActivity[peakMonth])} видео в истории`, bars: w.monthlyActivity.map((value, i) => ({ label: months[i].slice(0, 3), value })), joke: `${months[peakMonth]}: ${number(w.monthlyActivity[peakMonth])} видео. Остальные месяцы попросили не сравнивать.` });
      if (d.peakDay) slides.push({ id: 'day', theme: 'coral', title: 'Тот самый день', value: number(d.peakDay[1]), label: `видео за ${date(d.peakDay[0], 'UTC')}`, chips: ['Твой личный рекорд просмотров за день'], joke: `${number(d.peakDay[1])} видео за день. Большой палец просит записать это в трудовую.` });
    }
    if (likes) slides.push({ id: 'likes', theme: 'coral', title: 'Сердечки выдавались по делу', value: number(likes), label: 'лайков за этот год', chips: [w.realVideoCount ? `${ratio}% просмотров с лайком` : '', d.peakLikes ? `${d.peakLikes[1]} за ${date(d.peakLikes[0], 'UTC')}` : ''].filter(Boolean), joke: ratio >= 15 ? `${ratio}% просмотров с лайком. Ты не зритель, ты отдел поддержки авторов.` : ratio > 0 ? `${ratio}% просмотров с лайком. Сердечко надо заслужить, просто красивого лица мало.` : `${number(likes)} лайков. Сердечки раздавались вручную, с контролем качества.` });
    if (stats.comments.slideInfo.commentCount) slides.push({ id: 'comments', theme: 'night', title: 'Тебе было что сказать', value: number(stats.comments.slideInfo.commentCount), label: 'комментариев за год', chips: stats.comments.slideInfo.mostUsedEmoji ? [`Твой эмодзи: ${stats.comments.slideInfo.mostUsedEmoji}`] : [], joke: d.comments[0]?.count > 1 ? `«${d.comments[0].text.slice(0, 65)}» — ${d.comments[0].count} раз. Фирменную реплику надо продвигать.` : `${stats.comments.slideInfo.commentCount} комментариев. Иногда видео заканчивалось, а твоё мнение — нет.` });
    const searches = d.searches.filter((x) => !(options.hiddenSearches || new Set()).has(x.text)).slice(0, 5);
    if (searches.length) slides.push({ id: 'search', theme: 'sky', title: 'Вот что занимало твои мысли', value: 'В поисках интересного', label: `${number(d.searchCount)} поисковых запросов за год`, list: searches, joke: searches[0].count >= 3 ? `«${searches[0].text.slice(0, 55)}» — ${searches[0].count} раз. Очень надеемся, что ты всё-таки нашёл.` : 'История поиска выглядит как список внезапных мыслей в два часа ночи.' });
    if (d.bestie) slides.push({ id: 'bestie', theme: 'peach', title: 'Твой напарник по ленте', value: options.hideName ? 'Тот самый человек' : `@${d.bestie.name}`, label: `${number(d.bestie.count)} сообщений за ${year} год`, tiles: [
      { label: 'сообщений от тебя', value: number(d.bestie.sent) }, { label: 'в ответ', value: number(d.bestie.received) },
    ], chips: [`▶ ${d.bestie.videosSent} видео отправлено`, `▶ ${d.bestie.videosReceived} получено`], joke: d.bestie.count >= 50 ? 'Этот диалог уже можно считать совместной подпиской на мемы.' : 'Для дружбы не нужен повод. Смешное видео — вполне достаточно.' });
    if (d.favorites || stats.shares.slideInfo.shareCount || stats.live.slideInfo.liveCount) slides.push({ id: 'extras', theme: 'lime', title: 'Маленькие детали большого года', value: 'Осталось в закладках', tiles: [
      { label: 'в избранном за год', value: number(d.favorites) }, { label: 'репостов', value: number(stats.shares.slideInfo.shareCount) }, { label: 'эфиров', value: number(stats.live.slideInfo.liveCount) },
    ].filter((x) => x.value !== '0'), label: d.shareMethods[0] ? `Чаще делился через ${d.shareMethods[0].text}` : '', joke: 'Сохранить на потом — тоже форма оптимизма.' });
    slides.push({ id: 'type', theme: 'violet', title: 'Твой стиль в ленте', value: type.title, label: type.description, traits: type.traits, joke: 'Это твои привычки. И у них появился красивый титул.' });
    slides.push({ id: 'summary', theme: 'night', title: `${year} · ${report.platformName}`, value: type.title, label: 'Мой год в ленте', tiles: [
      ...(w.realVideoCount ? [{ label: 'видео', value: number(w.videoCount) }, { label: 'часов', value: number(w.totalWatchTimeHours) }] : []),
      { label: 'лайков', value: number(likes) }, { label: 'комментариев', value: number(stats.comments.slideInfo.commentCount) },
      ...(d.longestSession ? [{ label: 'рекордный заход', value: minutes(d.longestSession.minutes) }] : []),
      { label: 'дней подряд', value: d.longestStreak },
    ], joke: 'Теперь твоя очередь. Покажи друзьям свой год.', kind: 'summary' });
    const counters = {
      views: { value: w.videoCount }, time: { value: w.totalWatchTimeHours, suffix: ' ч' },
      session: { value: d.longestSession?.minutes, format: 'minutes' },
      day: { value: d.peakDay?.[1] }, likes: { value: likes }, comments: { value: stats.comments.slideInfo.commentCount },
    };
    const timeSlide = slides.find((slide) => slide.id === 'time');
    if (timeSlide) timeSlide.chips = [`Как ${Math.round(w.totalWatchTimeHours / 2)} фильмов по два часа`];
    const daySlide = slides.find((slide) => slide.id === 'day');
    if (daySlide) daySlide.chips.push(`В ${Math.max(1, Math.round(d.peakDay[1] / Math.max(1, w.realVideoCount / Math.max(1, w.estimation.days))))} раз больше твоего среднего дня`);
    const commentsSlide = slides.find((slide) => slide.id === 'comments');
    if (commentsSlide) commentsSlide.chips.push(`${stats.comments.slideInfo.avgCommentLen} символов — средняя реплика`);
    const backgrounds = {
      night: { type: 'float', items: ['🌙', '✨', '💤', '⭐', '🌜'] },
      likes: { type: 'float', items: ['♥', '💗', '💖', '💕', '🧡'] },
      bestie: { type: 'float', items: ['🫶', '🤝', '💬', '😂', '💛'] },
      comments: { type: 'ticker', items: d.comments.slice(0, 16).map((item) => item.text) },
      search: { type: 'ticker', items: d.searches.filter((item) => !(options.hiddenSearches || new Set()).has(item.text)).slice(0, 20).map((item) => item.text) },
    };
    const shareContext = { views: w.estimation.multiplier > 1 ? `Прогноз на ${year} по ${w.estimation.days} дням истории` : `Видео из выгрузки за ${year} год`, time: 'Оценка: 15 секунд на видео; не экранное время', session: 'Заход по истории просмотров; длительность приблизительная', night: 'По времени просмотров в выгрузке', week: 'Распределение просмотров из выгрузки', month: 'Просмотры по месяцам в доступной истории', type: 'Развлекательный тип по твоей активности', summary: w.estimation.multiplier > 1 ? 'Просмотры — прогноз по доступной истории; часы — оценка' : 'По выгрузке TikTok · часы рассчитаны приблизительно' };
    return slides.map((slide) => ({ ...slide, shareContext: shareContext[slide.id] || `По данным твоей выгрузки TikTok за ${year} год`, background: backgrounds[slide.id], counter: counters[slide.id], name: options.hideName ? '' : name, year, platformName: report.platformName }));
  }
  function backdrop(background) {
    if (!background?.items?.length) return '';
    if (background.type === 'float') return `<div class="story-backdrop floating-emojis" aria-hidden="true">${Array.from({ length: 18 }, (_, index) => `<i style="--x:${(index * 37 + 3) % 100}%;--y:${(index * 29 + 8) % 100}%;--flight:${12 + index % 7}s;--delay:-${index * 1.7}s;--size:${22 + index % 4 * 9}px">${escape(background.items[index % background.items.length])}</i>`).join('')}</div>`;
    const words = background.items.map((item) => item.slice(0, 100));
    return `<div class="story-backdrop text-tickers" aria-hidden="true">${Array.from({ length: 9 }, (_, row) => {
      const sequence = words.slice(row % words.length).concat(words.slice(0, row % words.length));
      const line = Array.from({ length: 2 }, () => sequence.map((text) => `<span>${escape(text)}</span>`).join('')).join('');
      return `<div class="ticker-row" style="--row:${row};--ticker-speed:${55 + row * 4}s"><div>${line}</div></div>`;
    }).join('')}</div>`;
  }
  function card(slide) {
    const chips = (slide.chips || []).map((text) => `<span class="sticker">${escape(text)}</span>`).join('');
    const max = Math.max(1, ...(slide.bars || []).map((bar) => bar.value));
    return `<article class="story-card theme-${slide.theme} ${slide.kind || ''}" data-slide="${escape(slide.id)}">${backdrop(slide.background)}
      <div class="story-decoration" aria-hidden="true"><span>✦</span><span>✳</span><span>✦</span><span>↗</span></div>
      <header class="card-top"><span>${escape(slide.name)}</span><span>${slide.year} · ${escape(slide.platformName)}</span></header>
      <div class="card-main"><p class="eyebrow">${escape(slide.title)}</p><h2 class="story-value">${escape(slide.value)}</h2>
        ${slide.label ? `<p class="story-label">${escape(slide.label)}</p>` : ''}
        ${slide.bars ? `<div class="story-bars">${slide.bars.map((bar) => `<div><span>${escape(bar.label)}</span><i style="--bar:${bar.value / max * 100}%"><b>${number(bar.value)}</b></i></div>`).join('')}</div>` : ''}
        ${slide.list ? `<ol class="story-ranking">${slide.list.map((item) => `<li><span>${escape(item.text)}</span><b>×${item.count}</b></li>`).join('')}</ol>` : ''}
        ${slide.tiles ? `<div class="story-tiles">${slide.tiles.map((tile) => `<div><strong>${escape(tile.value)}</strong><span>${escape(tile.label)}</span></div>`).join('')}</div>` : ''}
        ${slide.traits ? `<div class="story-traits">${slide.traits.map((trait) => `<div><p><span>${escape(trait.left)}</span><span>${escape(trait.right)}</span></p><div class="trait-track"><i style="left:${Math.max(3, Math.min(97, trait.value))}%"></i></div></div>`).join('')}</div>` : ''}
        ${chips ? `<div class="story-stickers">${chips}</div>` : ''}
      </div><div class="card-bottom"><div class="story-joke"><span class="joke-avatar" aria-hidden="true">✦</span><small>TIKTOK VIKTOOR ГОВОРИТ</small><p>${escape(slide.joke)}</p></div><footer><span>ТВОИ ИТОГИ TIKTOK</span><b>tiktok.viktoor.ru ↗</b></footer></div>
    </article>`;
  }
  function shareCard(slide) {
    const titles = { hello: `Мой ${slide.year} в TikTok`, views: `Сколько видео я посмотрел в TikTok`, time: `Сколько времени у меня ушло на TikTok`, session: 'Мой рекордный заход в TikTok', night: 'Мой самый поздний скролл в TikTok', week: 'Мой любимый день для TikTok', month: 'Мой самый активный месяц в TikTok', day: 'Мой рекорд видео за один день', likes: `Мои лайки в TikTok за ${slide.year}`, comments: `Мои комментарии в TikTok за ${slide.year}`, search: `Что я искал в TikTok в ${slide.year}`, bestie: 'Мой напарник по переписке в TikTok', extras: `Что я сохранил и отправил в TikTok`, type: 'Мой тип в TikTok', summary: `Мои итоги TikTok · ${slide.year}` };
    const labels = { views: 'видео · оценка по моей истории', time: 'в ленте · приблизительный расчёт', week: 'чаще всего смотрел видео в этот день', type: slide.label, summary: 'Мой год в ленте' };
    const shared = { ...slide, title: titles[slide.id] || slide.title, label: labels[slide.id] || slide.label, background: null };
    if (slide.id === 'summary') shared.tiles = slide.tiles?.map(tile => ({ ...tile, label: tile.label === 'часов' ? 'часов · оценка' : tile.label }));
    if (slide.id === 'search') { shared.value = slide.label; shared.label = 'Мои частые поисковые запросы'; shared.list = slide.list?.slice(0, 3); }
    let html = card(shared).replace('class="story-card ', 'class="story-card share-card ');
    html = html.replace(/<div class="story-decoration"[\s\S]*?<\/div>/, '');
    html = html.replace(/<header class="card-top">[\s\S]*?<\/header>/, `<header class="card-top"><span>${escape(slide.name || 'Мои итоги TikTok')}</span><b>Итоги ${slide.year}</b></header>`);
    html = html.replace('<div class="card-bottom">', `<div class="share-context">${escape(slide.shareContext || '')}</div><div class="card-bottom">`);
    html = html.replace(/<footer>[\s\S]*?<\/footer>/, '<footer class="share-brand"><span>Создай свои итоги TikTok<strong>tiktok.viktoor.ru</strong></span><b aria-hidden="true">↗</b></footer>');
    return html;
  }
  return { build, card, shareCard, escape, number, minutes };
})();
