/* Vercel: POST /api/visit — registra uma visita (a página manda 1 por sessão). */
'use strict';
const { BOT, makeLine, pickStore } = require('../lib/visits');

const lastSeen = new Map(); // limite por IP, vale dentro da mesma instância
const THROTTLE_MS = 30 * 1000;

module.exports = async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (req.method !== 'POST') { res.statusCode = 405; return res.end(); }
    const ua = req.headers['user-agent'] || '';
    const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    const now = Date.now();
    if (BOT.test(ua) || (ip && (lastSeen.get(ip) || 0) > now - THROTTLE_MS)) { res.statusCode = 204; return res.end(); }
    if (ip) lastSeen.set(ip, now);
    if (lastSeen.size > 5000) lastSeen.clear();
    try {
        const body = req.body !== undefined ? req.body : await new Promise(ok => {
            let b = ''; req.on('data', c => { b += c; if (b.length > 1024) req.destroy(); }); req.on('end', () => ok(b));
        });
        await pickStore('/tmp/visits.txt').store.add(makeLine(ua, body));
    } catch (e) {
        console.error('visit:', e.message);
    }
    res.statusCode = 204;
    res.end();
};
