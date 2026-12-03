/**
 * analyzer.js
 * Версия 2.0: Синхронизация дат и расширенная таблица
 */

const TikTokAnalyzer = {
  calendarDate(date, timezone = "UTC") {
    this.calendarFormatters ||= new Map();
    if (!this.calendarFormatters.has(timezone)) this.calendarFormatters.set(timezone, new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit",
    }));
    const parts = this.calendarFormatters.get(timezone).formatToParts(date);
    const part = (name) => Number(parts.find((p) => p.type === name).value);
    return new Date(Date.UTC(part("year"), part("month") - 1, part("day")));
  },

  // Preserve recorded views; estimate only missing calendar days. Four weeks
  // are required so a tiny archive cannot produce an enormous annual result.
  estimateViews(videos, year, timezone, coverage = []) {
    if (!videos.length) return { count: 0, multiplier: 1, days: 0, method: "none" };
    const dayMs = 86400000;
    const first = this.calendarDate(videos[0].date, timezone);
    const last = this.calendarDate(videos.at(-1).date, timezone);
    const ranges = coverage.length ? coverage.map(([start, end]) => [
      this.calendarDate(new Date(start), timezone), this.calendarDate(new Date(end), timezone),
    ]).filter(([start, end]) => start.getUTCFullYear() <= year && end.getUTCFullYear() >= year) : [[first, last]];
    const isCovered = (day) => ranges.some(([start, end]) => day >= +start && day <= +end);
    let days = 0;
    const observedDays = Array(7).fill(0);
    const counts = Array(7).fill(0);
    for (let d = +first; d <= +last; d += dayMs) {
      if (isCovered(d)) { observedDays[new Date(d).getUTCDay()]++; days++; }
    }
    for (const v of videos) counts[this.calendarDate(v.date, timezone).getUTCDay()]++;
    const currentYear = this.calendarDate(new Date(), timezone).getUTCFullYear();
    const end = year < currentYear ? new Date(Date.UTC(year, 11, 31)) : last;
    let count = videos.length;
    if (days >= 28 && videos.length >= 100) {
      for (let d = Date.UTC(year, 0, 1); d <= +end; d += dayMs) {
        if (isCovered(d)) continue;
        const weekday = new Date(d).getUTCDay();
        count += observedDays[weekday] ? counts[weekday] / observedDays[weekday] : videos.length / days;
      }
    }
    count = Math.round(count);
    return { count, multiplier: count / videos.length, days,
      targetDays: Math.round((end - Date.UTC(year, 0, 1)) / dayMs) + 1,
      method: count > videos.length ? "weekday" : "observed" };
  },
  // --- Вспомогательные функции ---

  parseDateString(dateString) {
    if (!dateString || typeof dateString !== "string" || dateString === "N/A")
      return null;
    const match = dateString.match(
      /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})(?:\s*UTC|Z)?$/
    );
    if (!match) return null;
    const [, year, month, day, hours, minutes, seconds] = match.map(Number);
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    const utcDate = new Date(
      Date.UTC(year, month - 1, day, hours, minutes, seconds)
    );
    return isNaN(utcDate.getTime()) || utcDate.getUTCMonth() !== month - 1 ||
      utcDate.getUTCDate() !== day || hours > 23 || minutes > 59 || seconds > 59 ? null : utcDate;
  },

  formatDate(dateInput, timezone, options = {}) {
    let dateObj;
    if (dateInput instanceof Date) dateObj = dateInput;
    else dateObj = this.parseDateString(dateInput);
    if (!dateObj || isNaN(dateObj.getTime())) return "N/A";
    const defaultOptions = {
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      timeZone: timezone,
      hour12: false,
    };
    try {
      return dateObj.toLocaleString("ru-RU", { ...defaultOptions, ...options });
    } catch (e) {
      return dateObj.toISOString().substring(0, 16);
    }
  },

  // --- АНАЛИЗАТОРЫ ---

  processProfile(profileSection) {
    const profileInfo = profileSection?.["Profile Info"]?.ProfileMap || {};
    // Ищем аватарку в разных полях
    const avatarUrl =
      profileInfo.avatarUrl ||
      profileInfo.profilePhoto ||
      profileInfo.headImgUrl ||
      null;

    return {
      tableData: {
        Никнейм: profileInfo.userName || "N/A",
        "Описание (Bio)": profileInfo.bioDescription || "-",
        Email: profileInfo.emailAddress || "-",
        Телефон: profileInfo.telephoneNumber || "-",
        "Дата рождения": profileInfo.birthDate || "-",
      },
      slideInfo: { userName: profileInfo.userName || "", avatarUrl },
    };
  },

  processWatchHistory(watchSection, year, timezone, coverage = []) {
    const videoList = watchSection?.VideoList || [];
    const yearVideos = [];
    const hourlyActivity = new Array(24).fill(0);
    const monthlyActivity = new Array(12).fill(0);

    let weekendVideos = 0;
    let nightVideos = 0;

    for (const v of videoList) {
      const date = this.parseDateString(v.Date);
      if (date && this.calendarDate(date, timezone).getUTCFullYear() === year) {
        yearVideos.push({ date, obj: v });

        // Статистика по часам и месяцам
        monthlyActivity[this.calendarDate(date, timezone).getUTCMonth()]++;
        try {
          const hourStr = date.toLocaleString("en-US", {
            hour: "numeric",
            hour12: false,
            timeZone: timezone,
          });
          const hour = parseInt(hourStr, 10) % 24;
          hourlyActivity[hour]++;
          if (hour >= 0 && hour < 5) nightVideos++;
          const day = this.calendarDate(date, timezone).getUTCDay();
          if (day === 0 || day === 6) weekendVideos++;
        } catch (e) {
          hourlyActivity[date.getUTCHours()]++;
        }
      }
    }

    yearVideos.sort((a, b) => a.date - b.date);

    // --- Расчет дат и диапазонов ---
    const count = yearVideos.length;
    let dateRangeString = `${year} год`;
    let daysSpan = 365;
    let startDate = null;
    let endDate = null;
    let isPartial = false;

    if (count > 0) {
      startDate = yearVideos[0].date;
      endDate = yearVideos[count - 1].date;

      const diffTime = this.calendarDate(endDate, timezone) - this.calendarDate(startDate, timezone);
      const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24)) + 1;
      daysSpan = diffDays > 0 ? diffDays : 1;

      if (daysSpan < 300) {
        isPartial = true;
        const opts = { month: "long", day: "numeric" };
        dateRangeString = `${this.formatDate(
          startDate,
          timezone,
          opts
        )} - ${this.formatDate(endDate, timezone, opts)} (${daysSpan} дн.)`;
      }
    }

    // --- Базовые Метрики (ФАКТ) ---
    const avgWatchTimeSec = 15;
    const totalMinutes = Math.round((count * avgWatchTimeSec) / 60);
    const totalHours = Math.round(totalMinutes / 60);
    const dailyAvg = (count * avgWatchTimeSec / 3600 / daysSpan).toFixed(1);

    // --- Сессии (ФАКТ) ---
    let realSessions = 0;
    let longestSession = 0;
    let currentSessionVideos = 0;
    if (count > 0) {
      realSessions = 1;
      currentSessionVideos = 1;
      for (let i = 1; i < count; i++) {
        const diff =
          (yearVideos[i].date - yearVideos[i - 1].date) / (1000 * 60);
        if (diff > 30) {
          longestSession = Math.max(
            longestSession,
            (currentSessionVideos * avgWatchTimeSec) / 60
          );
          realSessions++;
          currentSessionVideos = 1;
        } else {
          currentSessionVideos++;
        }
      }
      longestSession = Math.max(
        longestSession,
        (currentSessionVideos * avgWatchTimeSec) / 60
      );
    }

    // --- АВТО-ПРОГНОЗ (Extrapolation) ---
    // Если данных мало, умножаем их до года
    let finalHours = totalHours;
    let finalVideos = count;
    let finalSessions = realSessions;

    const estimate = this.estimateViews(yearVideos, year, timezone, coverage);
    finalVideos = estimate.count;
    finalHours = Math.round(finalVideos * avgWatchTimeSec / 3600);
    finalSessions = Math.round(realSessions * estimate.multiplier);
    // -------------------------------------

    const days = [
      "Воскресенье",
      "Понедельник",
      "Вторник",
      "Среда",
      "Четверг",
      "Пятница",
      "Суббота",
    ];
    const dayCounts = new Array(7).fill(0);
    yearVideos.forEach((v) => dayCounts[this.calendarDate(v.date, timezone).getUTCDay()]++);
    const favDay =
      count > 0 ? days[dayCounts.indexOf(Math.max(...dayCounts))] : "-";

    return {
      tableData: {
        "Видео в истории": count.toLocaleString(),
        "Время за период истории": `${totalHours} часов (${totalMinutes.toLocaleString()} мин)`,
        "Период данных": isPartial ? `⚠️ ${dateRangeString}` : dateRangeString,
        "Среднее время в день": `${dailyAvg} часа`,
        "Количество сессий": realSessions.toLocaleString(),
        "Самая долгая сессия": `~${Math.round(longestSession)} мин`,
        "Любимый день недели": favDay,
        "Ночная активность (00-05)": `${
          count > 0 ? Math.round((nightVideos / count) * 100) : 0
        }%`,
        "Активность в выходные": `${
          count > 0 ? Math.round((weekendVideos / count) * 100) : 0
        }%`,
        // Добавляем строку прогноза в таблицу для ясности
        "Итоги года": `${finalHours} часов / ${finalVideos.toLocaleString()} видео`,
      },
      slideInfo: {
        // ОТДАЕМ УЖЕ ПРОГНОЗНЫЕ ДАННЫЕ В СЛАЙДЫ
        totalWatchTimeHours: finalHours, // Прогноз
        videoCount: finalVideos, // Прогноз
        watchSessions: finalSessions, // Прогноз

        // Оригинальные данные (если понадобятся)
        realHours: totalHours,
        realVideoCount: count,
        estimation: estimate,

        averageSessionLength:
          realSessions > 0 ? Math.round(totalMinutes / realSessions) : 0,
        mostActiveWeekday: count > 0 ? favDay.substring(0, 3) : "-",
        hourlyActivity: hourlyActivity,
        monthlyActivity: monthlyActivity,
        nightPercentage:
          count > 0 ? Math.round((nightVideos / count) * 100) : 0,
        weekendRatio: count > 0 ? Math.round((weekendVideos / count) * 100) : 0,
        dailyAverage: dailyAvg,
        dateRange: dateRangeString,
        isPartialData: isPartial,
        realStartDate: startDate,
        realEndDate: endDate,
      },
    };
  },

  processLikes(likeSection, year, dateLimit, timezone = "UTC") {
    const list = likeSection?.ItemFavoriteList || [];
    let totalCount = 0;
    let matchedCount = 0;

    // Объявляем переменные для дат
    let firstLike = null;
    let lastLike = null;

    // Запускаем цикл
    list.forEach((item) => {
      const d = this.parseDateString(item.date);

      // Если дата валидна и год совпадает
      if (d && this.calendarDate(d, timezone).getUTCFullYear() === year) {
        totalCount++;

        // Ищем первый и последний лайк
        if (!firstLike || d < firstLike) firstLike = d;
        if (!lastLike || d > lastLike) lastLike = d;

        // Считаем лайки внутри периода просмотров (для процента щедрости)
        if (dateLimit.start && dateLimit.end) {
          if (d >= dateLimit.start && d <= dateLimit.end) {
            matchedCount++;
          }
        } else {
          matchedCount++;
        }
      }
    });

    return {
      tableData: {
        "Лайков за год (Всего)": totalCount.toLocaleString(),
        "Лайков в период просмотра": dateLimit.start
          ? `${matchedCount.toLocaleString()} (для %)`
          : "-",
        "Первый лайк": firstLike ? this.formatDate(firstLike, timezone) : "-",
        "Последний лайк": lastLike ? this.formatDate(lastLike, timezone) : "-",
      },
      slideInfo: {
        likeCount: totalCount,
        matchedLikeCount: matchedCount,
      },
    };
  },

  processComments(commentSection, year, timezone = "UTC") {
    const list = commentSection?.Comments?.CommentsList || [];
    let count = 0;
    let totalChars = 0;
    const emojiCounts = {};

    list.forEach((c) => {
      const d = this.parseDateString(c.date);
      if (d && this.calendarDate(d, timezone).getUTCFullYear() === year) {
        count++;
        const txt = c.comment || "";

        totalChars += [...txt].length;

        const emojiRegex =
          /([\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{1F700}-\u{1F77F}\u{1F780}-\u{1F7FF}\u{1F800}-\u{1F8FF}\u{1F900}-\u{1F9FF}\u{1FA70}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}])/gu;
        const matches = txt.match(emojiRegex);
        if (matches)
          matches.forEach((e) => (emojiCounts[e] = (emojiCounts[e] || 0) + 1));
      }
    });

    const sortedEmojis = Object.entries(emojiCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map((e) => ({ char: e[0], count: e[1] }));

    const topEmojiString = sortedEmojis.map((e) => e.char).join(" ");

    return {
      tableData: {
        "Всего комментариев": count.toLocaleString(),
        "Средняя длина":
          count > 0 ? `${Math.round(totalChars / count)} симв.` : "0",
        "Топ эмодзи": topEmojiString || "-",
      },
      slideInfo: {
        commentCount: count,
        avgCommentLen: count > 0 ? Math.round(totalChars / count) : 0,
        mostUsedEmoji: sortedEmojis[0]?.char,
        topEmojis: sortedEmojis,
      },
    };
  },

  processShares(shareSection, year, timezone = "UTC") {
    const list = shareSection?.ShareHistoryList || [];
    let count = 0;
    list.forEach((item) => {
      const d = this.parseDateString(item.Date);
      if (d && this.calendarDate(d, timezone).getUTCFullYear() === year) count++;
    });
    return {
      tableData: { "Репостов за год": count.toLocaleString() },
      slideInfo: { shareCount: count },
    };
  },

  processLive(liveSection, year, timezone = "UTC") {
    const map = liveSection?.["Watch Live History"]?.WatchLiveMap || {};
    let count = 0;
    Object.values(map).forEach((item) => {
      const d = this.parseDateString(item.WatchTime);
      if (d && this.calendarDate(d, timezone).getUTCFullYear() === year) count++;
    });
    return {
      tableData: { "Live трансляций": count.toLocaleString() },
      slideInfo: { liveCount: count },
    };
  },

  getPersona(stats) {
    // ... (Тут твоя функция getPersonaDetails из script.js,
    // но лучше ее оставить в script.js или перенести сюда.
    // Пока оставим простую заглушку для совместимости, если script.js использует свою)
    return "User";
  },

  /** ГЛАВНАЯ ФУНКЦИЯ ЗАПУСКА */
  runAnalysis(data, year, timezone) {
    const validation = this.validateData(data);
    if (!validation.valid) throw new Error(validation.error);

    const results = { year };
    const activity = data["Your Activity"] || data.Activity || {};

    // 1. Сначала считаем Просмотры, чтобы получить Диапазон Дат
    results.watchHistory = this.processWatchHistory(
      activity["Watch History"],
      year,
      timezone, data._watchCoverage || []
    );

    // Достаем даты
    const dateLimit = {
      start: results.watchHistory.slideInfo.realStartDate,
      end: results.watchHistory.slideInfo.realEndDate,
    };

    // 2. Считаем остальное, передавая лимит
    results.profile = this.processProfile(data.Profile || data["Profile And Settings"]);
    results.likes = this.processLikes(
      data["Likes and Favorites"]?.["Like List"] || activity["Like List"],
      year,
      dateLimit, timezone
    );
    results.comments = this.processComments(data.Comment, year, timezone);
    results.shares = this.processShares(
      activity["Share History"],
      year, timezone
    );
    results.live = this.processLive(data["TikTok Live"] || data["Tiktok Live"], year, timezone);
    const extraLists = [activity.Searches?.SearchList, data['Likes and Favorites']?.['Favorite Videos']?.FavoriteVideoList];
    const hasExtraActivity = extraLists.some((list) => (list || []).some((item) => {
      const date = this.parseDateString(item.Date || item.date);
      return date && this.calendarDate(date, timezone).getUTCFullYear() === year;
    }));
    if (!hasExtraActivity && !results.watchHistory.slideInfo.realVideoCount && !results.likes.slideInfo.likeCount &&
        !results.comments.slideInfo.commentCount && !results.shares.slideInfo.shareCount && !results.live.slideInfo.liveCount) {
      throw new Error(`В архиве нет активности за ${year} год. Выберите другой год или проверьте выбранные разделы выгрузки.`);
    }

    return results;
  },

  validateData(data) {
    if (!data || typeof data !== "object")
      return { valid: false, error: "Файл пуст" };
    if (!data["Your Activity"] && !data["Activity"])
      return { valid: false, error: "Неверный формат JSON" };
    return { valid: true };
  },

  getFunPhrases(stats) {
    const hours = stats.watchHistory?.slideInfo?.totalWatchTimeHours || 0;
    const videos = stats.watchHistory?.slideInfo?.videoCount || 0;
    const likes = stats.likes?.slideInfo?.likeCount || 0;
    const days = (hours / 24).toFixed(1);

    // 1. ВРЕМЯ (Time Phrases)
    let timePhrase = "";
    if (hours < 20) {
      timePhrase = "У тебя железная сила воли. Или просто нет интернета? 🤔";
    } else if (hours < 100) {
      timePhrase = `Это ${days} дней. Здоровая доза дофамина, ничего лишнего.`;
    } else if (hours < 300) {
      timePhrase = `Это ${days} дней. Как посмотреть все сезоны 'Игры престолов' 4 раза.`;
    } else if (hours < 800) {
      timePhrase = `Потрачено ${days} дней. Это больше, чем средний отпуск за год 🏖️`;
    } else {
      timePhrase = `Это ${days} дней твоей жизни. Можно было выучить китайский, но мемы важнее 💀`;
    }

    // 2. ВИДЕО (Video Phrases)
    let videoPhrase = "";
    if (videos < 1000) {
      videoPhrase =
        "Ты только разогреваешься. Лента ещё не знает твоих вкусов.";
    } else if (videos < 5000) {
      videoPhrase = "Ты в курсе всех трендов, но не тонешь в них.";
    } else if (videos < 15000) {
      videoPhrase = "Твой большой палец — настоящий атлет 🏋️‍♂️";
    } else if (videos < 40000) {
      videoPhrase =
        "Ты видел больше видео, чем в ТикТоке есть пользователей (шутка).";
    } else {
      videoPhrase = "Алгоритм TikTok: “Мы сдаёмся, ты посмотрел всё.” 🏳️";
    }

    // 3. ЛАЙКИ (Like Phrases)
    let likePhrase = "";
    if (likes < 500) {
      likePhrase = "Ты суровый критик. Лайк от тебя нужно заслужить 🧐";
    } else if (likes < 3000) {
      // (Как раз для твоих 1.5к)
      likePhrase =
        "У тебя отличный вкус. Лайкаешь только качественный контент 👌";
    } else if (likes < 10000) {
      likePhrase = "Ты поддерживаешь авторов, не жалея сердечек ❤️";
    } else if (likes < 30000) {
      likePhrase = "Ты раздаешь лайки как бесплатный Wi-Fi 📡";
    } else {
      likePhrase = "Твой палец — это пулемет любви 💖";
    }

    return { timePhrase, videoPhrase, likePhrase };
  },
};
