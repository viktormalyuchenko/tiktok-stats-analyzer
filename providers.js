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
        details: { longestSession, peakDay, longestStreak, nightDays: nightDays.size, latestNight, weekdayCounts,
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
