/* Vercel: GET /ggadmin (reescrito para cá pelo vercel.json) — relatório de visitas.
   Usuário: admin · Senha: variável de ambiente ADMIN_PASSWORD. */
'use strict';
const { pickStore, parseLines, authed, report } = require('../lib/visits');

module.exports = async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Robots-Tag', 'noindex');
    res.setHeader('X-Frame-Options', 'DENY');
    const password = process.env.ADMIN_PASSWORD || '';
    if (!password) {
        res.statusCode = 503;
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        return res.end('Defina a variável de ambiente ADMIN_PASSWORD na Vercel para habilitar o /ggadmin.');
    }
    if (!authed(req.headers.authorization, password)) {
        res.statusCode = 401;
        res.setHeader('WWW-Authenticate', 'Basic realm="ggadmin", charset="UTF-8"');
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        return res.end('Autenticação necessária.');
    }
    const { store, persistent } = pickStore('/tmp/visits.txt');
    let lines = [];
    let warn = persistent ? '' : 'Nenhum banco conectado: as visitas ficam só na memória temporária da função e somem a cada reinício. Conecte o Upstash Redis em Vercel → Storage para guardar de verdade.';
    try { lines = await store.all(); } catch (e) { warn = 'Erro ao ler as visitas: ' + e.message; }
    if (/[?&]raw\b/.test(req.url || '')) {
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        return res.end(lines.filter(Boolean).join('\n') + '\n');
    }
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.end(report(parseLines(lines), { storage: store.name, warn }));
};
