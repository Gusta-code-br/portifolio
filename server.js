#!/usr/bin/env node
/* =============================================================
   Servidor do portfólio — sem dependências (só Node 18+).
   - Serve os arquivos estáticos do site
   - POST /api/visit  → grava uma linha em data/visits.txt (1 por sessão)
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
const crypto = require('crypto');

const ROOT = __dirname;
const PORT = parseInt(process.env.PORT || '3000', 10);
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(ROOT, 'data'));
const FILE = path.join(DATA_DIR, 'visits.txt');
const TZ = 'America/Sao_Paulo';
const MAX_BYTES = 5 * 1024 * 1024; // para de gravar se o arquivo passar de 5 MB
const THROTTLE_MS = 30 * 1000;     // 1 registro por IP a cada 30 s

const MIME = {
    '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
    '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.pdf': 'application/pdf', '.webp': 'image/webp',
    '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8'
};
const BLOCKED = new Set(['data', 'tools', 'node_modules', 'server.js', 'package.json', 'package-lock.json', '__probe.html']);
const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|headless|lighthouse|curl|wget|python-requests/i;

fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(FILE)) fs.writeFileSync(FILE, '');

/* ---------------- visitas ---------------- */
// linha: ISO \t idioma \t dispositivo \t caminho \t origem
const clean = (v, max) => String(v == null ? '' : v).replace(/[\t\r\n]/g, ' ').slice(0, max).trim();
const lastSeen = new Map();

function readVisits() {
    return fs.readFileSync(FILE, 'utf8').split('\n').filter(Boolean).map(l => {
        const [ts, lang, device, p, ref] = l.split('\t');
        return { ts, lang, device, path: p, ref: ref || '' };
    });
}

function ipOf(req) {
    const xf = (req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    return xf || req.socket.remoteAddress || '';
}

function handleVisit(req, res) {
    let body = '';
    req.on('data', c => { body += c; if (body.length > 1024) req.destroy(); });
    req.on('end', () => {
        const ua = req.headers['user-agent'] || '';
        const ip = ipOf(req);
        const now = Date.now();
        if (BOT.test(ua) || (lastSeen.get(ip) || 0) > now - THROTTLE_MS) { res.writeHead(204); return res.end(); }
        lastSeen.set(ip, now);
        if (lastSeen.size > 5000) lastSeen.clear();
        let d = {};
        try { d = JSON.parse(body || '{}'); } catch (e) { /* ignora */ }
        const lang = d.lang === 'en' ? 'en' : 'pt';
        const device = /mobile|android|iphone|ipad/i.test(ua) ? 'mobile' : 'desktop';
        let ref = '';
        try { ref = d.ref ? new URL(String(d.ref)).hostname : ''; } catch (e) { /* sem origem */ }
        const line = [new Date().toISOString(), lang, device, clean(d.path || '/', 100), clean(ref, 80)].join('\t') + '\n';
        try {
            if (fs.statSync(FILE).size < MAX_BYTES) fs.appendFileSync(FILE, line);
        } catch (e) { console.error('visits:', e.message); }
        res.writeHead(204); res.end();
    });
}

/* ---------------- relatório ---------------- */
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const dayKey = d => new Date(d).toLocaleDateString('en-CA', { timeZone: TZ });
const fmt = d => new Date(d).toLocaleString('pt-BR', { timeZone: TZ, dateStyle: 'short', timeStyle: 'medium' });

function tally(list, key) {
    const m = new Map();
    list.forEach(v => { const k = v[key] || '(direto)'; m.set(k, (m.get(k) || 0) + 1); });
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
}

function report() {
    const v = readVisits();
    const total = v.length;
    const todayKey = dayKey(Date.now());
    const today = v.filter(x => dayKey(x.ts) === todayKey).length;
    const since = days => v.filter(x => Date.now() - new Date(x.ts) < days * 864e5).length;
    const byDay = new Map();
    for (let i = 13; i >= 0; i--) byDay.set(dayKey(Date.now() - i * 864e5), 0);
    v.forEach(x => { const k = dayKey(x.ts); if (byDay.has(k)) byDay.set(k, byDay.get(k) + 1); });
    const max = Math.max(1, ...byDay.values());
    const list = rows => rows.length ? rows.map(([k, n]) => `<tr><td>${esc(k)}</td><td class="n">${n}</td></tr>`).join('') : '<tr><td colspan="2" class="dim">sem dados</td></tr>';
    const days = [...byDay.entries()].map(([k, n]) =>
        `<div class="d"><span class="dim">${esc(k.slice(5))}</span><i style="width:${Math.round(n / max * 100)}%"></i><b>${n}</b></div>`).join('');
    const last = v.slice(-20).reverse().map(x =>
        `<tr><td>${esc(fmt(x.ts))}</td><td>${esc(x.lang)}</td><td>${esc(x.device)}</td><td>${esc(x.path)}</td><td>${esc(x.ref || '—')}</td></tr>`).join('');
    return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>ggadmin · visitas</title><style>
*{box-sizing:border-box;margin:0}body{background:#0a0b0f;color:#f0f0f8;font:14px/1.6 ui-monospace,SFMono-Regular,Menlo,monospace;padding:2rem;max-width:960px;margin:0 auto}
h1{font-size:1.1rem;margin-bottom:.3rem}h1 span{color:#34d399}.dim{color:#8b93a7}h2{font-size:.75rem;letter-spacing:.14em;text-transform:uppercase;color:#6ea8ff;margin:2rem 0 .6rem}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:.8rem;margin-top:1.2rem}.c{background:#14161c;border:1px solid rgba(255,255,255,.07);border-radius:10px;padding:1rem}
.c b{display:block;font-size:1.9rem;color:#6ea8ff;line-height:1.1}.c span{font-size:.72rem;color:#8b93a7}
table{width:100%;border-collapse:collapse}td{padding:.35rem .6rem;border-bottom:1px solid rgba(255,255,255,.06)}td.n{text-align:right;color:#34d399}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:1.5rem}.d{display:grid;grid-template-columns:44px 1fr 32px;gap:.6rem;align-items:center;margin:.15rem 0}
.d i{display:block;height:8px;background:#2f6fed;border-radius:2px;min-width:2px}.d b{text-align:right;font-weight:500}a{color:#6ea8ff}
</style></head><body>
<h1><span>$</span> ggadmin <span class="dim">— visitas ao portfólio</span></h1>
<p class="dim">Uma visita = uma sessão do navegador. Bots são ignorados. Fuso: ${TZ}. Arquivo: <a href="?raw">visits.txt</a></p>
<div class="cards"><div class="c"><b>${total}</b><span>total</span></div><div class="c"><b>${today}</b><span>hoje</span></div>
<div class="c"><b>${since(7)}</b><span>últimos 7 dias</span></div><div class="c"><b>${since(30)}</b><span>últimos 30 dias</span></div></div>
<h2>Últimos 14 dias</h2>${days}
<div class="grid"><div><h2>Idioma</h2><table>${list(tally(v, 'lang'))}</table></div>
<div><h2>Dispositivo</h2><table>${list(tally(v, 'device'))}</table></div>
<div><h2>Origem</h2><table>${list(tally(v, 'ref').slice(0, 8))}</table></div></div>
<h2>Últimas 20 visitas</h2><table><tr class="dim"><td>quando</td><td>idioma</td><td>disp.</td><td>página</td><td>origem</td></tr>${last || '<tr><td colspan="5" class="dim">ninguém ainda</td></tr>'}</table>
</body></html>`;
}

function authed(req) {
    const h = req.headers.authorization || '';
    if (!h.startsWith('Basic ')) return false;
    const [user, ...rest] = Buffer.from(h.slice(6), 'base64').toString().split(':');
    const a = crypto.createHash('sha256').update(rest.join(':')).digest();
    const b = crypto.createHash('sha256').update(ADMIN_PASSWORD).digest();
    return user === 'admin' && crypto.timingSafeEqual(a, b);
}

function handleAdmin(req, res) {
    const hdr = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'X-Frame-Options': 'DENY' };
    if (!ADMIN_PASSWORD) {
        res.writeHead(503, { ...hdr, 'Content-Type': 'text/plain; charset=utf-8' });
        return res.end('Defina a variável de ambiente ADMIN_PASSWORD para habilitar o /ggadmin.');
    }
    if (!authed(req)) {
        res.writeHead(401, { ...hdr, 'WWW-Authenticate': 'Basic realm="ggadmin", charset="UTF-8"', 'Content-Type': 'text/plain; charset=utf-8' });
        return res.end('Autenticação necessária.');
    }
    if (new URL(req.url, 'http://x').searchParams.has('raw')) {
        res.writeHead(200, { ...hdr, 'Content-Type': 'text/plain; charset=utf-8' });
        return res.end(fs.readFileSync(FILE));
    }
    res.writeHead(200, { ...hdr, 'Content-Type': 'text/html; charset=utf-8' });
    res.end(report());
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
