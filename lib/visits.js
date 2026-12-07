/* =============================================================
   Contador de visitas — lógica compartilhada
   Usado pelo server.js (hospedagem Node comum, grava em arquivo) e
   pelas funções da Vercel em api/ (grava no Redis da Upstash).
   Linha de visita: ISO \t idioma \t dispositivo \t caminho \t origem
   ============================================================= */
'use strict';
const fs = require('fs');
const crypto = require('crypto');

const TZ = 'America/Sao_Paulo';
const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|headless|lighthouse|curl|wget|python-requests|vercel-screenshot/i;
const clean = (v, max) => String(v == null ? '' : v).replace(/[\t\r\n]/g, ' ').slice(0, max).trim();

/* Monta a linha a partir do user-agent e do corpo enviado pela página. */
function makeLine(ua, body) {
    let d = body;
    if (typeof d === 'string' || Buffer.isBuffer(d)) {
        try { d = JSON.parse(String(d) || '{}'); } catch (e) { d = {}; }
    }
    d = d && typeof d === 'object' ? d : {};
    const lang = d.lang === 'en' ? 'en' : 'pt';
    const device = /mobile|android|iphone|ipad/i.test(ua || '') ? 'mobile' : 'desktop';
    let ref = '';
    try { ref = d.ref ? new URL(String(d.ref)).hostname : ''; } catch (e) { /* sem origem */ }
    return [new Date().toISOString(), lang, device, clean(d.path || '/', 100), clean(ref, 80)].join('\t');
}

function parseLines(lines) {
    return lines.filter(Boolean).map(l => {
        const [ts, lang, device, p, ref] = l.split('\t');
        return { ts, lang, device, path: p, ref: ref || '' };
    }).filter(v => !isNaN(new Date(v.ts)));
}

/* ---------------- armazenamento ---------------- */
// Arquivo de texto (server.js, ou /tmp na Vercel quando não há Redis)
function fileStore(file, maxBytes = 5 * 1024 * 1024) {
    return {
        name: 'arquivo ' + file,
        async add(line) {
            try { if (fs.statSync(file).size >= maxBytes) return; } catch (e) { /* ainda não existe */ }
            fs.appendFileSync(file, line + '\n');
        },
        async all() {
            try { return fs.readFileSync(file, 'utf8').split('\n'); } catch (e) { return []; }
        }
    };
}

// Redis da Upstash via API REST (sem dependências). Guarda as últimas 20 mil.
function redisStore(url, token) {
    const KEY = 'portfolio:visits';
    const call = async cmds => {
        const r = await fetch(url.replace(/\/$/, '') + '/pipeline', {
            method: 'POST',
            headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
            body: JSON.stringify(cmds)
        });
        if (!r.ok) throw new Error('redis ' + r.status);
        return r.json();
    };
    return {
        name: 'Redis (Upstash)',
        async add(line) { await call([['LPUSH', KEY, line], ['LTRIM', KEY, '0', '19999']]); },
        async all() {
            const [res] = await call([['LRANGE', KEY, '0', '19999']]);
            return (res && res.result ? res.result : []).reverse(); // mais antigas primeiro
        }
    };
}

/* Escolhe onde gravar: Redis se configurado (integração Upstash da Vercel
   cria KV_REST_API_* ou UPSTASH_REDIS_REST_*), senão arquivo. */
function pickStore(fallbackFile) {
    const env = process.env;
    const url = env.UPSTASH_REDIS_REST_URL || env.KV_REST_API_URL;
    const token = env.UPSTASH_REDIS_REST_TOKEN || env.KV_REST_API_TOKEN;
    if (url && token) return { store: redisStore(url, token), persistent: true };
    return { store: fileStore(fallbackFile), persistent: false };
}

/* ---------------- senha do /ggadmin (Basic Auth, usuário admin) ---------------- */
function authed(header, password) {
    const h = header || '';
    if (!password || !h.startsWith('Basic ')) return false;
    const [user, ...rest] = Buffer.from(h.slice(6), 'base64').toString().split(':');
    const a = crypto.createHash('sha256').update(rest.join(':')).digest();
    const b = crypto.createHash('sha256').update(password).digest();
    return user === 'admin' && crypto.timingSafeEqual(a, b);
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

function report(v, opts = {}) {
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
.d i{display:block;height:8px;background:#2f6fed;border-radius:2px;min-width:2px}.d b{text-align:right;font-weight:500}a{color:#6ea8ff}.warn{margin-top:.8rem;padding:.7rem 1rem;border:1px solid #f5c451;border-radius:8px;color:#f5c451}
</style></head><body>
<h1><span>$</span> ggadmin <span class="dim">— visitas ao portfólio</span></h1>
<p class="dim">Uma visita = uma sessão do navegador. Bots são ignorados. Fuso: ${TZ}. Armazenamento: ${esc(opts.storage || 'arquivo')}. <a href="?raw">Dados brutos</a></p>${opts.warn ? `<p class="warn">${esc(opts.warn)}</p>` : ''}
<div class="cards"><div class="c"><b>${total}</b><span>total</span></div><div class="c"><b>${today}</b><span>hoje</span></div>
<div class="c"><b>${since(7)}</b><span>últimos 7 dias</span></div><div class="c"><b>${since(30)}</b><span>últimos 30 dias</span></div></div>
<h2>Últimos 14 dias</h2>${days}
<div class="grid"><div><h2>Idioma</h2><table>${list(tally(v, 'lang'))}</table></div>
<div><h2>Dispositivo</h2><table>${list(tally(v, 'device'))}</table></div>
<div><h2>Origem</h2><table>${list(tally(v, 'ref').slice(0, 8))}</table></div></div>
<h2>Últimas 20 visitas</h2><table><tr class="dim"><td>quando</td><td>idioma</td><td>disp.</td><td>página</td><td>origem</td></tr>${last || '<tr><td colspan="5" class="dim">ninguém ainda</td></tr>'}</table>
</body></html>`;
}


module.exports = { TZ, BOT, makeLine, parseLines, fileStore, redisStore, pickStore, authed, report };
