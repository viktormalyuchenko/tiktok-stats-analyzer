// Local-only experiment. Never exposed by the static production site.
const fs = require('node:fs');
const path = require('node:path');
const { execFile } = require('node:child_process');
const cache = path.join(__dirname, '.local-video-cache');
const pending = new Map();
function resolveVideo(id) {
  const file = path.join(cache, `${id}.mp4`);
  if (fs.existsSync(file)) return Promise.resolve(file);
  if (pending.has(id)) return pending.get(id);
  if (pending.size >= 2) return Promise.reject(new Error('busy'));
  fs.mkdirSync(cache, { recursive: true });
  const job = new Promise((resolve, reject) => {
    execFile(process.env.TIKTOK_VIDEO_PYTHON || 'C:\\Users\\vikto\\AppData\\Local\\Python\\bin\\python.exe', [
      '-m', 'yt_dlp', '--no-playlist', '--no-progress', '--quiet',
      '--socket-timeout', '15', '--retries', '0', '--extractor-retries', '0',
      '--max-filesize', '50M', '-f', 'best[ext=mp4]', '-o', file,
      `https://www.tiktok.com/@_/video/${id}`,
    ], { timeout: 90000, windowsHide: true, maxBuffer: 1024 * 1024,
      env: { ...process.env, PYTHONPATH: path.join(__dirname, '.local-video-deps') } }, (error) => {
      if (error || !fs.existsSync(file)) reject(new Error('unavailable'));
      else resolve(file);
    });
  }).finally(() => pending.delete(id));
  pending.set(id, job);
  return job;
}
async function handleVideo(req, res, pathname) {
  if (!pathname.startsWith('/api/local-video/')) return false;
  const id = pathname.slice('/api/local-video/'.length);
  if (!/^\d{15,22}$/.test(id) || !['GET', 'HEAD'].includes(req.method)) {
    res.writeHead(400).end(); return true;
  }
  try {
    const file = await resolveVideo(id);
    if (res.destroyed) return true;
    const size = fs.statSync(file).size;
    let start = 0, end = size - 1;
    if (req.headers.range) {
      const match = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range);
      if (!match || Number(match[1]) >= size || (match[2] && Number(match[2]) < Number(match[1]))) {
        res.writeHead(416, { 'Content-Range': `bytes */${size}` }).end(); return true;
      }
      start = Number(match[1]); end = match[2] ? Math.min(Number(match[2]), end) : end;
    }
    res.writeHead(req.headers.range ? 206 : 200, {
      'Content-Type': 'video/mp4', 'Content-Length': end - start + 1,
      'Accept-Ranges': 'bytes', 'Cache-Control': 'private, no-store',
      ...(req.headers.range ? { 'Content-Range': `bytes ${start}-${end}/${size}` } : {}),
    });
    if (req.method === 'HEAD') res.end();
    else fs.createReadStream(file, { start, end }).pipe(res);
  } catch { if (!res.destroyed) res.writeHead(502).end(); }
  return true;
}
module.exports = { handleVideo, resolveVideo };
