/* =============================================================
   MOTION ENGINE — Gustavo Cruz
   Sistema de animação: preloader, cursor, reveals, split-text,
   tilt 3D, spotlight, parallax, rede de partículas, narrativa
   pinned e barra de progresso.
   ============================================================= */
(() => {
    'use strict';

    const SCRIPT_URL = (document.currentScript && document.currentScript.src) || location.href;
    const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const FINE_POINTER = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    const $  = (s, c = document) => c.querySelector(s);
    const $$ = (s, c = document) => Array.from(c.querySelectorAll(s));
    const tr = (key, fallback) => (window.I18N ? I18N.t(key) : fallback);
    const lerp = (a, b, n) => a + (b - a) * n;
    const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
    const el = (tag, cls, html) => {
        const n = document.createElement(tag);
        if (cls) n.className = cls;
        if (html != null) n.innerHTML = html;
        return n;
    };

    /* ---------------------------------------------------------
       Loop central de rAF (um só para tudo)
    --------------------------------------------------------- */
    const ticks = [];
    const onTick = fn => ticks.push(fn);
    let rafId;
    const loop = () => {
        for (let i = 0; i < ticks.length; i++) ticks[i]();
        rafId = requestAnimationFrame(loop);
    };

    /* =========================================================
       1. AMBIÊNCIA DE FUNDO
    ========================================================= */
    function buildAmbience() {
        const bg = el('div', 'fx-bg');
        bg.innerHTML =
            '<div class="fx-aurora a1"></div>' +
            '<div class="fx-aurora a2"></div>' +
            '<div class="fx-grid"></div>' +
            '<div class="fx-spot"></div>';
        document.body.appendChild(bg);
        return bg.querySelector('.fx-spot');
    }

    /* =========================================================
       2. REDE DE PARTÍCULAS (canvas no hero)
    ========================================================= */
    function particleNet(host) {
        if (REDUCED || !host) return;
        const cv = el('canvas', 'fx-net');
        host.prepend(cv);
        const ctx = cv.getContext('2d', { alpha: true });
        const DPR = Math.min(window.devicePixelRatio || 1, 2);
        let W = 0, H = 0, pts = [], mouse = { x: -9999, y: -9999 };

        const resize = () => {
            const r = host.getBoundingClientRect();
            W = r.width; H = r.height;
            cv.width = W * DPR; cv.height = H * DPR;
            cv.style.width = W + 'px'; cv.style.height = H + 'px';
            ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
            const density = Math.round(clamp((W * H) / 16000, 26, 90));
            pts = Array.from({ length: density }, () => ({
                x: Math.random() * W,
                y: Math.random() * H,
                vx: (Math.random() - .5) * .28,
                vy: (Math.random() - .5) * .28,
                r: Math.random() * 1.6 + .5
            }));
        };

        host.addEventListener('pointermove', e => {
            const r = host.getBoundingClientRect();
            mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top;
        });
        host.addEventListener('pointerleave', () => { mouse.x = mouse.y = -9999; });

        let visible = true;
        new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { threshold: 0 }).observe(host);

        const draw = () => {
            if (!visible || !W) return;
            ctx.clearRect(0, 0, W, H);

            for (const p of pts) {
                // leve atração pelo cursor
                const dxm = mouse.x - p.x, dym = mouse.y - p.y;
                const dm = Math.hypot(dxm, dym);
                if (dm < 170) { p.vx += (dxm / dm) * .0055; p.vy += (dym / dm) * .0055; }

                p.x += p.vx; p.y += p.vy;
                p.vx *= .992; p.vy *= .992;
                if (p.vx * p.vx + p.vy * p.vy < .002) {
                    p.vx += (Math.random() - .5) * .02;
                    p.vy += (Math.random() - .5) * .02;
                }
                if (p.x < 0 || p.x > W) p.vx *= -1;
                if (p.y < 0 || p.y > H) p.vy *= -1;
                p.x = clamp(p.x, 0, W); p.y = clamp(p.y, 0, H);

                ctx.beginPath();
                ctx.arc(p.x, p.y, p.r, 0, 6.2832);
                ctx.fillStyle = 'rgba(110,168,255,.42)';
                ctx.fill();
            }

            for (let i = 0; i < pts.length; i++) {
                for (let j = i + 1; j < pts.length; j++) {
                    const a = pts[i], b = pts[j];
                    const d = Math.hypot(a.x - b.x, a.y - b.y);
                    if (d < 128) {
                        const near = Math.hypot(mouse.x - a.x, mouse.y - a.y) < 190;
                        ctx.beginPath();
                        ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
                        ctx.strokeStyle = near
                            ? `rgba(47,111,237,${(1 - d / 128) * .42})`
                            : `rgba(120,150,210,${(1 - d / 128) * .13})`;
                        ctx.lineWidth = near ? 1 : .7;
                        ctx.stroke();
                    }
                }
            }
        };

        resize();
        window.addEventListener('resize', resize);
        onTick(draw);
    }

    /* =========================================================
       3. CURSOR CUSTOMIZADO
    ========================================================= */
    function customCursor(spot) {
        if (!FINE_POINTER || REDUCED) return;
        document.body.classList.add('has-pointer');
        const dot  = el('div', 'cur-dot');
        const ring = el('div', 'cur-ring', `<span class="cur-label">${tr('ui.view', 'ver')}</span>`);
        document.body.append(dot, ring);

        let mx = innerWidth / 2, my = innerHeight / 2;
        let rx = mx, ry = my, sx = mx, sy = my;

        addEventListener('pointermove', e => { mx = e.clientX; my = e.clientY; }, { passive: true });
        addEventListener('pointerdown', () => document.body.classList.add('cur-down'));
        addEventListener('pointerup',   () => document.body.classList.remove('cur-down'));
        document.addEventListener('mouseleave', () => document.body.classList.add('cur-hidden'));
        document.addEventListener('mouseenter', () => document.body.classList.remove('cur-hidden'));

        // Estados por elemento
        const LINK = 'a, button, input, textarea, .skill-chip, .stack-pill, .p-step, .channel-item';
        document.addEventListener('pointerover', e => {
            const t = e.target;
            if (t.closest && t.closest('[data-cur="view"]')) {
                document.body.classList.add('cur-view');
                const lbl = t.closest('[data-cur="view"]').dataset.curLabel;
                if (lbl) ring.querySelector('.cur-label').textContent = lbl;
            } else if (t.closest && t.closest(LINK)) {
                document.body.classList.add('cur-link');
            }
        });
        document.addEventListener('pointerout', e => {
            const t = e.target;
            if (t.closest && t.closest('[data-cur="view"]')) document.body.classList.remove('cur-view');
            if (t.closest && t.closest(LINK)) document.body.classList.remove('cur-link');
        });

        onTick(() => {
            dot.style.transform = `translate3d(${mx}px, ${my}px, 0)`;
            rx = lerp(rx, mx, .18); ry = lerp(ry, my, .18);
            ring.style.transform = `translate3d(${rx}px, ${ry}px, 0)`;
            if (spot) {
                sx = lerp(sx, mx, .055); sy = lerp(sy, my, .055);
                spot.style.setProperty('--sx', sx + 'px');
                spot.style.setProperty('--sy', sy + 'px');
            }
        });
    }

    /* =========================================================
       4. SPLIT TEXT (por palavra, preservando <br>, <em>, <strong>)
    ========================================================= */
    function splitText(node) {
        if (node.dataset.split === 'done') return;
        node.dataset.split = 'done';
        let idx = 0;

        const walk = parent => {
            Array.from(parent.childNodes).forEach(child => {
                if (child.nodeType === 3) {
                    const words = child.textContent.split(/(\s+)/);
                    const frag = document.createDocumentFragment();
                    words.forEach(w => {
                        if (!w.trim()) { frag.appendChild(document.createTextNode(w)); return; }
                        const outer = el('span', 'sw');
                        const inner = el('i', null, w);
                        inner.style.setProperty('--d', (idx++ * 0.045) + 's');
                        outer.appendChild(inner);
                        frag.appendChild(outer);
                    });
                    parent.replaceChild(frag, child);
                } else if (child.nodeType === 1 && child.tagName !== 'BR') {
                    walk(child);
                }
            });
        };
        walk(node);
    }

    /* =========================================================
       5. REVEAL ENGINE — atribuição automática + stagger
    ========================================================= */
    function revealEngine() {
        // Marca elementos automaticamente
        const auto = [
            ['.sec-label',                'up',    0],
            ['.sec-desc',                 'up',   .12],
            ['.about-text',               'up',   .06],
            ['.stack-row',                'up',   .05],
            ['.proj-featured',            'blur',  0],
            ['.tl-item',                  'rise',  0],
            ['.path-card',                'rise',  0],
            ['.contact-form-wrap',        'rise',  0],
            ['.contact-channels',         'up',    0],
            ['.marquee',                  'scale', 0],
            ['.hero-card',                'scale', 0],
            ['.process-rail',             'left',  0],
            ['.process-stage',            'scale', 0],
            ['.pcard',                    'rise',  0],
            ['.eng-row',                  'rise',  0],
            ['.term',                     'scale', 0],
            ['footer .inner, footer',     'up',    0]
        ];
        // Atraso escalonado entre irmãos (não pela página inteira)
        auto.forEach(([sel, kind, delay]) => {
            $$(sel).forEach(n => {
                if (n.hasAttribute('data-reveal')) return;
                const sibs = n.parentElement ? Array.from(n.parentElement.children).filter(c => c.matches(sel)) : [n];
                const i = Math.min(sibs.indexOf(n), 6);
                n.setAttribute('data-reveal', kind);
                n.style.setProperty('--d', (delay + i * 0.09) + 's');
            });
        });

        // Linha de abertura de cada seção
        if ('IntersectionObserver' in window) {
            const so = new IntersectionObserver(es => es.forEach(e => {
                if (!e.isIntersecting) return;
                e.target.classList.add('is-seen');
                so.unobserve(e.target);
            }), { rootMargin: '0px 0px -25% 0px' });
            $$('body > section[id]').forEach(s => so.observe(s));
        } else {
            $$('body > section[id]').forEach(s => s.classList.add('is-seen'));
        }

        // Títulos com split
        $$('.sec-title, .hero h1').forEach(h => {
            splitText(h);
            h.setAttribute('data-reveal', 'none');
            h.style.opacity = '1';
        });

        // Stagger interno das tags
        $$('.proj-tags').forEach(w => {
            $$('.proj-tag', w).forEach((c, i) => c.style.setProperty('--d', (i * 0.03) + 's'));
        });

        // Cards com tilt/spotlight
        $$('.proj-featured, .pcard, .path-card').forEach(c => c.classList.add('fx-card'));

        const targets = $$('[data-reveal], [data-clip], [data-split="done"]');
        if (!('IntersectionObserver' in window)) {
            targets.forEach(t => t.classList.add('is-in'));
            return;
        }
        const io = new IntersectionObserver((entries) => {
            entries.forEach(e => {
                if (e.isIntersecting) {
                    e.target.classList.add('is-in');
                    io.unobserve(e.target);
                }
            });
        }, { threshold: 0.12, rootMargin: '0px 0px -8% 0px' });
        targets.forEach(t => io.observe(t));
    }

    /* =========================================================
       6. TILT 3D + SPOTLIGHT
    ========================================================= */
    function tiltCards() {
        if (!FINE_POINTER || REDUCED) return;
        $$('.fx-card').forEach(card => {
            const strength = card.classList.contains('proj-featured') ? 3.2 : 7;
            card.addEventListener('pointermove', e => {
                const r = card.getBoundingClientRect();
                const px = (e.clientX - r.left) / r.width;
                const py = (e.clientY - r.top) / r.height;
                card.classList.add('is-tilting');
                card.style.setProperty('--px', (px * 100) + '%');
                card.style.setProperty('--py', (py * 100) + '%');
                card.style.setProperty('--ry', ((px - .5) * strength).toFixed(2) + 'deg');
                card.style.setProperty('--rx', ((.5 - py) * strength).toFixed(2) + 'deg');
            });
            card.addEventListener('pointerleave', () => {
                card.classList.remove('is-tilting');
                card.style.setProperty('--rx', '0deg');
                card.style.setProperty('--ry', '0deg');
            });
        });

        // Card do hero reage ao mouse global
        const hero = $('.hero'), hcard = $('.hero-card');
        if (hero && hcard) {
            hero.addEventListener('pointermove', e => {
                const r = hero.getBoundingClientRect();
                const px = (e.clientX - r.left) / r.width - .5;
                const py = (e.clientY - r.top) / r.height - .5;
                hcard.style.setProperty('--ry', (px * 12).toFixed(2) + 'deg');
                hcard.style.setProperty('--rx', (-py * 10).toFixed(2) + 'deg');
            });
            hero.addEventListener('pointerleave', () => {
                hcard.style.setProperty('--rx', '0deg');
                hcard.style.setProperty('--ry', '0deg');
            });
        }
    }

    /* =========================================================
       7. BOTÕES MAGNÉTICOS
    ========================================================= */
    function magnetic() {
        if (!FINE_POINTER || REDUCED) return;
        $$('.btn-main, .btn-ghost, .btn-submit, .nav-cta, .iframe-overlay-btn').forEach(b => {
            b.addEventListener('pointermove', e => {
                const r = b.getBoundingClientRect();
                const x = (e.clientX - r.left - r.width / 2) * .28;
                const y = (e.clientY - r.top - r.height / 2) * .38;
                b.style.setProperty('--mx', x.toFixed(1) + 'px');
                b.style.setProperty('--my', y.toFixed(1) + 'px');
            });
            b.addEventListener('pointerleave', () => {
                b.style.setProperty('--mx', '0px');
                b.style.setProperty('--my', '0px');
            });
        });
    }

    /* =========================================================
       8. SCROLL: progresso, navbar, link ativo, parallax, timeline
    ========================================================= */
    function scrollSystem() {
        const bar  = el('div', 'fx-progress');
        const top  = el('button', 'to-top', '<i class="fas fa-arrow-up"></i>');
        top.setAttribute('aria-label', tr('ui.top', 'Voltar ao topo'));
        document.body.append(bar, top);

        const nav = $('.navbar');
        const heroInner = $('.hero-inner > div:first-child');
        const timeline = $('.timeline');
        const sections = $$('section[id]');
        const navLinks = $$('.nav-links a[href^="#"]');
        const mcta = $('.m-cta');
        const contact = $('#contato');
        const WIDE = matchMedia('(min-width: 961px)').matches;
        let lastY = window.scrollY;

        top.addEventListener('click', () =>
            window.scrollTo({ top: 0, behavior: REDUCED ? 'auto' : 'smooth' }));

        const update = () => {
            const y = window.scrollY;
            const max = document.documentElement.scrollHeight - innerHeight;
            const p = max > 0 ? y / max : 0;

            bar.style.transform = `scaleX(${p})`;
            top.style.setProperty('--p', (p * 100).toFixed(1));
            top.classList.toggle('is-on', y > innerHeight * .8);
            if (mcta) {
                const inContact = contact && contact.getBoundingClientRect().top < innerHeight * .6;
                mcta.classList.toggle('is-on', y > innerHeight * .9 && !inContact);
            }

            if (nav) {
                nav.classList.toggle('is-stuck', y > 40);
                nav.classList.toggle('is-hidden', y > lastY && y > 420 && !nav.matches(':hover'));
            }

            // Parallax do texto do hero
            if (heroInner && !REDUCED && WIDE && y < innerHeight * 1.2) {
                heroInner.style.transform = `translate3d(0, ${y * 0.14}px, 0)`;
                heroInner.style.opacity = String(clamp(1 - y / (innerHeight * .85), 0, 1));
            }

            // Desenho da linha da timeline
            if (timeline) {
                const r = timeline.getBoundingClientRect();
                const prog = clamp((innerHeight * .78 - r.top) / r.height, 0, 1);
                timeline.style.setProperty('--tp', prog.toFixed(3));
            }

            // Link ativo
            let cur = '';
            sections.forEach(s => {
                if (s.getBoundingClientRect().top <= innerHeight * .35) cur = s.id;
            });
            navLinks.forEach(a =>
                a.classList.toggle('is-active', a.getAttribute('href') === '#' + cur));

            lastY = y;
        };
        update();
        addEventListener('scroll', update, { passive: true });
        addEventListener('resize', update);
    }

    /* =========================================================
       9. NARRATIVA PINNED (seção Processo)
       Uma cena SVG em 3 camadas que se monta conforme o scroll:
         data-draw="a b"       traço desenhado entre o progresso a e b
         data-show="a b [c d]" aparece entre a e b (e some entre c e d)
         data-fx="scale"       aparece crescendo em vez de subindo
         data-pulse="t"        anel de luz dispara quando o progresso passa t
         .jr-st[data-st=n]     etapa n: fica em foco enquanto é montada
       No desktop uma "câmera" percorre as etapas com zoom e inclinação
       3D e, no fim, se afasta para mostrar o fluxo inteiro.
    ========================================================= */
    // Fim de cada etapa: papel, computador+código, git, IA, nuvem, servidor, banco
    const STAGE_ENDS = [.14, .43, .57, .67, .77, .86, 1.01];

    // Câmera: [progresso, foco x, foco y, zoom, inclinação X°, giro Y°]
    const CAMERA = [
        [0.00, 112, 152, 1.85, 16, -16],
        [0.12, 118, 152, 1.75, 15, -13],
        [0.24, 396, 150, 1.55, 14,  -6],
        [0.40, 396, 128, 1.95, 10,   0],
        [0.52, 430, 378, 1.75, 16,   8],
        [0.63, 142, 385, 1.75, 18,  12],
        [0.74, 160, 560, 1.70, 20,   6],
        [0.83, 342, 555, 1.75, 20,  -2],
        [0.91, 472, 555, 1.75, 18,  -8],
        [0.99, 280, 330, 0.94, 20,  -9]
    ];

    function sceneRenderer(root) {
        const ease = t => 1 - Math.pow(1 - t, 3);
        const local = (p, a, b) => clamp((p - a) / (b - a), 0, 1);
        const parts = [];

        $$('[data-draw]', root).forEach(n => {
            const [a, b] = n.getAttribute('data-draw').split(/\s+/).map(Number);
            let len = 0;
            try { len = Math.ceil(n.getTotalLength()) + 1; } catch (e) { return; }
            n.style.strokeDasharray = len + ' ' + len;
            n.style.strokeDashoffset = len;
            let last = -1;
            parts.push(p => {
                const t = ease(local(p, a, b));
                if (t === last) return;
                last = t;
                n.style.strokeDashoffset = (len * (1 - t)).toFixed(1);
            });
        });

        $$('[data-show]', root).forEach(n => {
            const [a, b, c, d] = n.getAttribute('data-show').split(/\s+/).map(Number);
            const scale = n.getAttribute('data-fx') === 'scale';
            let last = -1;
            parts.push(p => {
                const tin = ease(local(p, a, b));
                const t = c != null ? tin * (1 - local(p, c, d)) : tin;
                if (t === last) return;
                last = t;
                n.style.opacity = t.toFixed(3);
                n.style.transform = scale
                    ? `scale(${(.3 + .7 * tin).toFixed(3)})`
                    : `translateY(${((1 - tin) * 12).toFixed(1)}px)`;
            });
        });

        // Anéis de luz: disparam ao cruzar o limite para a frente
        $$('[data-pulse]', root).forEach(n => {
            const at = Number(n.getAttribute('data-pulse'));
            let past = null;
            parts.push(p => {
                const now = p >= at;
                if (now === past) return;
                if (now && past === false) {
                    n.classList.remove('go');
                    void n.getBoundingClientRect();
                    n.classList.add('go');
                } else if (!now) {
                    n.classList.remove('go');
                }
                past = now;
            });
        });

        // Etapa em foco
        const stages = $$('.jr-st', root);
        let lastStage = -2;
        parts.push(p => {
            let s = STAGE_ENDS.findIndex(e => p < e);
            if (p > .94) s = -1;               // tudo pronto: nada esmaece
            if (s === lastStage) return;
            lastStage = s;
            root.classList.toggle('is-focus', s >= 0);
            stages.forEach(g => g.classList.toggle('is-cur', Number(g.getAttribute('data-st')) === s));
        });

        return p => {
            for (let i = 0; i < parts.length; i++) parts[i](p);
            root.classList.toggle('is-live', p > .94);
        };
    }

    // Interpola a câmera entre os quadros-chave com curva suave
    function cameraAt(p) {
        const smooth = t => t * t * (3 - 2 * t);
        let i = 0;
        while (i < CAMERA.length - 2 && p > CAMERA[i + 1][0]) i++;
        const A = CAMERA[i], B = CAMERA[i + 1];
        const t = smooth(clamp((p - A[0]) / (B[0] - A[0]), 0, 1));
        return A.map((v, k) => (k === 0 ? p : lerp(v, B[k], t)));
    }

    // Cena 3D (WebGL2): baixada só quando a seção se aproxima da tela.
    // Sem WebGL2, ou se o carregamento falhar, a cena SVG continua.
    function process3D(stage, track) {
        if (!stage || !('IntersectionObserver' in window)) return;
        let ok = false;
        try { ok = !!document.createElement('canvas').getContext('webgl2'); } catch (e) {}
        if (!ok) return;
        new IntersectionObserver((es, io) => {
            if (!es.some(e => e.isIntersecting)) return;
            io.disconnect();
            import(new URL('process3d.js', SCRIPT_URL).href)
                .then(m => m.mount({ stage, track, reduced: REDUCED }))
                .catch(() => {});
        }, { rootMargin: '900px 0px' }).observe(stage);
    }

    function processStory() {
        const track = $('.process-track');
        if (!track) return;
        const steps   = $$('.p-step', track);
        const barFill = $('.process-bar', track);
        const cam     = $('.jr-cam', track);
        const world   = $('.jr-world', track);
        if (!steps.length) return;
        const stage   = $('.process-stage', track);
        const svgRender = cam ? sceneRenderer(cam) : () => {};
        // a cena 3D (process3d.js) lê o progresso daqui
        const render = p => { track.procP = p; svgRender(p); };
        process3D(stage, track);
        const STOPS = [.33, .66];   // onde cada etapa do texto termina
        const MIDS  = [.16, .5, .84];

        const setActive = i => steps.forEach((s, k) => s.classList.toggle('is-on', k === i));
        const stepAt = p => (p < STOPS[0] ? 0 : p < STOPS[1] ? 1 : 2);
        setActive(0);

        const span = () => track.offsetHeight - innerHeight;
        steps.forEach((s, i) => s.addEventListener('click', () => {
            if (span() <= 0) return;
            const startY = window.scrollY + track.getBoundingClientRect().top;
            window.scrollTo({ top: startY + span() * MIDS[i], behavior: REDUCED ? 'auto' : 'smooth' });
        }));

        if (REDUCED) {
            steps.forEach(s => s.classList.add('is-on'));
            render(1);
            return;
        }

        // Celular: sem pin e sem câmera. A cena se desenha conforme ela
        // atravessa a tela, do momento em que aparece até estar inteira à vista.
        const mobile = matchMedia('(max-width: 860px)').matches;
        if (mobile) steps.forEach(s => s.classList.add('is-on'));
        const useCamera = !mobile && world;
        if (useCamera) cam.classList.add('has-camera');

        // Mouse inclina a cena de leve (só desktop)
        let mx = 0, my = 0, tmx = 0, tmy = 0;
        if (useCamera && FINE_POINTER) {
            cam.parentElement.addEventListener('pointermove', e => {
                const r = cam.getBoundingClientRect();
                tmx = clamp((e.clientX - r.left) / r.width * 2 - 1, -1, 1);
                tmy = clamp((e.clientY - r.top) / r.height * 2 - 1, -1, 1);
            });
            cam.parentElement.addEventListener('pointerleave', () => { tmx = 0; tmy = 0; });
        }

        const placeCamera = p => {
            if (stage && stage.classList.contains('is-3d')) return;
            const [, cx, cy, z, rx, ry] = cameraAt(p);
            const k = world.clientWidth / 560;
            world.style.transformOrigin = `${(cx / 5.6).toFixed(2)}% ${(cy / 6.4).toFixed(2)}%`;
            world.style.transform =
                `translate3d(${((280 - cx) * k).toFixed(1)}px, ${((320 - cy) * k).toFixed(1)}px, 0) ` +
                `rotateX(${(rx - my * 5).toFixed(2)}deg) rotateY(${(ry + mx * 7).toFixed(2)}deg) scale(${z.toFixed(3)})`;
        };

        let target = 0, cur = 0;
        const measure = () => {
            if (mobile) {
                if (!cam) return;
                const r = cam.getBoundingClientRect();
                target = clamp((innerHeight * .92 - r.top) / (r.height * 1.05), 0, 1);
                return;
            }
            const s = span();
            target = s > 0 ? clamp(-track.getBoundingClientRect().top / s, 0, 1) : 0;
        };
        measure();
        cur = target;
        render(cur);
        if (useCamera) placeCamera(cur);
        if (!mobile) setActive(stepAt(cur));
        addEventListener('scroll', measure, { passive: true });
        addEventListener('resize', () => { measure(); if (useCamera) placeCamera(cur); });

        onTick(() => {
            const d = target - cur;
            const moving = Math.abs(d) >= .0004;
            const tilting = useCamera && (Math.abs(tmx - mx) > .001 || Math.abs(tmy - my) > .001);
            if (!moving && !tilting) return;
            if (moving) {
                cur += d * .1;
                render(cur);
            }
            if (useCamera) {
                mx += (tmx - mx) * .08;
                my += (tmy - my) * .08;
                placeCamera(cur);
            }
            if (mobile) return;
            if (barFill) barFill.style.setProperty('--pp', cur.toFixed(3));
            setActive(stepAt(cur));
        });
    }

    /* =========================================================
       10. MARQUEE
    ========================================================= */
    function marquee() {
        const host = $('#stack-marquee');
        if (!host) return;
        const items = (host.dataset.items || '').split('|').filter(Boolean);
        const track = el('div', 'marquee-track');
        const build = () => items.forEach(t =>
            track.appendChild(el('span', null, `${t} <b>◆</b>`)));
        build(); build(); // duplicado para loop contínuo
        host.appendChild(track);
    }

    /* =========================================================
       11. SCROLL SUAVE COM EASING NOS ÂNCORAS
    ========================================================= */
    function smoothAnchors() {
        $$('a[href^="#"]').forEach(a => {
            a.addEventListener('click', e => {
                const id = a.getAttribute('href');
                if (!id || id === '#') return;
                const t = document.querySelector(id);
                if (!t) return;
                e.preventDefault();
                const y = window.scrollY + t.getBoundingClientRect().top - 84;
                window.scrollTo({ top: y, behavior: REDUCED ? 'auto' : 'smooth' });
            });
        });
    }

    /* =========================================================
       11b. TERMINAL — digita os comandos quando entra na tela
    ========================================================= */
    function terminal() {
        const term = $('.term');
        if (!term || REDUCED) return;
        const wait = ms => new Promise(r => setTimeout(r, ms));
        const spec = $$('[data-term]', term).map(l => ({ el: l, html: l.innerHTML, cmd: l.hasAttribute('data-cmd') }));
        spec.forEach(s => { s.el.innerHTML = ''; s.el.style.visibility = 'hidden'; });
        const run = async () => {
            for (const s of spec) {
                s.el.style.visibility = 'visible';
                if (s.cmd) {
                    for (let i = 1; i <= s.html.length; i++) { s.el.textContent = s.html.slice(0, i); await wait(26 + Math.random() * 34); }
                    await wait(280);
                } else {
                    s.el.innerHTML = s.html;
                    await wait(360);
                }
            }
        };
        new IntersectionObserver((es, io) => {
            if (es[0].isIntersecting) { io.disconnect(); run(); }
        }, { threshold: 0.4 }).observe(term);
    }

    /* =========================================================
       12. PRELOADER
    ========================================================= */
    function preloader(done) {
        // Troca de idioma e recarregamentos não repetem a cortina.
        const switching = window.I18N && I18N.consumeSwitchFlag();
        // A cortina aparece só na primeira visita da sessão
        let seen = false;
        try { seen = sessionStorage.getItem('preloaded') === '1'; sessionStorage.setItem('preloaded', '1'); } catch (e) {}
        if (REDUCED || switching || seen) { done(); return; }
        const pre = el('div', 'preloader');
        const mark = 'GUSTAVO'.split('').map((c, i) =>
            `<span style="animation-delay:${i * .05}s">${c}</span>`).join('') +
            `<span class="accent" style="animation-delay:.4s">.</span>`;
        pre.innerHTML =
            `<div class="pre-inner">
                <div class="pre-mark">${mark}</div>
                <div class="pre-bar"><i></i></div>
                <div class="pre-count">${tr('ui.loading', 'CARREGANDO')} <b>0</b>%</div>
             </div>
             <div class="pre-curtain"><i></i><i></i><i></i><i></i><i></i></div>`;
        document.body.appendChild(pre);
        document.body.classList.add('is-loading');

        const fill = $('.pre-bar i', pre), num = $('.pre-count b', pre);
        let v = 0, loaded = false, finished = false;
        window.addEventListener('load', () => { loaded = true; });

        const finish = () => {
            if (finished) return;
            finished = true;
            pre.classList.add('is-done');
            document.body.classList.remove('is-loading');
            done();
            setTimeout(() => { pre.classList.add('is-gone'); }, 60);
            setTimeout(() => pre.remove(), 2200);
        };

        const step = () => {
            const ceil = loaded ? 100 : 88;
            v = Math.min(ceil, v + Math.max(.6, (ceil - v) * .06));
            fill.style.width = v + '%';
            num.textContent = Math.round(v);
            if (v >= 99.5) { finish(); return; }
            if (!finished) requestAnimationFrame(step);
        };
        setTimeout(step, 380);
        // Travas de segurança: nunca deixar o usuário preso na cortina
        setTimeout(() => { loaded = true; }, 4000);
        setTimeout(finish, 6500);
    }

    /* =========================================================
       13. ENTRADA DO HERO
    ========================================================= */
    function heroIntro() {
        const seq = [
            '.hero-badge', '.hero h1', '.hero-sub', '.hero-actions', '.hero-card'
        ];
        seq.forEach((sel, i) => {
            const n = $(sel);
            if (!n) return;
            n.classList.remove('is-in');
            n.style.setProperty('--d', (i * .11) + 's');
            if (sel !== '.hero h1') {
                n.setAttribute('data-reveal', sel === '.hero-card' ? 'scale' : 'up');
                // força reflow para a transição valer
                void n.offsetWidth;
            }
            requestAnimationFrame(() => n.classList.add('is-in'));
        });
    }

    /* =========================================================
       BOOT
    ========================================================= */
    /* =========================================================
       MENU MOBILE
    ========================================================= */
    function mobileNav() {
        const nav = $('.navbar'), btn = $('.nav-toggle');
        if (!nav || !btn) return;
        const set = open => {
            nav.classList.toggle('nav-open', open);
            btn.setAttribute('aria-expanded', open ? 'true' : 'false');
        };
        btn.addEventListener('click', () => set(!nav.classList.contains('nav-open')));
        $$('.nav-links a', nav).forEach(a => a.addEventListener('click', () => set(false)));
        document.addEventListener('keydown', e => { if (e.key === 'Escape') set(false); });
        document.addEventListener('click', e => { if (!nav.contains(e.target)) set(false); });
    }

    function boot() {
        const spot = buildAmbience();
        particleNet($('.hero'));
        customCursor(spot);
        marquee();
        revealEngine();
        tiltCards();
        magnetic();
        scrollSystem();
        mobileNav();
        processStory();
        terminal();
        smoothAnchors();
        loop();
        preloader(() => setTimeout(heroIntro, 120));
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot);
    } else {
        boot();
    }
})();
