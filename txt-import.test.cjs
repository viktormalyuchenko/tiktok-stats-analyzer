const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const reader = vm.runInNewContext(['analyzer.js','txt-import.js'].map(f=>fs.readFileSync(f,'utf8')).join('\n') + '\nTikTokText', {TextDecoder});
const file = (name, body) => ({name:'TikTok/'+name+'.txt', async: async()=>Buffer.from(body)});
(async () => {
  const at = '2026-12-03 10:23:31';
  const data = await reader.read([
    file('Ваша активность/История просмотра','\uFEFFДата: '+at+' UTC\r\nСсылка: https://example.com/1\r\n'),
    file('Личные сообщения/Личные сообщения','>>> Chat History with test::\n'+at+' UTC test: hello'),
    file('Комментарии/Комментарии','Дата: '+at+' UTC\nКомментарий: первая\nвторая\nСтикер: нет'),
    file('Your Activity/Searches','Date: '+at+'\nSearch Term: sample'),
    {name:'Login.txt',async:()=>assert.fail('unrelated data read')}
  ]);
  assert.equal(data['Your Activity']['Watch History'].VideoList[0].Date,at);
  assert.equal(data['Your Activity'].Searches.SearchList[0].SearchTerm,'sample');
  assert.equal(data.Comment.Comments.CommentsList[0].comment,'первая\nвторая');
  assert.equal(data['Direct Message']['Direct Messages'].ChatHistory['Chat History with test:'][0].From,'test');
  await assert.rejects(reader.read([file('unknown','')]),/структура TXT/);
  await assert.rejects(reader.read([{name:'Your Activity/Watch History.txt',_data:{uncompressedSize:105000000}}]),/объём TXT/);
  console.log('TXT checks passed');
})();
