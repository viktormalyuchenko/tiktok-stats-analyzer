/* Platform adapters own export formats. UI consumes the same report model.
 * Add Instagram here once a real export is available; do not guess its schema.
 */
const DataProviders = (() => {
  const analyzer = () => TikTokAnalyzer;
  const dates = (list, key, year, timezone) => (Array.isArray(list) ? list : [])
    .map((item) => ({ item, date: analyzer().parseDateString(item[key]) }))
    .filter(({ date }) => date && analyzer().calendarDate(date, timezone).getUTCFullYear() === year)
    .sort((a, b) => a.date - b.date);
  const validText = (value) => typeof value === 'string' && /[\p{L}\p{N}\p{Extended_Pictographic}]/u.test(value) && !/^(n\/?a|none|null|undefined|-)$/i.test(value.trim());
  const ranking = (values) => {
    const counts = new Map();
    for (const value of values.filter(validText)) {
      const text = value.trim().replace(/\s+/g, ' ');
      const key = text.toLocaleLowerCase('ru');
      const entry = counts.get(key) || { text, count: 0 };
      entry.count++; counts.set(key, entry);
    }
    return [...counts.values()].sort((a, b) => b.count - a.count);
  };
  const tiktok = {
    id: 'tiktok', name: 'TikTok',
    matches: (data) => !!(data && typeof data === 'object' && (data['Your Activity'] || data.Activity)),
    normalize(data) {
      const activity = data['Your Activity'] || data.Activity;
      const watch = activity['Watch History']?.VideoList || [];
      const byYear = new Map();
      for (const item of watch) {
        const date = analyzer().parseDateString(item.Date);
        if (!date) continue;
        const year = date.getUTCFullYear();
        const range = byYear.get(year) || [+date, +date];
        range[0] = Math.min(range[0], +date); range[1] = Math.max(range[1], +date);
        byYear.set(year, range);
      }
      return {
        'Your Activity': activity,
        'Profile': data.Profile || data['Profile And Settings'],
        'Likes and Favorites': { ...(data['Likes and Favorites'] || {}),
          'Like List': data['Likes and Favorites']?.['Like List'] || activity['Like List'] },
        Comment: data.Comment,
        'Direct Message': data['Direct Message'],
        'TikTok Live': data['TikTok Live'] || data['Tiktok Live'],
        _watchCoverage: [...byYear.values()],
      };
    },
    analyze(data, year, timezone) {
      const stats = analyzer().runAnalysis(data, year, timezone);
      const watch = dates(data['Your Activity']['Watch History']?.VideoList, 'Date', year, timezone);
      const likes = dates(data['Likes and Favorites']['Like List']?.ItemFavoriteList, 'date', year, timezone);
      const searches = dates(data['Your Activity'].Searches?.SearchList, 'Date', year, timezone);
      const favorites = dates(data['Likes and Favorites']['Favorite Videos']?.FavoriteVideoList, 'Date', year, timezone);
      const comments = dates(data.Comment?.Comments?.CommentsList, 'date', year, timezone);
      const account = stats.profile.slideInfo.userName.replace(/^@/, '');
      const conversations = Object.entries(data['Direct Message']?.['Direct Messages']?.ChatHistory || {})
        .map(([key, messages]) => {
          const list = dates(messages, 'Date', year, timezone);
          const name = key.replace(/^Chat History with\s+/i, '').replace(/^@/, '').replace(/:\s*$/, '').trim();
          const sent = list.filter(({ item }) => String(item.From || '').replace(/^@/, '') === account);
          const videos = (items) => items.filter(({ item }) => /https?:\/\/[^\s]*tiktok\.com\//i.test(String(item.Content || ''))).length;
          return { name, count: list.length, sent: sent.length, received: list.length - sent.length,
            videosSent: videos(sent), videosReceived: videos(list) - videos(sent) };
        }).filter((chat) => chat.count && chat.name).sort((a, b) => b.count - a.count);
      const dayCounts = new Map(), weekdayCounts = Array(7).fill(0), nightDays = new Set();
      const hourFormatter = new Intl.DateTimeFormat('en-GB', { timeZone: timezone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
      let latestNight = null;
      for (const v of watch) {
        const day = +analyzer().calendarDate(v.date, timezone);
        dayCounts.set(day, (dayCounts.get(day) || 0) + 1);
        weekdayCounts[new Date(day).getUTCDay()]++;
        const [hour, minute] = hourFormatter.format(v.date).split(':').map(Number);
        if (hour < 5) {
          nightDays.add(day);
          if (!latestNight || hour * 60 + minute > latestNight.minutes) latestNight = { date: v.date, minutes: hour * 60 + minute, time: hourFormatter.format(v.date) };
        }
      }
      let streak = 0, longestStreak = 0, previousDay;
      for (const day of [...dayCounts.keys()].sort((a, b) => a - b)) {
        streak = day - previousDay === 86400000 ? streak + 1 : 1;
        longestStreak = Math.max(streak, longestStreak); previousDay = day;
      }
      const sessions = [];
      for (const v of watch) {
        const current = sessions.at(-1);
        if (!current || v.date - current.end > 30 * 60000) sessions.push({ start: v.date, end: v.date, count: 1 });
        else { current.end = v.date; current.count++; }
      }
      for (const s of sessions) s.minutes = Math.max(1, Math.round((s.end - s.start) / 60000 + 0.25));
      const longestSession = [...sessions].sort((a, b) => b.minutes - a.minutes)[0];
      if (longestSession) {
        longestSession.likes = likes.filter(({ date }) => date >= longestSession.start && date <= longestSession.end).length;
        longestSession.weekday = longestSession.start.toLocaleDateString('ru-RU', { timeZone: timezone, weekday: 'long' });
      }
      if (longestSession) stats.watchHistory.tableData['Самая долгая сессия'] = `${longestSession.minutes} мин`;
      const peakDay = [...dayCounts].sort((a, b) => b[1] - a[1])[0];
      const peakLikes = new Map();
      for (const like of likes) {
        const day = +analyzer().calendarDate(like.date, timezone);
        peakLikes.set(day, (peakLikes.get(day) || 0) + 1);
      }
      const secretCandidates = [];
      const videoInfo = (value) => {
        const url = String(value || '');
        const id = url.match(/^https?:\/\/(?:www\.|m\.)?(?:tiktok\.com\/(?:@[^/?#]+\/video\/|share\/video\/|video\/|v\/)|tiktokv\.com\/share\/video\/)(\d{15,22})(?:[/?#.]|$)/i)?.[1];
        return id ? { videoId: id, videoUrl: url.split(/[?#]/)[0].replace(/^http:/i, 'https:'), published: Number(BigInt(id) >> 32n) * 1000 } : null;
      };
      const viewed = watch.flatMap(v => { const video = videoInfo(v.item.Link); return video ? [{ ...video, date: v.date }] : []; });
      const dayLabel = date => date.toLocaleDateString('ru-RU', { timeZone: timezone, day: 'numeric', month: 'long' });
      if (longestSession) {
        const first = watch.find(v => +v.date === +longestSession.start);
        secretCandidates.push({ id: 'session-start', teaser: 'С чего начался твой рекорд?', title: `Твой скролл на ${longestSession.minutes >= 60 ? Math.floor(longestSession.minutes / 60) + ' ч' + (longestSession.minutes % 60 ? ' ' + longestSession.minutes % 60 + ' мин' : '') : longestSession.minutes + ' мин'} начался с одного видео`, text: `После него было ещё ${Math.max(0, longestSession.count - 1)} видео. Помнишь, зачем открыл TikTok?`, ...videoInfo(first?.item.Link) });
      }
      const datedVideos = viewed.filter(v => v.published >= Date.UTC(2016, 0, 1) && v.published <= +v.date);
      const oldest = [...datedVideos].sort((a,b) => a.published - b.published)[0];
      if (oldest) secretCandidates.push({ id: 'old-video', teaser: 'Что лента достала из прошлого?', title: 'Лента достала для тебя видео из прошлого', text: `Опубликовано ${new Date(oldest.published).toLocaleDateString('ru-RU', { timeZone: timezone, day: 'numeric', month: 'long', year: 'numeric' }).replace(/\.$/, '')}.`, videoId: oldest.videoId, videoUrl: oldest.videoUrl });
      const repeats = new Map();
      for (const v of viewed) {
        const entry = repeats.get(v.videoId) || { ...v, times: new Set() };
        entry.times.add(+v.date); repeats.set(v.videoId, entry);
      }
      const replay = [...repeats.values()].filter(v => v.times.size > 1).sort((a,b) => b.times.size - a.times.size)[0];
      if (replay) secretCandidates.push({ id: 'rewatched', teaser: 'К какому видео ты возвращался?', title: 'Одного раза было мало', text: `Этот ролик встречается в твоей истории ${replay.times.size} раз в разное время. Кажется, чем-то зацепил.`, videoId: replay.videoId, videoUrl: replay.videoUrl });
      const fastest = [...datedVideos].sort((a,b) => (+a.date - a.published) - (+b.date - b.published))[0];
      if (fastest && +fastest.date - fastest.published < 86400000) {
        const seconds = Math.floor((+fastest.date - fastest.published) / 1000);
        secretCandidates.push({ id: 'early-catch', teaser: 'Как быстро ты поймал свежий ролик?', title: 'Поймал совсем свежий ролик', text: `Ты посмотрел это видео через ${seconds < 60 ? seconds + ' сек' : seconds < 3600 ? Math.floor(seconds / 60) + ' мин' : Math.floor(seconds / 3600) + ' ч'} после публикации. Лента сработала быстро.`, videoId: fastest.videoId, videoUrl: fastest.videoUrl });
      }
      const nightSession = [...sessions].filter(s => Number(hourFormatter.format(s.start).slice(0, 2)) < 5).sort((a,b) => b.minutes - a.minutes)[0];
      if (nightSession) {
        const first = viewed.find(v => +v.date === +nightSession.start);
        if (first) secretCandidates.push({ id: 'night-start', teaser: 'С чего начался ночной скролл?', title: 'Эта ночь началась с одного видео', text: `${dayLabel(nightSession.start)}, ${hourFormatter.format(nightSession.start)}. После него было ещё ${Math.max(0, nightSession.count - 1)} видео.`, videoId: first.videoId, videoUrl: first.videoUrl });
      }
      const savedIds = new Set(favorites.map(v => videoInfo(v.item.Link)?.videoId).filter(Boolean));
      const saved = viewed.find(v => savedIds.has(v.videoId));
      if (saved) secretCandidates.push({ id: 'watched-saved', teaser: 'Что ты решил оставить на потом?', title: 'Посмотрел и забрал с собой', text: 'Этот ролик есть и в твоей истории просмотров, и в избранном. Тот самый план на «потом».', videoId: saved.videoId, videoUrl: saved.videoUrl });
      const bestie = conversations[0];
      if (bestie) {
        const messages = Object.entries(data['Direct Message']?.['Direct Messages']?.ChatHistory || {}).find(([key]) => key.replace(/^Chat History with\s+/i, '').replace(/^@/, '').replace(/:\s*$/, '').trim() === bestie.name)?.[1];
        const daily = new Map();
        for (const message of dates(messages, 'Date', year, timezone)) {
          const day = +analyzer().calendarDate(message.date, timezone);
          daily.set(day, (daily.get(day) || 0) + 1);
        }
        const peak = [...daily].sort((a,b) => b[1] - a[1])[0];
        if (peak && peak[1] > 1) secretCandidates.push({ id: 'bestie-day', teaser: 'Когда ваш чат было не остановить?', title: 'Ваш главный день в переписке', text: `${new Date(peak[0]).toLocaleDateString('ru-RU', { timeZone: 'UTC', day: 'numeric', month: 'long' })}: ${peak[1]} сообщений в чате с @${bestie.name}. Было что обсудить.` });
      }
      const repeatedSearch = ranking(searches.map(v => v.item.SearchTerm)).find(v => v.count > 1);
      if (repeatedSearch) secretCandidates.push({ id: 'repeated-search', teaser: 'К какому вопросу ты возвращался?', title: 'Этот вопрос тебя не отпускал', text: `«${repeatedSearch.text}» — ${repeatedSearch.count} раз в истории поиска. Одного ответа оказалось мало.` });
      // Backups keep three distinct findings when video candidates overlap.
      const dailyCounts = [...dayCounts].sort((a,b) => a[1] - b[1] || a[0] - b[0]);
      const quietDay = dailyCounts[0];
      if (quietDay) secretCandidates.push({ id: 'quiet-day', teaser: 'Когда хватило совсем немного ленты?', title: 'Самый короткий день с лентой', text: `${new Date(quietDay[0]).toLocaleDateString('ru-RU', { timeZone: 'UTC', day: 'numeric', month: 'long' })}: ${quietDay[1]} видео в истории. Иногда можно просто заглянуть.` });
      const watchedDays = [...dayCounts.keys()].sort((a,b) => a - b);
      let longestBreak = null;
      for (let i = 1; i < watchedDays.length; i++) {
        const days = Math.round((watchedDays[i] - watchedDays[i-1]) / 86400000) - 1;
        if (days > 0 && (!longestBreak || days > longestBreak.days)) longestBreak = { days, returned: watchedDays[i] };
      }
      if (longestBreak) secretCandidates.push({ id: 'longest-break', teaser: 'После какой паузы ты вернулся?', title: 'Лента умела ждать', text: `${longestBreak.days} дней без записанных просмотров, а ${new Date(longestBreak.returned).toLocaleDateString('ru-RU', { timeZone: 'UTC', day: 'numeric', month: 'long' })} ты снова появился в истории.` });
      if (watch.length) secretCandidates.push({ id: 'first-view', teaser: 'С чего начинается твоя история?', title: 'Первая отметка в твоей истории', text: `${dayLabel(watch[0].date)}, ${hourFormatter.format(watch[0].date)} — самый ранний просмотр за ${year} год в этом архиве.` });
      if (favorites.length) secretCandidates.push({ id: 'favorites', teaser: 'Сколько планов отложено на потом?', title: 'Запас для будущего тебя', text: `${favorites.length} видео в избранном за ${year} год. Было что оставить на потом.` });
      if (searches.length) secretCandidates.push({ id: 'search-variety', teaser: 'Насколько любопытным был твой поиск?', title: 'Ты задавал ленте направление', text: `${ranking(searches.map(v => v.item.SearchTerm)).length} разных запросов за ${year} год. У любопытства свой маршрут.` });
      secretCandidates.push(
        { id: 'conversation-count', teaser: 'Сколько чатов оставили след?', title: 'Лента была поводом поговорить', text: `${conversations.length} чатов с сообщениями за ${year} год в архиве. Не каждый просмотр остаётся только твоим.` },
        { id: 'saved-watch-count', teaser: 'Сколько находок осталось в избранном?', title: 'Твой след в избранном', text: `${favorites.length} сохранённых видео за ${year} год в этой выгрузке.` },
        { id: 'search-count', teaser: 'Как часто ты искал сам?', title: 'Твой след в поиске', text: `${searches.length} поисковых запросов за ${year} год в этой выгрузке.` }
      );
      const secretFacts = [], usedVideos = new Set();
      for (const fact of secretCandidates) {
        if (fact.videoId && usedVideos.has(fact.videoId)) continue;
        secretFacts.push(fact);
        if (fact.videoId) usedVideos.add(fact.videoId);
        if (secretFacts.length === 3) break;
      }
      const watchInfo = stats.watchHistory.slideInfo;
      const ratio = watch.length ? Math.min(100, stats.likes.slideInfo.matchedLikeCount / watch.length * 100) : 0;
      const averageSession = sessions.length ? sessions.reduce((sum, s) => sum + s.minutes, 0) / sessions.length : 0;
      const night = watchInfo.nightPercentage;
      const type = {
        title: watch.length ? `${night >= 25 ? 'Ночной' : 'Дневной'} ${ratio >= 10 ? 'вдохновитель' : stats.shares.slideInfo.shareCount >= 20 ? 'поставщик мемов' : 'наблюдатель'}` : 'Исследователь ленты',
        description: !watch.length ? 'Твои интересы оставляют след — даже без истории просмотров.' : night >= 25 ? 'У ленты нет режима сна. Кажется, у тебя тоже.' : 'Всё интересное успеваешь посмотреть до того, как город уснёт.',
        traits: !watch.length ? [] : [
          { left: 'Днём', right: 'Ночью', value: night },
          { left: 'Наблюдаешь', right: 'Ставишь лайки', value: Math.round(ratio) },
          { left: 'На минутку', right: 'Надолго', value: Math.min(100, Math.round(averageSession / 60 * 100)) },
          { left: 'Для себя', right: 'Для друзей', value: Math.min(100, Math.round(stats.shares.slideInfo.shareCount / Math.max(1, watch.length) * 1000)) },
        ],
      };
      const shareMethods = ranking((data['Your Activity']['Share History']?.ShareHistoryList || [])
        .filter((item) => { const date = analyzer().parseDateString(item.Date); return date && analyzer().calendarDate(date, timezone).getUTCFullYear() === year; }).map((item) => item.Method));
      return { platform: this.id, platformName: this.name, year, timezone, stats, type,
        details: { secretFacts: secretFacts.slice(0, 3), longestSession, peakDay, longestStreak, nightDays: nightDays.size, latestNight, weekdayCounts,
          bestie: conversations[0], conversationCount: conversations.length,
          searches: ranking(searches.map(({ item }) => item.SearchTerm)), searchCount: searches.length,
          comments: ranking(comments.map(({ item }) => item.comment)), favorites: favorites.length,
          peakLikes: [...peakLikes].sort((a, b) => b[1] - a[1])[0], shareMethods },
      };
    },
  };
  const providers = [tiktok];
  // Merge known export trees, deduplicate exact events, preserve repeated views
  // with distinct timestamps. Reject mixed accounts instead of mixing reports.
  function merge(dataSets) {
    const normalized = dataSets.map((data) => {
      const provider = providers.find((p) => p.matches(data));
      if (!provider) throw new Error('Формат не распознан. Сейчас поддерживаются JSON и ZIP из TikTok.');
      return { provider, data: provider.normalize(data) };
    });
    if (new Set(normalized.map((x) => x.provider.id)).size > 1) throw new Error('Выберите архивы одной платформы.');
    const accounts = normalized.map(({ data }) => data.Profile?.['Profile Info']?.ProfileMap?.userName).filter(Boolean);
    if (new Set(accounts).size > 1) throw new Error('В файлах разные аккаунты. Загрузите архивы одного аккаунта.');
    function combine(a, b, key = '') {
      if (a === undefined || a === null) return b;
      if (b === undefined || b === null) return a;
      if (Array.isArray(a) && Array.isArray(b)) {
        const map = new Map();
        for (const item of [...a, ...b]) {
          const date = item && typeof item === 'object' ? analyzer().parseDateString(item.Date || item.date) : null;
          const event = item?.Link || item?.link || item?.SearchTerm || item?.comment;
          const identity = date && event ? `${+date}|${event}` : JSON.stringify(item);
          map.set(identity, item);
        }
        return [...map.values()];
      }
      if (typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b)) {
        const out = { ...a }; for (const key of Object.keys(b)) out[key] = combine(a[key], b[key], key); return out;
      }
      return b;
    }
    return { provider: normalized[0].provider, data: normalized.reduce((out, x) => combine(out, x.data), {}) };
  }
  return { providers, merge };
})();
