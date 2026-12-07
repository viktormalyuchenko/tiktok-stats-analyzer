// Local preview: only public site assets, never exports, tests or repository files.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const root = __dirname;
const allowed = new Set(['index.html', 'analyzer.js', 'providers.js', 'report.js', 'script.js', 'style.css', 'v3.css']);
allowed.add('article-style.css');
allowed.add('support.js');
for (const entry of fs.readdirSync(path.join(root, 'articles'), { withFileTypes: true })) {
  if (entry.isFile() && entry.name.endsWith('.html')) allowed.add(`articles/${entry.name}`);
}
for (const entry of fs.readdirSync(path.join(root, 'images'), { withFileTypes: true })) {
  if (entry.isFile() && /\.(png|jpg|jpeg|webp|ico|svg|webmanifest)$/i.test(entry.name)) allowed.add(`images/${entry.name}`);
}
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.webp': 'image/webp', '.jpg': 'image/jpeg' };
http.createServer(async (req, res) => {
  if (await require('./local-video.cjs').handleVideo(req, res, new URL(req.url, 'http://localhost').pathname)) return;
  let name;
  try { name = decodeURIComponent(new URL(req.url, 'http://localhost').pathname).slice(1) || 'index.html'; }
  catch { res.writeHead(400).end(); return; }
  if (name === 'articles/' || name === 'articles') name = 'articles/index.html';
  if (!allowed.has(name)) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'Content-Type': types[path.extname(name)] || 'application/json', 'Cache-Control': 'no-store' });
  fs.createReadStream(path.join(root, name)).pipe(res);
}).listen(8001, '127.0.0.1', () => console.log('Public assets preview: http://127.0.0.1:8001'));
