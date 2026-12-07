/* =============================================================
   I18N — Gustavo Cruz
   Idiomas: pt (padrão, é o texto que já está no HTML) e en.
   Páginas estáticas (en/*.html, geradas por tools/build-en.py) declaram
   <html data-static-lang="en">: o idioma é fixo, o texto já vem traduzido
   no HTML e o seletor navega entre as duas versões (data-alt-pt/-en).
   Detecção nas demais páginas, em ordem de prioridade:
     1. ?lang=pt|en na URL (não persiste)
     2. idioma da página-mãe, quando aberto dentro de um iframe
     3. escolha salva pelo visitante (localStorage)
     4. idioma do navegador (navigator.languages): o primeiro
        que for pt* ou en*
     5. nenhum suportado → en
   Marcação:
     data-i18n="chave"                     troca o innerHTML
     data-i18n-attr="attr:chave;attr:chave" troca atributos
   Em JS: I18N.t('chave', { var: valor })
   ============================================================= */
(() => {
    'use strict';

    const SUPPORTED = ['pt', 'en'];
    const FALLBACK = 'en';
    const STORE = 'portfolio-lang';
    const SWITCH_FLAG = 'i18n-switching';
    const dict = { pt: {}, en: {} };

    const norm = l => {
        l = String(l || '').toLowerCase();
        if (l.indexOf('pt') === 0) return 'pt';
        if (l.indexOf('en') === 0) return 'en';
        return null;
    };

    const fromUrl = () => {
        try { return norm(new URLSearchParams(location.search).get('lang')); } catch (e) { return null; }
    };
    const fromParent = () => {
        try { return window.parent !== window && window.parent.I18N ? norm(window.parent.I18N.lang) : null; }
        catch (e) { return null; } // iframe de outra origem
    };
    const fromStore = () => {
        try { return norm(localStorage.getItem(STORE)); } catch (e) { return null; }
    };
    const fromBrowser = () => {
        const list = navigator.languages && navigator.languages.length
            ? navigator.languages : [navigator.language || navigator.userLanguage];
        for (let i = 0; i < list.length; i++) {
            const n = norm(list[i]);
            if (n) return n;
        }
        return null;
    };

    const root = document.documentElement;
    const staticLang = norm(root.getAttribute('data-static-lang'));
    const lang = staticLang || fromUrl() || fromParent() || fromStore() || fromBrowser() || FALLBACK;

    const t = (key, vars) => {
        let s = dict[lang][key];
        if (s == null) s = dict.pt[key];
        if (s == null) return key;
        if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
        return s;
    };

    const apply = () => {
        root.lang = lang === 'pt' ? 'pt-BR' : 'en';
        if (lang !== 'pt' && !staticLang) {
            document.querySelectorAll('[data-i18n]').forEach(n => {
                const v = dict[lang][n.getAttribute('data-i18n')];
                if (v == null) return;
                if (n.tagName === 'TITLE') n.textContent = v;
                else n.innerHTML = v;
            });
            document.querySelectorAll('[data-i18n-attr]').forEach(n => {
                n.getAttribute('data-i18n-attr').split(';').forEach(pair => {
                    const i = pair.indexOf(':');
                    if (i < 0) return;
                    const v = dict[lang][pair.slice(i + 1).trim()];
                    if (v != null) n.setAttribute(pair.slice(0, i).trim(), v);
                });
            });
        }
        document.querySelectorAll('[data-lang]').forEach(b => {
            const on = b.getAttribute('data-lang') === lang;
            b.classList.toggle('is-active', on);
            b.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
    };

    // Trocar de idioma recarrega a página: o motor de animação (split de
    // texto, marquee, etc.) monta o DOM uma vez só, então recomeçar é o
    // caminho mais confiável. O preloader é pulado nesse caso.
    const set = next => {
        next = norm(next);
        if (!next || next === lang) return;
        try { localStorage.setItem(STORE, next); } catch (e) { /* modo privado */ }
        try { sessionStorage.setItem(SWITCH_FLAG, '1'); } catch (e) { /* idem */ }
        const alt = root.getAttribute('data-alt-' + next);
        if (alt) { location.href = new URL(alt, location.href).href; return; }
        const u = new URL(location.href);
        if (u.searchParams.has('lang')) u.searchParams.set('lang', next);
        if (u.href !== location.href) location.href = u.href;
        else location.reload();
    };

    const consumeSwitchFlag = () => {
        try {
            const v = sessionStorage.getItem(SWITCH_FLAG) === '1';
            sessionStorage.removeItem(SWITCH_FLAG);
            return v;
        } catch (e) { return false; }
    };

    window.I18N = {
        lang,
        supported: SUPPORTED,
        t,
        set,
        consumeSwitchFlag,
        add(d) {
            SUPPORTED.forEach(l => { if (d[l]) Object.assign(dict[l], d[l]); });
            apply();
        }
    };

    document.addEventListener('click', e => {
        const b = e.target.closest && e.target.closest('[data-lang]');
        if (b) set(b.getAttribute('data-lang'));
    });

    apply();
})();
