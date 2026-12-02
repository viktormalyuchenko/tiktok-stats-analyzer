const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');
const analyzer = vm.runInNewContext(fs.readFileSync('analyzer.js', 'utf8') + '\nTikTokAnalyzer;', { Intl, Date, Map });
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
assert.throws(() => analyzer.runAnalysis(dataFor([]), 2024, 'UTC'), /нет активности/);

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
  console.log(file, JSON.stringify({ recorded: watch.realVideoCount, total: watch.videoCount, hours: watch.totalWatchTimeHours, likes: result.likes.slideInfo.likeCount, matchedLikes: result.likes.slideInfo.matchedLikeCount, days: watch.estimation.days }));
}
console.log('Analyzer regression checks passed');
