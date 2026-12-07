const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');
const runtime = vm.runInNewContext(['analyzer.js', 'providers.js', 'report.js'].map((file) => fs.readFileSync(file, 'utf8')).join('\n') + '\n({analyzer: TikTokAnalyzer, providers: DataProviders, view: ReportView});', { Intl, Date, Map, Set });
const { analyzer, providers, view } = runtime;
const dataFor = (videos, likes = []) => ({
  'Your Activity': { 'Watch History': { VideoList: videos } },
  'Likes and Favorites': { 'Like List': { ItemFavoriteList: likes } },
});
const videosFor = (start, days, perDay) => Array.from({ length: days }, (_, day) =>
  Array.from({ length: perDay }, (_, i) => ({ Date: new Date(Date.parse(start) + day * 86400000 + i * 1000).toISOString().replace('T', ' ').slice(0, 19) }))).flat();
const info = (d, year, tz = 'UTC') => analyzer.runAnalysis(d, year, tz).watchHistory.slideInfo;

// A one-day archive must not be inflated to a year; a full leap year stays intact.
assert.equal(info(dataFor(videosFor('2024-06-01T12:00:00Z', 1, 200)), 2024).videoCount, 200);
assert.equal(info(dataFor(videosFor('2024-01-01T12:00:00Z', 366, 4)), 2024).videoCount, 1464);
assert.equal(info(dataFor(videosFor('2024-06-01T12:00:00Z', 28, 10)), 2024).videoCount, 3660);
// Current-year totals stop at the last recorded calendar day.
const year = new Date().getUTCFullYear();
const current = info(dataFor(videosFor(`${year}-06-01T12:00:00Z`, 28, 10)), year);
assert.equal(current.videoCount, current.estimation.targetDays * 10);
// New export schema, matched-period likes and local year boundaries.
const local = analyzer.runAnalysis(dataFor([{ Date: '2025-12-31 23:30:00' }], [{ date: '2025-12-31 23:30:00' }]), 2026, 'Asia/Qyzylorda');
assert.equal(local.watchHistory.slideInfo.realVideoCount, 1);
assert.equal(local.likes.slideInfo.matchedLikeCount, 1);
assert.equal(analyzer.parseDateString('2025-02-30 12:00:00'), null);
assert.equal(analyzer.parseDateString('2026-09-18 12:00:07 UTC').getUTCFullYear(), 2026);
assert.throws(() => analyzer.runAnalysis(dataFor([]), 2024, 'UTC'), /нет активности/);
// Missing intervals between multiple archives remain missing coverage, rather
// than being interpreted as a month with no activity.
const archiveA = dataFor(videosFor('2024-01-01T12:00:00Z', 28, 10));
const archiveB = dataFor(videosFor('2024-06-01T12:00:00Z', 28, 10));
const mergedGap = providers.merge([archiveA, archiveB, archiveA]);
const gapReport = mergedGap.provider.analyze(mergedGap.data, 2024, 'UTC');
assert.equal(gapReport.stats.watchHistory.slideInfo.realVideoCount, 560);
assert.equal(gapReport.stats.watchHistory.slideInfo.videoCount, 3660);
assert.equal(gapReport.details.longestStreak, 28);
const otherAccount = (name) => ({ ...archiveA, Profile: { 'Profile Info': { ProfileMap: { userName: name } } } });
assert.throws(() => providers.merge([otherAccount('one'), otherAccount('two')]), /разные аккаунты/);
assert.throws(() => providers.merge([{}]), /Формат не распознан/);
assert.ok(!view.card({ id: 'test', theme: 'lime', name: '<script>', value: '<img src=x onerror=1>', year: 2026 }).includes('<img'));
assert.ok(!view.build(gapReport).some((slide) => slide.id === 'comments' || slide.id === 'search' || slide.id === 'likes'));
// Shared images remain standalone without leaking hidden animated background text.
const sharedModel = view.build(gapReport).find(slide => slide.id === 'views');
assert.ok(!view.shareCard(sharedModel).includes('share-context'));
assert.ok(!sharedModel.chips.some(chip => chip.includes('в истории')));
assert.ok(!view.build(gapReport).find(slide => slide.id === 'month').bars);
assert.match(view.shareCard(sharedModel), /tiktok\.viktoor\.ru/);
const hostileShare = view.shareCard({ id: 'bestie', theme: 'peach', name: '<script>', value: '<img src=x>', year: 2026, background: { type: 'ticker', items: ['PRIVATE_BACKGROUND'] } });
assert.ok(!hostileShare.includes('<script>') && !hostileShare.includes('<img') && !hostileShare.includes('PRIVATE_BACKGROUND'));
// Secrets use the first view of the longest session and only recognized TikTok IDs.
const oldestId = String((BigInt(Date.UTC(2020, 0, 1) / 1000) << 32n) + 1n);
const newerId = String((BigInt(Date.UTC(2023, 0, 1) / 1000) << 32n) + 1n);
const secretData = dataFor([
  { Date: '2024-06-01 12:00:00', Link: `https://www.tiktok.com/@tester/video/${newerId}` },
  { Date: '2024-06-01 12:20:00', Link: `https://www.tiktok.com/@tester/video/${oldestId}` },
  { Date: '2024-06-02 12:00:00', Link: 'javascript:alert(1)' },
]);
const secretMerged = providers.merge([secretData]);
const secretReport = secretMerged.provider.analyze(secretMerged.data, 2024, 'UTC');
assert.equal(secretReport.details.secretFacts[0].videoId, newerId);
assert.equal(secretReport.details.secretFacts.find(fact => fact.id === 'old-video').videoId, oldestId);
assert.equal(secretReport.details.secretFacts.length, 3);
assert.ok(secretReport.details.secretFacts.every(fact => !fact.videoId || /^\d+$/.test(fact.videoId)));
// TikTok exports use the legacy tiktokv.com/share/video path too.
const legacySecrets = providers.merge([dataFor([
  { Date: '2024-06-01 12:00:00', Link: `https://www.tiktokv.com/share/video/${oldestId}/` },
  { Date: '2024-06-01 12:10:00', Link: `https://www.tiktokv.com/share/video/${newerId}/` },
])]);
const legacyFacts = legacySecrets.provider.analyze(legacySecrets.data, 2024, 'UTC').details.secretFacts;
assert.equal(legacyFacts[0].videoId, oldestId);
assert.ok(legacyFacts[0].videoUrl.startsWith('https://www.tiktokv.com/share/video/'));
assert.equal(legacyFacts.filter(fact => fact.videoId === oldestId).length, 1);
// Distinct timestamps count as repeats; duplicate rows do not create a secret.
const videoIdAt = date => String((BigInt(Date.parse(date) / 1000) << 32n) + 1n);
const freshId = videoIdAt('2024-06-02T11:59:00Z');
const repeatedId = videoIdAt('2022-01-01T00:00:00Z');
const factsFor = data => { const m = providers.merge([data]); return m.provider.analyze(m.data, 2024, 'UTC').details.secretFacts; };
const extendedFacts = factsFor(dataFor([
 { Date: '2024-06-01 12:00:00', Link: `https://www.tiktok.com/@tester/video/${newerId}` },
 { Date: '2024-06-01 12:20:00', Link: `https://www.tiktok.com/@tester/video/${oldestId}` },
 { Date: '2024-06-02 12:00:00', Link: `https://www.tiktok.com/@tester/video/${freshId}` },
]));
assert.equal(extendedFacts.find(f => f.id === 'early-catch').videoId, freshId);
assert.match(extendedFacts.find(f => f.id === 'early-catch').text, /1 мин/);
assert.ok(!extendedFacts.some(f => f.id === 'streak'));
const replayFacts = factsFor(dataFor([
 { Date: '2024-06-01 12:00:00', Link: `https://www.tiktok.com/@tester/video/${newerId}` },
 { Date: '2024-06-01 12:20:00', Link: `https://www.tiktok.com/@tester/video/${oldestId}` },
 { Date: '2024-06-02 12:00:00', Link: `https://www.tiktok.com/@tester/video/${repeatedId}` },
 { Date: '2024-06-03 12:00:00', Link: `https://www.tiktok.com/@tester/video/${repeatedId}` },
 { Date: '2024-06-03 12:00:00', Link: `https://www.tiktok.com/@tester/video/${repeatedId}` },
]));
assert.match(replayFacts.find(f => f.id === 'rewatched').text, /2 раз/);
assert.equal(new Set(replayFacts.map(f => f.videoId).filter(Boolean)).size, replayFacts.filter(f => f.videoId).length);
const nightFacts = factsFor(dataFor([
 { Date: '2024-06-01 12:00:00', Link: `https://www.tiktok.com/@tester/video/${newerId}` },
 { Date: '2024-06-01 12:20:00', Link: `https://www.tiktok.com/@tester/video/${oldestId}` },
 { Date: '2024-06-02 02:00:00', Link: `https://www.tiktok.com/@tester/video/${repeatedId}` },
]));
assert.equal(nightFacts.find(f => f.id === 'night-start').videoId, repeatedId);
const savedData = dataFor([
 { Date: '2024-06-01 12:00:00', Link: `https://www.tiktok.com/@tester/video/${newerId}` },
 { Date: '2024-06-01 12:20:00', Link: `https://www.tiktok.com/@tester/video/${oldestId}` },
 { Date: '2024-06-02 12:00:00', Link: `https://www.tiktok.com/@tester/video/${repeatedId}` },
]);
savedData['Likes and Favorites']['Favorite Videos'] = { FavoriteVideoList: [{Date:'2024-06-02 12:01:00', Link:`https://www.tiktokv.com/share/video/${repeatedId}/`}] };
assert.equal(factsFor(savedData).find(f => f.id === 'watched-saved').videoId, repeatedId);
const textSecrets = { 'Your Activity': { Searches: { SearchList: [
 {Date:'2024-06-01 12:00:00', SearchTerm:'котики'}, {Date:'2024-06-02 12:00:00', SearchTerm:'Котики'}
 ] } }, 'Direct Message': { 'Direct Messages': { ChatHistory: { 'Chat History with buddy:': [
 {Date:'2024-06-01 12:00:00',From:'buddy'}, {Date:'2024-06-01 12:10:00',From:'buddy'}
 ] } } } };
const textFacts = factsFor(textSecrets);
assert.ok(textFacts.some(f => f.id === 'bestie-day'));
assert.ok(textFacts.some(f => f.id === 'repeated-search'));
assert.ok(textFacts.every(f => f.teaser));
assert.equal(textFacts.length, 3);
assert.equal(legacyFacts.length, 3);
const searchOnly = providers.merge([{ 'Your Activity': { Searches: { SearchList: [{ Date: '2024-01-01 12:00:00 UTC', SearchTerm: 'котики' }] } } }]);
assert.equal(searchOnly.provider.analyze(searchOnly.data, 2024, 'UTC').details.searchCount, 1);
const crossFormat = providers.merge([dataFor([{ Date: '2024-01-01 12:00:00', Link: 'same' }]), dataFor([{ Date: '2024-01-01 12:00:00 UTC', Link: 'same' }])]);
assert.equal(crossFormat.data['Your Activity']['Watch History'].VideoList.length, 1);

// Optional local archives are never copied into the repository or printed.
for (const file of ['user_data_tiktok.json', 'TikTok_Data_1796065205.zip']) {
  if (!fs.existsSync(file)) continue;
  const json = file.endsWith('.zip') ? execFileSync(
    process.env.TIKTOK_TEST_PYTHON || 'python',
    ['-c', 'import zipfile,sys; z=zipfile.ZipFile(sys.argv[1]); sys.stdout.buffer.write(z.read(next(n for n in z.namelist() if n.endswith(".json"))))', file],
    { maxBuffer: 20 * 1024 * 1024 }) : fs.readFileSync(file);
  const data = JSON.parse(json);
  const selectedYear = file.endsWith('.zip') ? 2026 : 2025;
  const result = analyzer.runAnalysis(data, selectedYear, 'Asia/Qyzylorda');
  const watch = result.watchHistory.slideInfo;
  assert.equal(watch.realVideoCount, file.endsWith('.zip') ? 5225 : 24976);
  assert.ok(result.likes.slideInfo.likeCount > 0);
  assert.ok(watch.videoCount >= watch.realVideoCount);
  assert.equal(watch.hourlyActivity.reduce((a, b) => a + b, 0), watch.realVideoCount);
  assert.equal(watch.monthlyActivity.reduce((a, b) => a + b, 0), watch.realVideoCount);
  const merged = providers.merge([data, data]);
  const report = merged.provider.analyze(merged.data, selectedYear, 'Asia/Qyzylorda');
  assert.equal(report.details.secretFacts.length, 3);
  assert.equal(report.stats.watchHistory.slideInfo.realVideoCount, watch.realVideoCount);
  assert.equal(report.stats.likes.slideInfo.likeCount, result.likes.slideInfo.likeCount);
  assert.ok(report.details.longestSession.minutes > 0);
  const slides = view.build(report, { hideName: true, hiddenSearches: new Set(report.details.searches.map((item) => item.text)) });
  assert.ok(slides.every((slide) => slide.name === ''));
  assert.ok(!slides.some((slide) => slide.id === 'search'));
  if (report.details.bestie) {
    assert.ok(!view.card(slides.find((slide) => slide.id === 'bestie')).includes(report.details.bestie.name));
  }
  if (file.endsWith('.zip')) {
    assert.equal(report.stats.comments.slideInfo.commentCount, 19);
    assert.equal(report.details.searchCount, 72);
    assert.equal(report.details.longestStreak, 18);
    assert.equal(report.details.longestSession.minutes, 98);
  }
  console.log(file, JSON.stringify({ recorded: watch.realVideoCount, total: watch.videoCount, hours: watch.totalWatchTimeHours, likes: result.likes.slideInfo.likeCount, matchedLikes: result.likes.slideInfo.matchedLikeCount, days: watch.estimation.days }));
}
console.log('Analyzer regression checks passed');
