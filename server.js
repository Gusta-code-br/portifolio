#!/usr/bin/env node
/* =============================================================
   Servidor do portfólio — sem dependências (só Node 18+).
   - Serve os arquivos estáticos do site
   - POST /api/visit  → grava uma linha em data/visits.txt (1 por sessão)
   Na Vercel quem responde por essas rotas são as funções em api/.
   - GET  /ggadmin    → relatório de visitas (protegido por senha)

   Variáveis de ambiente:
     PORT             porta (padrão 3000)
     ADMIN_PASSWORD   senha do /ggadmin (obrigatória; usuário: admin)
     DATA_DIR         pasta do arquivo de visitas (padrão ./data)

   O arquivo é só um termômetro: pode ser apagado ou perdido num deploy
   sem problema, o contador recomeça do zero.
   ============================================================= */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { BOT, makeLine, parseLines, fileStore, authed, report } = require('./lib/visits');

const ROOT = __dirname;
const PORT = parseInt(process.env.PORT || '3000', 10);
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(ROOT, 'data'));
const FILE = path.join(DATA_DIR, 'visits.txt');
const MAX_BYTES = 5 * 1024 * 1024; // para de gravar se o arquivo passar de 5 MB
const THROTTLE_MS = 30 * 1000;     // 1 registro por IP a cada 30 s

const MIME = {
    '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
    '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.pdf': 'application/pdf', '.webp': 'image/webp',
    '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8'
};
const BLOCKED = new Set(['data', 'tools', 'lib', 'api', 'vercel.json', 'node_modules', 'server.js', 'package.json', 'package-lock.json', '__probe.html']);

fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(FILE)) fs.writeFileSync(FILE, '');

/* ---------------- visitas ---------------- */
const lastSeen = new Map();
const store = fileStore(FILE, MAX_BYTES);

function ipOf(req) {
    const xf = (req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    return xf || req.socket.remoteAddress || '';
}

function handleVisit(req, res) {
    let body = '';
    req.on('data', c => { body += c; if (body.length > 1024) req.destroy(); });
    req.on('end', async () => {
        const ua = req.headers['user-agent'] || '';
        const ip = ipOf(req);
        const now = Date.now();
        if (BOT.test(ua) || (lastSeen.get(ip) || 0) > now - THROTTLE_MS) { res.writeHead(204); return res.end(); }
        lastSeen.set(ip, now);
        if (lastSeen.size > 5000) lastSeen.clear();
        try { await store.add(makeLine(ua, body)); } catch (e) { console.error('visits:', e.message); }
        res.writeHead(204); res.end();
    });
}

/* ---------------- relatório ---------------- */
async function handleAdmin(req, res) {
    const hdr = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'X-Frame-Options': 'DENY' };
    if (!ADMIN_PASSWORD) {
        res.writeHead(503, { ...hdr, 'Content-Type': 'text/plain; charset=utf-8' });
        return res.end('Defina a variável de ambiente ADMIN_PASSWORD para habilitar o /ggadmin.');
    }
    if (!authed(req.headers.authorization, ADMIN_PASSWORD)) {
        res.writeHead(401, { ...hdr, 'WWW-Authenticate': 'Basic realm="ggadmin", charset="UTF-8"', 'Content-Type': 'text/plain; charset=utf-8' });
        return res.end('Autenticação necessária.');
    }
    const lines = await store.all();
    if (new URL(req.url, 'http://x').searchParams.has('raw')) {
        res.writeHead(200, { ...hdr, 'Content-Type': 'text/plain; charset=utf-8' });
        return res.end(lines.filter(Boolean).join('\n') + '\n');
    }
    res.writeHead(200, { ...hdr, 'Content-Type': 'text/html; charset=utf-8' });
    res.end(report(parseLines(lines), { storage: 'arquivo ' + path.relative(ROOT, FILE) }));
}

/* ---------------- estáticos ---------------- */
function serveStatic(req, res) {
    let rel;
    try { rel = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch (e) { res.writeHead(400); return res.end(); }
    if (rel.endsWith('/')) rel += 'index.html';
    const parts = rel.split('/').filter(Boolean);
    if (parts.some(p => p.startsWith('.') || BLOCKED.has(p) || p === '..')) { res.writeHead(404); return res.end('Not found'); }
    const file = path.join(ROOT, ...parts);
    if (!file.startsWith(ROOT + path.sep)) { res.writeHead(404); return res.end('Not found'); }
    const type = MIME[path.extname(file).toLowerCase()];
    fs.stat(file, (err, st) => {
        if (err || !st.isFile() || !type) {
            if (!err && st.isDirectory() && !req.url.endsWith('/')) { res.writeHead(301, { Location: req.url.split('?')[0] + '/' }); return res.end(); }
            res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Not found');
        }
        const long = /\/assets\//.test(rel) && !rel.endsWith('.js') && !rel.endsWith('.css');
        res.writeHead(200, { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': long ? 'public, max-age=86400' : 'no-cache' });
        if (req.method === 'HEAD') return res.end();
        fs.createReadStream(file).pipe(res);
    });
}

http.createServer((req, res) => {
    const p = req.url.split('?')[0];
    if (req.method === 'POST' && p === '/api/visit') return handleVisit(req, res);
    if ((req.method === 'GET' || req.method === 'HEAD') && (p === '/ggadmin' || p === '/ggadmin/')) return handleAdmin(req, res);
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
    serveStatic(req, res);
}).listen(PORT, () => {
    console.log(`Portfólio em http://localhost:${PORT}  ·  /ggadmin ${ADMIN_PASSWORD ? 'habilitado' : 'DESABILITADO (defina ADMIN_PASSWORD)'}`);
});
