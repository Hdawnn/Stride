'use strict';
// Serveur local sans dépendance : fichiers statiques.
const http = require('http');
const fs = require('fs');
const path = require('path');

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json',
  '.json': 'application/json',
  '.png': 'image/png',
};

// Mêmes en-têtes de sécurité (dont la CSP) qu'en production, pour tester à l'identique.
let RULES = [];
try {
  RULES = JSON.parse(fs.readFileSync(path.join(__dirname, 'vercel.json'), 'utf8')).headers.map((r) => ({ re: new RegExp(`^${r.source}$`), headers: r.headers.filter((x) => x.key !== 'Cache-Control') }));
} catch {}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  for (const r of RULES) if (r.re.test(url.pathname)) for (const { key, value } of r.headers) res.setHeader(key, value);
  let file = path.join(__dirname, decodeURIComponent(url.pathname));
  if (!file.startsWith(__dirname)) return res.writeHead(403).end();
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  if (!fs.existsSync(file)) return res.writeHead(404).end('Introuvable');
  res.setHeader('Content-Type', TYPES[path.extname(file)] || 'application/octet-stream');
  res.setHeader('Cache-Control', 'no-cache');
  const st = fs.statSync(file);
  res.setHeader('ETag', `"${st.size}-${Math.floor(st.mtimeMs)}"`);
  res.writeHead(200);
  fs.createReadStream(file).pipe(res);
});

const port = process.env.PORT || 3000;
server.listen(port, () => console.log(`Stride sur http://localhost:${port}`));
