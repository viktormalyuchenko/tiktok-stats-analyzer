/* Only read supported activity files from an intact TikTok export. */
const TikTokText = (() => {
  const paths = new Map([
    ['ваша активность/история просмотра','watch'], ['your activity/watch history','watch'],
    ['ваша активность/поисковые запросы','search'], ['your activity/searches','search'],
    ['ваша активность/история репостов','share'], ['your activity/share history','share'],
    ['лайки и избранное/список лайков','likes'], ['likes and favorites/like list','likes'],
    ['лайки и избранное/избранные видео','favorites'], ['likes and favorites/favorite videos','favorites'],
    ['комментарии/комментарии','comments'], ['comment/comments','comments'],
    ['профиль и настройки/данные профиля','profile'], ['profile and settings/profile info','profile'],
    ['личные сообщения/личные сообщения','messages'], ['direct message/direct messages','messages'],
    ['трансляции в tiktok/история просмотра трансляций','live'], ['tiktok live/watch live history','live']
  ]);
  const key = name => paths.get(name.normalize('NFC').toLowerCase().split('/').slice(-2).join('/').replace(/\.txt$/, ''));
  function chats(text) {
    const history = {};
    let chat;
    for (const line of text.split('\n')) {
      const heading = line.match(/^>>>\s*Chat History with (.+?):+\s*$/i);
      if (heading) {
        chat = history['Chat History with ' + heading[1] + ':'] ??= [];
        continue;
      }
      const m = line.match(/^(\d{4}-\d\d-\d\d \d\d:\d\d:\d\d)(?: UTC)? (.+?):\s?(.*)$/);
      if (chat && m) chat.push({ Date:m[1], From:m[2], Content:m[3] });
    }
    return history;
  }
  function records(text, type) {
    const output = [];
    const chunks = text.split(/^(?:Дата и время|Дата|Date|Watch Time):[ \t]*(?=\d{4}-\d\d-\d\d )/m);
    for (let i = 1; i < chunks.length; i++) {
      const chunk = chunks[i];
      const Date = chunk.split('\n',1)[0].trim().replace(/ UTC$/, '');
      if (!TikTokAnalyzer.parseDateString(Date)) continue;
      const Link = chunk.match(/^(?:Ссылка|Link|Video Link):[ \t]*(.*)$/mi)?.[1].trim();
      if (type === 'comments') {
        const comment = chunk.match(/(?:^|\n)(?:Комментарий|Comment):[ \t]*([\s\S]*?)(?=\n(?:Стикер|Sticker|Ссылка на исходную публикацию|Link):|$)/i)?.[1]?.trim();
        output.push({date:Date, comment:comment || ''});
      } else if (type === 'search') {
        const SearchTerm = chunk.match(/^(?:Поисковый запрос|Search Term|SearchTerm):[ \t]*(.*)$/mi)?.[1].trim();
        if (SearchTerm) output.push({ Date, SearchTerm });
      } else if (type === 'share') {
        output.push({Date, Link, Method:chunk.match(/^(?:Метод|Method):[ \t]*(.*)$/mi)?.[1].trim()});
      } else if (type === 'live') output.push({ WatchTime:Date });
      else if (Link) output.push(type === 'likes' ? {date:Date,link:Link} : {Date,Link});
    }
    return output;
  }
  async function read(entries) {
    const data = {};
    let remaining = 100 * 1024 * 1024;
    for (const entry of entries) {
      if (!/\.txt$/i.test(entry.name)) continue;
      const type = key(entry.name);
      if (!type) continue;
      if (data[type]) throw new Error('Формат не распознан. Найдено несколько копий раздела.');
      if (entry._data?.uncompressedSize > remaining) throw new Error('Слишком большой объём TXT');
      const bytes = await entry.async('uint8array');
      remaining -= bytes.length;
      if (remaining < 0) throw new Error('Слишком большой объём TXT');
      const text = new TextDecoder().decode(bytes).replace(/\r\n?/g,'\n');
      if (type === 'messages') data.messages = chats(text);
      else if (type === 'profile') data.profile = text.match(/^(?:Имя пользователя|Username|User Name):[ \t]*(.*)$/mi)?.[1].trim().replace(/^@/,'');
      else data[type] = records(text,type);
    }
    if (!Object.keys(data).some(k => k !== 'profile')) throw new Error('Неизвестная структура TXT');
    return {
      Profile:{'Profile Info':{ProfileMap:{userName:data.profile || ''}}},
      'Your Activity':{'Watch History':{VideoList:data.watch || []}, Searches:{SearchList:data.search || []}, 'Share History':{ShareHistoryList:data.share || []}},
      'Likes and Favorites':{'Like List':{ItemFavoriteList:data.likes || []},'Favorite Videos':{FavoriteVideoList:data.favorites || []}},
      Comment:{Comments:{CommentsList:data.comments || []}},
      'Direct Message':{'Direct Messages':{ChatHistory:data.messages || {}}},
      'TikTok Live':{'Watch Live History':{WatchLiveMap:Object.fromEntries((data.live || []).map((row,i)=>[row.WatchTime+'-'+i,row]))}}
    };
  }
  return { read };
})();
