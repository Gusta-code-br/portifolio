/* =============================================================
   Cena 3D da seção "Como eu entrego" (Three.js / WebGL2)
   Fonte deste arquivo → bundle em assets/process3d.js:
       npm run build:3d
   O progresso do scroll (0 → 1) vem de motion.js em track.procP.
   Mesmo roteiro da cena SVG: papel → computador e código → git →
   IA → nuvem → servidor → banco; a câmera passa por cada etapa e
   no fim se afasta para mostrar o fluxo inteiro.
   ============================================================= */
import {
    WebGLRenderer, Scene, PerspectiveCamera, Group, Mesh, LineSegments, Points, Sprite,
    BoxGeometry, CylinderGeometry, ConeGeometry, SphereGeometry, IcosahedronGeometry,
    TorusGeometry, RingGeometry, PlaneGeometry, ExtrudeGeometry, EdgesGeometry, TubeGeometry,
    BufferGeometry, Float32BufferAttribute, Shape, CubicBezierCurve3, Vector3, Color, Object3D,
    InstancedMesh, MeshStandardMaterial, MeshBasicMaterial, LineBasicMaterial, PointsMaterial,
    SpriteMaterial, ShaderMaterial, CanvasTexture, HemisphereLight, DirectionalLight, PointLight,
    SRGBColorSpace, NeutralToneMapping, AdditiveBlending, PMREMGenerator, BackSide, DoubleSide,
    MeshPhysicalMaterial, ShadowMaterial, PCFShadowMap, WebGLRenderTarget, HalfFloatType,
    OrthographicCamera, NoBlending, Vector2
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const C = {
    accent: 0x3a7afe, accent2: 0x80b3ff, green: 0x34d399, claude: 0xe8885f,
    body: 0x1a2233, body2: 0x232d42, paper: 0x2a3650
};
const PI = Math.PI, DEG = PI / 180;
const clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v);
const win = (p, a, b) => clamp01((p - a) / (b - a));
const lerp = (a, b, t) => a + (b - a) * t;
const easeOut = t => 1 - Math.pow(1 - t, 3);
const easeBack = t => 1 + 2.70158 * Math.pow(t - 1, 3) + 1.70158 * Math.pow(t - 1, 2);
const smooth = t => t * t * (3 - 2 * t);

// Onde cada etapa fica no tabuleiro (mesma disposição da cena SVG)
const POS = {
    paper:  [-4.7, -5.0], pc:     [3.2, -5.3], git: [4.2, 1.25], ai: [-3.9, 1.5],
    cloud:  [-3.6, 6.5],  server: [1.7, 6.1],  db:  [5.4, 6.1]
};

// Câmera: [progresso, alvo x, y, z, distância, giro°, elevação°]
const KEYS = [
    [0.00, -4.6, 0.3, -5.0, 7.4, -24, 50],
    [0.12, -4.3, 0.3, -5.0, 8.0, -14, 44],
    [0.24,  3.2, 1.4, -5.0, 10.5, -12, 24],
    [0.40,  3.2, 1.95, -5.3, 8.2,  0, 9],
    [0.52,  4.2, 1.3,  1.3, 9.2,  14, 22],
    [0.63, -3.9, 1.5,  1.5, 8.8, -14, 20],
    [0.74, -3.6, 1.3,  6.5, 8.6, -12, 24],
    [0.83,  1.7, 1.2,  6.1, 8.6,   4, 22],
    [0.91,  5.2, 0.9,  6.1, 8.2,  16, 24],
    [0.99,  0.7, 0.0,  1.0, 29.0, -8, 52]
];

function cameraAt(p, out) {
    let i = 0;
    while (i < KEYS.length - 2 && p > KEYS[i + 1][0]) i++;
    const A = KEYS[i], B = KEYS[i + 1];
    const t = smooth(clamp01((p - A[0]) / (B[0] - A[0])));
    for (let k = 1; k < 7; k++) out[k] = k === 4 ? Math.exp(lerp(Math.log(A[k]), Math.log(B[k]), t)) : lerp(A[k], B[k], t);
    return out;
}

/* ---------- texturas desenhadas em canvas ---------- */
function canvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return [c, c.getContext('2d')];
}
let ANISO = 4;
function tex(c) {
    const t = new CanvasTexture(c);
    t.colorSpace = SRGBColorSpace;
    t.anisotropy = ANISO;
    return t;
}
function radialTex(inner, outer) {
    const [c, g] = canvas(128, 128);
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, inner); gr.addColorStop(1, outer);
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    return tex(c);
}

function textSprite(text, { color = '#9aa3b8', dot = '#3a7afe', h = 0.36, weight = 500 } = {}) {
    const fs = 84, padX = 30, H = 136;
    const font = `${weight} ${fs}px "Space Grotesk", Inter, system-ui, sans-serif`;
    let [c, g] = canvas(8, 8);
    g.font = font;
    const w = Math.ceil(g.measureText(text).width) + padX * 2 + (dot ? 44 : 0);
    [c, g] = canvas(w + (dot ? 14 : 0), H);
    g.font = font; g.textBaseline = 'middle';
    let x = padX;
    if (dot) {
        g.fillStyle = dot; g.shadowColor = dot; g.shadowBlur = 20;
        g.beginPath(); g.arc(x + 12, H / 2, 12, 0, PI * 2); g.fill();
        g.shadowBlur = 0; x += 58;
    }
    g.fillStyle = color; g.fillText(text, x, H / 2 + 3);
    const m = new SpriteMaterial({ map: tex(c), transparent: true, depthWrite: false, opacity: 0 });
    const s = new Sprite(m);
    s.scale.set(h * c.width / H, h, 1);
    s.renderOrder = 10;
    return s;
}

// Ambiente simples para os metais terem o que refletir: céu escuro e três softboxes
function makeEnv(renderer) {
    const s = new Scene();
    s.add(new Mesh(new SphereGeometry(30, 32, 16), new ShaderMaterial({
        side: BackSide,
        vertexShader: `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
        fragmentShader: `varying vec3 vP; void main(){ float h = vP.y * .5 + .5;
            gl_FragColor = vec4(mix(vec3(.012,.015,.025), vec3(.09,.14,.26), smoothstep(.4, 1., h)), 1.); }`
    })));
    const box = (w, h, color, k, x, y, z) => {
        const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(color).multiplyScalar(k), side: DoubleSide }));
        m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m);
    };
    box(12, 7, 0xffffff, 2.2, -7, 14, 9);
    box(7, 14, C.accent, 3.5, 16, 4, -7);
    box(6, 9, C.green, 1.2, -16, 3, -5);
    box(18, 3, 0x9cc0ff, .8, 0, 6, 18);
    const band = new Mesh(new CylinderGeometry(26, 26, 7, 48, 1, true), new MeshBasicMaterial({ color: new Color(0x3a5a8c).multiplyScalar(.9), side: BackSide }));
    band.position.y = 2; s.add(band);
    const pm = new PMREMGenerator(renderer);
    const env = pm.fromScene(s, .03).texture;
    pm.dispose();
    return env;
}

/* ---------- materiais ---------- */
const bodyMat = (color = C.body, o = {}) => new MeshPhysicalMaterial({ color, metalness: .5, roughness: .36, clearcoat: .35, clearcoatRoughness: .25, ...o });
const nodeMat = color => new MeshPhysicalMaterial({ color, emissive: color, emissiveIntensity: .7, metalness: .1, roughness: .25, clearcoat: 1, clearcoatRoughness: .1 });
// Caixa com cantos arredondados; o contorno usa a caixa reta equivalente
function rbox(w, h, d, r = .04, seg = 3) {
    const g = new RoundedBoxGeometry(w, h, d, seg, r);
    g.userData.sharp = new BoxGeometry(w, h, d);
    return g;
}
const glowMat = (color, intensity = 1.6) => new MeshStandardMaterial({
    color, emissive: color, emissiveIntensity: intensity, metalness: 0, roughness: .4, toneMapped: false
});
function addEdges(mesh, color = C.accent2, opacity = .28) {
    const m = new LineBasicMaterial({ color, transparent: true, opacity, toneMapped: false });
    mesh.add(new LineSegments(new EdgesGeometry(mesh.geometry.userData.sharp || mesh.geometry, 28), m));
    return m;
}
function roundRect(w, h, r) {
    const s = new Shape(), x = -w / 2, y = -h / 2;
    s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
    s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
    s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
    return s;
}

/* ---------- pós-processamento ----------
   Cena em HDR (meio-float, MSAA) → filtro de brilho → cadeia de mips
   (downsample de 13 amostras / upsample em tenda) → composição com tone
   mapping, conversão sRGB e dithering. O alfa sai da cena + brilho, então
   o canvas continua transparente sobre o fundo da página. */
function makePost(renderer, mobile) {
    const ext = renderer.extensions;
    if (!ext.has('EXT_color_buffer_float') && !ext.has('EXT_color_buffer_half_float')) return null;
    const rt = (o = {}) => new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false, ...o });
    const sceneRT = rt({ depthBuffer: true, samples: mobile ? 2 : 4 });
    const N = mobile ? 4 : 5;
    const mips = Array.from({ length: N + 1 }, () => rt());
    const tri = new BufferGeometry();
    tri.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    tri.setAttribute('uv', new Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    const quad = new Mesh(tri);
    quad.frustumCulled = false;
    const fs = new Scene();
    fs.add(quad);
    const ortho = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;
    const HEAD = `uniform sampler2D tMap; uniform vec2 uTexel; varying vec2 vUv;
        vec3 t(vec2 o){ return texture2D(tMap, vUv + o * uTexel).rgb; }`;
    const mat = (frag, uniforms = {}, o = {}) => new ShaderMaterial({
        vertexShader: VS, fragmentShader: HEAD + frag, depthTest: false, depthWrite: false,
        blending: NoBlending, toneMapped: false,
        uniforms: { tMap: { value: null }, uTexel: { value: new Vector2() }, ...uniforms }, ...o
    });
    const prefilter = mat(`uniform float uThreshold, uKnee;
        void main(){
            vec3 c = (t(vec2(-1.,-1.)) + t(vec2(1.,-1.)) + t(vec2(-1.,1.)) + t(vec2(1.,1.))) * .25;
            float br = max(c.r, max(c.g, c.b));
            float rq = clamp(br - uThreshold + uKnee, 0., 2. * uKnee); rq = rq * rq / (4. * uKnee + 1e-4);
            c *= max(rq, br - uThreshold) / max(br, 1e-4);
            gl_FragColor = vec4(min(c, vec3(10.)), 1.);
        }`, { uThreshold: { value: .92 }, uKnee: { value: .4 } });
    const down = mat(`void main(){
            vec3 a = t(vec2(-2.,-2.)), b = t(vec2(0.,-2.)), c = t(vec2(2.,-2.));
            vec3 d = t(vec2(-1.,-1.)), e = t(vec2(1.,-1.));
            vec3 f = t(vec2(-2.,0.)), g = t(vec2(0.)), h = t(vec2(2.,0.));
            vec3 i = t(vec2(-1.,1.)), j = t(vec2(1.,1.));
            vec3 k = t(vec2(-2.,2.)), l = t(vec2(0.,2.)), m = t(vec2(2.,2.));
            gl_FragColor = vec4((d + e + i + j) * .125 + (a + b + f + g + b + c + g + h + f + g + k + l + g + h + l + m) * .03125, 1.);
        }`);
    const up = mat(`uniform float uWeight;
        void main(){
            vec3 s = t(vec2(-1.,-1.)) + t(vec2(1.,-1.)) + t(vec2(-1.,1.)) + t(vec2(1.,1.))
                   + 2. * (t(vec2(0.,-1.)) + t(vec2(-1.,0.)) + t(vec2(1.,0.)) + t(vec2(0.,1.))) + 4. * t(vec2(0.));
            gl_FragColor = vec4(s / 16. * uWeight, 1.);
        }`, { uWeight: { value: .72 } }, { blending: AdditiveBlending, transparent: true });
    const comp = mat(`uniform sampler2D tBloom; uniform float uStrength, uTime;
        float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        void main(){
            vec4 sc = texture2D(tMap, vUv);
            vec3 b = texture2D(tBloom, vUv).rgb * uStrength;
            gl_FragColor = vec4(sc.rgb + b, clamp(sc.a + max(b.r, max(b.g, b.b)), 0., 1.));
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
            gl_FragColor.rgb += (hash(gl_FragCoord.xy + fract(uTime) * 61.) - .5) / 255. * step(.004, gl_FragColor.a);
        }`, { tBloom: { value: null }, uStrength: { value: mobile ? .55 : .7 }, uTime: { value: 0 } }, { toneMapped: true });

    const size = new Vector2();
    const pass = (m, src, target) => {
        quad.material = m;
        m.uniforms.tMap.value = src.texture;
        m.uniforms.uTexel.value.set(1 / src.width, 1 / src.height);
        renderer.setRenderTarget(target);
        renderer.render(fs, ortho);
    };
    return {
        setSize() {
            renderer.getDrawingBufferSize(size);
            sceneRT.setSize(size.x, size.y);
            mips.forEach((m, i) => m.setSize(Math.max(1, Math.ceil(size.x / 2 ** (i + 1))), Math.max(1, Math.ceil(size.y / 2 ** (i + 1)))));
        },
        render(scene, camera, time) {
            renderer.setRenderTarget(sceneRT);
            renderer.clear();
            renderer.render(scene, camera);
            pass(prefilter, sceneRT, mips[0]);
            for (let i = 1; i <= N; i++) pass(down, mips[i - 1], mips[i]);
            for (let i = N; i >= 1; i--) pass(up, mips[i], mips[i - 1]);
            comp.uniforms.tBloom.value = mips[0].texture;
            comp.uniforms.uTime.value = time;
            pass(comp, sceneRT, null);
        }
    };
}

export async function mount(opts) {
    if (document.fonts && document.fonts.load) {
        await Promise.all(['500 64px "Space Grotesk"', '400 27px "JetBrains Mono"']
            .map(f => document.fonts.load(f).catch(() => {})));
    }
    return build(opts);
}

function build({ stage, track, reduced = false }) {
    let renderer;
    try {
        renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch (e) { return false; }
    if (!renderer.capabilities.isWebGL2) { renderer.dispose(); return false; }

    const mobile = matchMedia('(max-width: 860px)').matches;
    const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, mobile ? 1.6 : 1.8));
    renderer.toneMapping = NeutralToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.outputColorSpace = SRGBColorSpace;
    renderer.setClearColor(0x000000, 0);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFShadowMap;
    ANISO = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const post = makePost(renderer, mobile);
    renderer.autoClear = !post;

    const cv = renderer.domElement;
    cv.className = 'p3d';
    const svg = stage.querySelector('.jr-scene');
    cv.setAttribute('role', 'img');
    if (svg) cv.setAttribute('aria-label', svg.getAttribute('aria-label') || '');

    const scene = new Scene();
    scene.environment = makeEnv(renderer);
    scene.environmentIntensity = .85;
    const camera = new PerspectiveCamera(36, 560 / 640, .1, 120);

    const tags = Array.from(stage.querySelectorAll('.jr-tag')).map(t => t.textContent.trim());
    const liveTxt = (stage.querySelector('.jr-live') || {}).textContent || '● live';

    const parts = [];   // funções (p, tempo) chamadas a cada quadro
    const glowT = radialTex('rgba(255,255,255,1)', 'rgba(255,255,255,0)');
    const shadowT = radialTex('rgba(0,0,0,.85)', 'rgba(0,0,0,0)');

    /* ---------- luz ---------- */
    scene.add(new HemisphereLight(0x9cc0ff, 0x05070a, .6));
    const key = new DirectionalLight(0xffffff, 1.7);
    key.position.set(-9, 18, 13.5);
    key.target.position.set(.6, 0, 1);
    key.castShadow = true;
    key.shadow.mapSize.set(mobile ? 1024 : 2048, mobile ? 1024 : 2048);
    Object.assign(key.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 4, far: 48 });
    key.shadow.bias = -.0004;
    key.shadow.normalBias = .025;
    key.shadow.radius = 5;
    scene.add(key, key.target);
    const shadowFloor = new Mesh(new PlaneGeometry(46, 46), new ShadowMaterial({ opacity: .5, depthWrite: false }));
    shadowFloor.rotation.x = -PI / 2; shadowFloor.position.y = .004;
    shadowFloor.receiveShadow = true;
    scene.add(shadowFloor);
    const rim = new DirectionalLight(C.accent, 2.0);
    rim.position.set(7, 5, -10);
    scene.add(rim);

    /* ---------- chão: pontos que somem nas bordas ---------- */
    const floor = new Mesh(new PlaneGeometry(46, 46), new ShaderMaterial({
        transparent: true, depthWrite: false,
        uniforms: { uColor: { value: new Color(C.accent2) }, uLive: { value: 0 } },
        vertexShader: `varying vec3 vW;
            void main(){ vec4 w = modelMatrix * vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: `uniform vec3 uColor; uniform float uLive; varying vec3 vW;
            void main(){
                vec2 q = vW.xz / .55; vec2 c = fract(q) - .5; float d = length(c);
                float aa = fwidth(d) * 1.2;
                float dotv = 1. - smoothstep(.055 - aa, .055 + aa, d);
                float r = length(vW.xz - vec2(.4, .9));
                float fade = 1. - smoothstep(4.5, 13.5, r);
                float glow = (1. - smoothstep(0., 11., r)) * (.07 + .05 * uLive);
                gl_FragColor = vec4(uColor, (dotv * .26 + glow) * fade);
            }`
    }));
    floor.rotation.x = -PI / 2;
    scene.add(floor);

    function shadow(x, z, sx, sz, a, b) {
        const m = new MeshBasicMaterial({ map: shadowT, transparent: true, depthWrite: false, opacity: 0 });
        const s = new Mesh(new PlaneGeometry(sx, sz), m);
        s.rotation.x = -PI / 2; s.position.set(x, .012, z);
        scene.add(s);
        parts.push(p => { m.opacity = .5 * easeOut(win(p, a, b)); });
    }

    // Faz um objeto surgir com um "pop" (ou caindo) e acende o contorno durante a montagem
    function appear(obj, a, b, { drop = 0, edges = [], rest = .28, from = .001 } = {}) {
        const y0 = obj.position.y, s0 = obj.scale.clone();
        let last = -1;
        parts.push(p => {
            const t = win(p, a, b);
            if (t === last) return;
            last = t;
            obj.visible = t > 0;
            if (!obj.visible) return;
            if (drop) {
                obj.position.y = y0 + (1 - easeOut(t)) * drop;
                const k = lerp(.7, 1, easeOut(t));
                obj.scale.set(s0.x * k, s0.y * k, s0.z * k);
            } else {
                const k = from + (1 - from) * (t >= 1 ? 1 : easeBack(t));
                obj.scale.set(s0.x * k, s0.y * k, s0.z * k);
            }
            const glow = t > 0 && t < 1 ? Math.sin(PI * t) : 0;
            for (const m of edges) m.opacity = rest + (1 - rest) * glow;
        });
    }

    function label(i, x, z, a, b, opts) {
        if (!tags[i]) return;
        const s = textSprite(tags[i], { h: mobile ? .62 : .4, ...opts });
        s.position.set(x, .3, z);
        scene.add(s);
        parts.push(p => { s.material.opacity = easeOut(win(p, a, b)); });
    }

    function padRing(parent, r, a, b, sz = 1) {
        const m = new MeshBasicMaterial({ color: C.accent2, transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
        const ring = new Mesh(new RingGeometry(r - .035, r, 96), m);
        ring.rotation.x = -PI / 2; ring.position.y = .02; ring.scale.set(1, sz, 1);
        const gm = new MeshBasicMaterial({ map: glowT, color: C.accent, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false });
        const glow = new Mesh(new PlaneGeometry(r * 2.4, r * 2.4 * sz), gm);
        glow.rotation.x = -PI / 2; glow.position.y = .015;
        parent.add(ring, glow);
        parts.push(p => { const t = easeOut(win(p, a, b)); m.opacity = .5 * t; gm.opacity = .16 * t; });
    }

    function pulse(at, x, z, r) {
        const m = new MeshBasicMaterial({ color: C.accent2, transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
        const ring = new Mesh(new RingGeometry(.94, 1, 64), m);
        ring.rotation.x = -PI / 2; ring.position.set(x, .03, z);
        ring.visible = false;
        scene.add(ring);
        let past = null, start = -1;
        parts.push((p, time) => {
            const now = p >= at;
            if (now !== past) {
                if (now && past === false) start = time;
                if (!now) start = -1;
                past = now;
            }
            const k = start < 0 ? 1 : (time - start) / 1.4;
            ring.visible = k < 1;
            if (!ring.visible) return;
            const e = easeOut(k);
            ring.scale.setScalar(r * lerp(.35, 2.1, e));
            m.opacity = .95 * (1 - e);
        });
    }

    /* =========================================================
       1. PAPEL — pilha de folhas e o rascunho desenhado a lápis
    ========================================================= */
    {
        const [px, pz] = POS.paper;
        const g = new Group();
        g.position.set(px, 0, pz); g.rotation.y = .14;
        scene.add(g);
        const W = 2.4, D = 3.0;
        const sheetMat = new MeshStandardMaterial({ color: C.paper, roughness: .88, metalness: .04 });
        const sheets = [[.03, .08, .06, .03, .00, .04], [.075, -.04, .02, -.02, .01, .05], [.12, 0, 0, 0, .02, .07]];
        let topSheet;
        sheets.forEach(([y, ox, oz, ry, a, b], i) => {
            const m = new Mesh(new BoxGeometry(W, .035, D), sheetMat);
            topSheet = m;
            m.position.set(ox, y, oz); m.rotation.y = ry;
            const e = addEdges(m, C.accent2, i === 2 ? .3 : .12);
            g.add(m);
            appear(m, a, b, { drop: 1.4, edges: [e], rest: i === 2 ? .3 : .12 });
        });

        // rascunho do escopo: traços em coordenadas da folha (0..1), como na cena SVG
        const strokes = [
            { c: '#80b3ff', pts: [[.1, .085], [.9, .085], [.9, .165], [.1, .165], [.1, .085]] },
            { c: '#80b3ff', pts: [[.1, .205], [.3125, .205], [.3125, .705], [.1, .705], [.1, .205]] },
            { c: '#80b3ff', pts: [[.3625, .205], [.9, .205], [.9, .405], [.3625, .405], [.3625, .205]] },
            { c: '#80b3ff', pts: [[.3625, .465], [.9, .465]] },
            { c: '#80b3ff', pts: [[.3625, .525], [.8125, .525]] },
            { c: '#80b3ff', pts: [[.3625, .585], [.8625, .585]] },
            { c: '#34d399', pts: [[.3625, .915], [.475, .805], [.5875, .845], [.7, .725], [.8875, .765]] },
            { c: '#80b3ff', pts: [[.1, .755], [.3125, .935]] },
            { c: '#80b3ff', pts: [[.3125, .755], [.1, .935]] }
        ];
        const seg = [];
        let total = 0;
        strokes.forEach((s, si) => s.pts.forEach((q, k) => {
            if (!k) return;
            const a = s.pts[k - 1], len = Math.hypot((q[0] - a[0]) * W, (q[1] - a[1]) * D);
            seg.push({ si, a, b: q, len, at: total });
            total += len;
        }));
        const [sc, sg] = canvas(1024, 1280);
        sg.setTransform(2, 0, 0, 2, 0, 0);
        const sTex = tex(sc);
        const top = new Mesh(new PlaneGeometry(W, D), new MeshBasicMaterial({ map: sTex, transparent: true, toneMapped: false, depthWrite: false }));
        top.rotation.x = -PI / 2; top.position.y = .019;
        topSheet.add(top);
        const pen = [0, 0];
        let lastQ = -1;
        const drawSketch = t => {
            const q = Math.round(t * 240);
            if (q === lastQ) return;
            lastQ = q;
            const upto = total * q / 240;
            sg.clearRect(0, 0, 512, 640);
            sg.lineWidth = 5; sg.lineCap = 'round'; sg.lineJoin = 'round';
            pen[0] = seg[0].a[0]; pen[1] = seg[0].a[1];
            for (const s of seg) {
                if (s.at >= upto) break;
                const k = Math.min(1, (upto - s.at) / s.len);
                const x = lerp(s.a[0], s.b[0], k), y = lerp(s.a[1], s.b[1], k);
                sg.strokeStyle = strokes[s.si].c;
                sg.shadowColor = strokes[s.si].c; sg.shadowBlur = 8;
                sg.beginPath(); sg.moveTo(s.a[0] * 512, s.a[1] * 640); sg.lineTo(x * 512, y * 640); sg.stroke();
                pen[0] = x; pen[1] = y;
            }
            sTex.needsUpdate = true;
        };
        parts.push(p => { const t = win(p, .03, .12); top.visible = t > 0; drawSketch(t); });

        // lápis que segue a ponta do traço
        const pencil = new Group();
        const bodyP = new Mesh(new CylinderGeometry(.065, .065, 1.25, 6), bodyMat(C.accent, { metalness: .3, roughness: .35 }));
        bodyP.position.y = .78;
        const wood = new Mesh(new ConeGeometry(.065, .2, 6), new MeshStandardMaterial({ color: 0xd8c3a0, roughness: .8 }));
        wood.position.y = .1; wood.rotation.x = PI;
        const lead = new Mesh(new ConeGeometry(.025, .06, 6), new MeshStandardMaterial({ color: 0x1a1d24 }));
        lead.position.y = .02; lead.rotation.x = PI;
        const cap = new Mesh(new CylinderGeometry(.067, .067, .12, 6), bodyMat(0x9aa3b8, { metalness: .8, roughness: .3 }));
        cap.position.y = 1.44;
        pencil.add(bodyP, wood, lead, cap);
        pencil.rotation.set(.5, 0, -.55);
        const pw = new Group();
        pw.add(pencil);
        g.add(pw);
        parts.push(p => {
            const t = win(p, .01, .04) * (1 - win(p, .11, .14));
            pw.visible = t > 0;
            if (!pw.visible) return;
            pw.position.set((pen[0] - .5) * W, .14 + (1 - easeOut(t)) * 1.2, (pen[1] - .5) * D);
            pw.scale.setScalar(Math.max(.001, easeOut(t)));
        });
        shadow(px + .05, pz + .05, 3.4, 4, .0, .06);
        label(0, px, pz + 2.25, .04, .08);
        pulse(.12, px, pz, 1.7);
    }

    /* =========================================================
       2. COMPUTADOR — monitor, teclado e o código sendo digitado
    ========================================================= */
    const screenLight = new PointLight(C.accent, 0, 9, 1.6);
    {
        const [px, pz] = POS.pc;
        const g = new Group();
        g.position.set(px, 0, pz);
        scene.add(g);
        const SW = 3.62, SH = 2.17;

        const monitor = new Group();
        monitor.position.y = 2.05;
        g.add(monitor);
        const bezel = new Mesh(new ExtrudeGeometry(roundRect(3.9, 2.45, .14), { depth: .12, bevelEnabled: true, bevelThickness: .03, bevelSize: .03, bevelSegments: 3, curveSegments: 6 }), bodyMat(C.body2));
        bezel.position.z = -.06;
        const back = new Mesh(rbox(3.3, 1.9, .26, .08), bodyMat(C.body));
        back.position.z = -.24;
        const eB = addEdges(bezel), eK = addEdges(back, C.accent2, .14);
        monitor.add(bezel, back);
        appear(monitor, .14, .21, { edges: [eB, eK] });

        const neck = new Mesh(rbox(.3, .8, .14, .05), bodyMat(C.body2, { metalness: .7, roughness: .3 }));
        neck.position.set(0, .42, -.26);
        const base = new Mesh(rbox(1.4, .06, .85, .028), bodyMat(C.body2, { metalness: .7, roughness: .3 }));
        base.position.set(0, .03, -.2);
        const stand = new Group();
        stand.add(neck, base);
        const eN = addEdges(neck, C.accent2, .18), eA = addEdges(base, C.accent2, .18);
        g.add(stand);
        appear(stand, .20, .24, { edges: [eN, eA], rest: .18 });

        // teclado com teclas de verdade
        const kb = new Group();
        kb.position.set(0, .05, 1.35);
        const kbBody = new Mesh(rbox(2.7, .08, .9, .035), bodyMat(C.body2, { metalness: .6, roughness: .32 }));
        const eKb = addEdges(kbBody, C.accent2, .2);
        kb.add(kbBody);
        const keys = new InstancedMesh(new RoundedBoxGeometry(.16, .05, .15, 2, .02), bodyMat(0x2b3550, { metalness: .2, roughness: .55, clearcoat: 0 }), 13 * 4);
        const d = new Object3D();
        for (let r = 0, n = 0; r < 4; r++) for (let k = 0; k < 13; k++, n++) {
            d.position.set(-1.15 + k * .19 + (r % 2) * .05, .06, -.29 + r * .19);
            d.updateMatrix(); keys.setMatrixAt(n, d.matrix);
        }
        kb.add(keys);
        g.add(kb);
        appear(kb, .23, .28, { drop: 1, edges: [eKb], rest: .2 });

        // tela: editor desenhado em canvas
        const [cc, cg] = canvas(1536, 921);
        cg.setTransform(1.5, 0, 0, 1.5, 0, 0);
        const cTex = tex(cc);
        const scrMat = new MeshBasicMaterial({ map: cTex, toneMapped: false });
        const scr = new Mesh(new PlaneGeometry(SW, SH), scrMat);
        scr.position.z = .1;
        monitor.add(scr);
        const [gc, gg] = canvas(512, 320);
        const gl = gg.createLinearGradient(0, 0, 512, 320);
        gl.addColorStop(0, 'rgba(255,255,255,0)'); gl.addColorStop(.38, 'rgba(255,255,255,.07)');
        gl.addColorStop(.46, 'rgba(255,255,255,.015)'); gl.addColorStop(1, 'rgba(255,255,255,0)');
        gg.fillStyle = gl; gg.fillRect(0, 0, 512, 320);
        const glass = new Mesh(new PlaneGeometry(SW, SH), new MeshBasicMaterial({ map: tex(gc), transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false }));
        glass.position.z = .106;
        monitor.add(glass);
        parts.push(p => { glass.visible = scr.visible; });
        screenLight.position.set(0, 2.1, 1.6);
        g.add(screenLight);

        const COL = { kw: '#6ea8ff', id: '#dfe5f1', fn: '#e8885f', str: '#34d399', ty: '#7dd3fc', p: '#9aa3b8' };
        const CODE = [
            [['import', 'kw'], [' { ', 'p'], ['sefaz', 'id'], [', ', 'p'], ['whatsapp', 'id'], [' } ', 'p'], ['from', 'kw'], [" './integrations'", 'str']],
            [],
            [['export async function', 'kw'], [' closeOrder', 'fn'], ['(', 'p'], ['order', 'id'], [': ', 'p'], ['Order', 'ty'], [') {', 'p']],
            [['  const', 'kw'], [' nfe ', 'id'], ['= ', 'p'], ['await', 'kw'], [' sefaz.', 'id'], ['authorize', 'fn'], ['(order)', 'p']],
            [['  await', 'kw'], [' whatsapp.', 'id'], ['send', 'fn'], ['(order.customer, nfe.pdf)', 'p']],
            [['  return', 'kw'], [' db.invoice.', 'id'], ['create', 'fn'], ['({ data: nfe })', 'p']],
            [['}', 'p']]
        ];
        const totalChars = CODE.reduce((n, l) => n + l.reduce((m, t) => m + t[0].length, 0) + 1, 0);
        const MONO = '"JetBrains Mono", ui-monospace, Menlo, monospace';
        let sig = '';
        const drawScreen = (p, time) => {
            const typed = Math.floor(win(p, .30, .41) * totalChars);
            const caret = p >= .29 && (Math.floor(time * 2) % 2 === 0 || (typed > 0 && typed < totalChars));
            const cl = Math.round(win(p, .35, .40) * 20), lv = Math.round(win(p, .94, .97) * 20);
            const s = `${typed}|${caret}|${cl}|${lv}`;
            if (s === sig) return;
            sig = s;
            const grd = cg.createLinearGradient(0, 0, 0, 614);
            grd.addColorStop(0, '#0d1320'); grd.addColorStop(1, '#080b12');
            cg.fillStyle = grd; cg.fillRect(0, 0, 1024, 614);
            cg.fillStyle = '#121a2a'; cg.fillRect(0, 0, 1024, 64);
            ['#ff5f57', '#febc2e', '#28c840'].forEach((c, i) => { cg.fillStyle = c; cg.beginPath(); cg.arc(34 + i * 28, 32, 9, 0, PI * 2); cg.fill(); });
            cg.font = `500 26px ${MONO}`; cg.textBaseline = 'middle';
            cg.fillStyle = '#dfe5f1'; cg.fillText('app.ts', 132, 33);
            if (lv) {
                cg.globalAlpha = lv / 20; cg.fillStyle = '#34d399'; cg.textAlign = 'right';
                cg.fillText(liveTxt, 996, 33); cg.textAlign = 'left'; cg.globalAlpha = 1;
            }
            cg.font = `400 27px ${MONO}`;
            let left = typed, cx = 0, cy = 0;
            CODE.forEach((line, li) => {
                const y = 112 + li * 52;
                cg.fillStyle = '#3b4558'; cg.textAlign = 'right'; cg.fillText(String(li + 1), 58, y); cg.textAlign = 'left';
                let x = 82;
                if (left <= 0) return;
                for (const [txt, k] of line) {
                    const part = txt.slice(0, Math.max(0, left));
                    left -= txt.length;
                    cg.fillStyle = COL[k]; cg.fillText(part, x, y);
                    x += cg.measureText(part).width;
                    cx = x; cy = y;
                    if (left <= 0) break;
                }
                left -= 1;
                if (left >= 0) { cx = 82; cy = y + 52; }
            });
            if (caret) {
                if (!typed) { cx = 82; cy = 112; }
                cg.fillStyle = '#80b3ff'; cg.fillRect(cx + 3, cy - 16, 13, 32);
            }
            if (cl) {
                cg.globalAlpha = cl / 20; cg.font = `500 25px ${MONO}`; cg.fillStyle = '#e8885f'; cg.textAlign = 'right';
                cg.fillText('✻ claude code', 996, 580); cg.textAlign = 'left'; cg.globalAlpha = 1;
            }
            cTex.needsUpdate = true;
        };
        parts.push((p, time) => {
            const on = easeOut(win(p, .19, .23));
            scr.visible = on > 0;
            scrMat.color.setScalar(on);
            screenLight.intensity = on * (5 + 7 * win(p, .30, .42));
            if (on > 0) drawScreen(p, time);
        });
        shadow(px, pz + .3, 5.6, 3.8, .14, .24);
        label(1, px, pz + 2.6, .26, .30);
        pulse(.42, px, pz + .5, 2.2);
    }

    /* =========================================================
       3. GIT — linha main, branch que sobe e volta no merge
    ========================================================= */
    {
        const [px, pz] = POS.git;
        const g = new Group();
        g.position.set(px, 0, pz);
        scene.add(g);
        padRing(g, 3.0, .44, .47, .42);

        const Y = 1.0;
        const tubeFor = (curve, color, a, b) => {
            const geo = new TubeGeometry(curve, 90, .04, 8, false);
            const m = new Mesh(geo, glowMat(color, 1.4));
            const n = geo.index.count / 90;
            g.add(m);
            parts.push(p => {
                const t = win(p, a, b);
                m.visible = t > 0;
                geo.setDrawRange(0, Math.round(easeOut(t) * 90) * n);
            });
        };
        tubeFor(new CubicBezierCurve3(new Vector3(-2.6, Y, 0), new Vector3(-1, Y, 0), new Vector3(1, Y, 0), new Vector3(2.6, Y, 0)), C.accent, .44, .50);
        tubeFor(new CubicBezierCurve3(new Vector3(-1.4, Y, 0), new Vector3(-.6, Y, 0), new Vector3(-.9, Y + 1.05, 0), new Vector3(0, Y + 1.05, 0)), C.green, .49, .52);
        tubeFor(new CubicBezierCurve3(new Vector3(0, Y + 1.05, 0), new Vector3(.9, Y + 1.05, .0), new Vector3(1.4, Y + 1.05, 0), new Vector3(2.3, Y, 0)), C.green, .52, .56);

        const commit = (x, y, r, color, a, b) => {
            const m = new Mesh(new SphereGeometry(r, 32, 20), nodeMat(color));
            m.position.set(x, y, 0);
            g.add(m);
            appear(m, a, b);
            const h = new Sprite(new SpriteMaterial({ map: glowT, color, transparent: true, blending: AdditiveBlending, depthWrite: false, opacity: .3 }));
            h.scale.setScalar(r * 5); m.add(h);
        };
        commit(-2.2, Y, .14, C.accent, .46, .48);
        commit(-1.4, Y, .14, C.accent, .47, .49);
        commit(-.2, Y + 1.05, .14, C.green, .51, .53);
        commit(.8, Y + 1.05, .14, C.green, .53, .55);
        commit(.6, Y, .14, C.accent, .52, .54);
        commit(2.3, Y, .2, C.accent2, .56, .58);

        const ref = (txt, x, y, color, dot, a, b) => {
            const s = textSprite(txt, { color, dot, h: mobile ? .46 : .3 });
            s.position.set(x, y, 0); g.add(s);
            parts.push(p => { s.material.opacity = easeOut(win(p, a, b)); });
        };
        ref('main', -2.2, Y - .5, '#80b3ff', '#3a7afe', .46, .50);
        ref('feat/nfe', .3, Y + 1.55, '#34d399', '#34d399', .51, .55);
        shadow(px, pz, 6.4, 2.8, .44, .5);
        label(2, px, pz + 1.9, .50, .55);
        pulse(.57, px + 2.3, pz, 1.3);
    }

    /* =========================================================
       4. IA — rede neural (MCP) que gira devagar
    ========================================================= */
    {
        const [px, pz] = POS.ai;
        const g = new Group();
        g.position.set(px, 0, pz);
        scene.add(g);
        padRing(g, 1.9, .57, .60);

        const net = new Group();
        net.position.y = 1.65;
        g.add(net);
        const layers = [[-1.3, 3], [0, 4], [1.3, 2]];
        const nodes = layers.map(([x, n], li) => Array.from({ length: n }, (_, i) => new Vector3(x, (i - (n - 1) / 2) * .62, li === 1 ? .0 : (li ? .25 : -.25))));
        const nodeWin = [[.57, .59], [.59, .61], [.63, .65]];
        nodes.forEach((col, li) => col.forEach((v, i) => {
            const out = li === 2;
            const m = new Mesh(new SphereGeometry(out ? .17 : .13, 32, 20), nodeMat(out ? C.green : C.accent));
            m.position.copy(v);
            const h = new Sprite(new SpriteMaterial({ map: glowT, color: out ? C.green : C.accent2, transparent: true, blending: AdditiveBlending, depthWrite: false, opacity: .28 }));
            h.scale.setScalar(out ? 1.1 : .85); m.add(h);
            net.add(m);
            appear(m, nodeWin[li][0] + i * .004, nodeWin[li][1] + i * .004);
        }));
        const edgeSets = [[0, 1, .59, .63], [1, 2, .62, .65]];
        const signals = [];
        edgeSets.forEach(([l0, l1, a, b]) => {
            const pos = [];
            nodes[l0].forEach(u => nodes[l1].forEach(v => { pos.push(u.x, u.y, u.z, v.x, v.y, v.z); signals.push([u, v]); }));
            const geo = new BufferGeometry();
            geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
            const m = new LineBasicMaterial({ color: C.accent2, transparent: true, opacity: 0, toneMapped: false });
            net.add(new LineSegments(geo, m));
            parts.push(p => {
                const t = win(p, a, b);
                m.opacity = .32 * t;
                geo.setDrawRange(0, Math.round(t * pos.length / 6) * 2);
            });
        });
        // sinais correndo pelas conexões depois de montada
        const sigM = new SpriteMaterial({ map: glowT, color: C.accent2, transparent: true, blending: AdditiveBlending, depthWrite: false, opacity: 0 });
        const sig = Array.from({ length: 7 }, (_, i) => {
            const s = new Sprite(sigM); s.scale.setScalar(.28); net.add(s);
            return { s, e: signals[(i * 5) % signals.length], o: i / 7 };
        });
        const halo = new Sprite(new SpriteMaterial({ map: glowT, color: C.accent, transparent: true, blending: AdditiveBlending, depthWrite: false, opacity: 0 }));
        halo.scale.setScalar(3.6); halo.position.set(0, 0, -.6);
        net.add(halo);
        parts.push((p, time) => {
            const built = win(p, .63, .66);
            halo.material.opacity = .16 * easeOut(win(p, .60, .66));
            sigM.opacity = built;
            net.rotation.y = Math.sin(time * .45) * .38 * built;
            for (const q of sig) {
                const k = (time * .55 + q.o) % 1;
                if (k > .98) q.e = signals[Math.floor(Math.random() * signals.length)];
                q.s.position.lerpVectors(q.e[0], q.e[1], k);
            }
        });
        shadow(px, pz, 4.4, 4.4, .57, .62);
        label(3, px, pz + 2.35, .62, .66);
        pulse(.66, px, pz, 2);
    }

    /* =========================================================
       5. NUVEM — esferas fundidas e a seta de deploy
    ========================================================= */
    const bobbers = [];
    {
        const [px, pz] = POS.cloud;
        const wrap = new Group();
        wrap.position.set(px, 1.55, pz);
        scene.add(wrap);
        bobbers.push([wrap, 0, 1.55]);
        const mat = new MeshPhysicalMaterial({ color: 0x5677b3, emissive: 0x0c1a36, roughness: .72, metalness: 0,
            sheen: 1, sheenColor: new Color(0xb4d0ff), sheenRoughness: .45 });
        const puffs = [[-.85, -.1, 0, .58, .68], [-.3, .22, -.1, .74, .69], [.35, .32, -.05, .82, .70], [.9, -.05, 0, .6, .715],
            [.4, -.2, .32, .56, .725], [-.35, -.2, .32, .56, .735], [0, -.05, -.4, .62, .745]];
        puffs.forEach(([x, y, z, r, a]) => {
            const m = new Mesh(new IcosahedronGeometry(r, 4), mat);
            m.position.set(x, y, z); m.scale.z = .82;
            wrap.add(m);
            appear(m, a, a + .04);
        });
        const arrow = new Group();
        const am = glowMat(C.green, 1.5);
        const shaft = new Mesh(new CylinderGeometry(.07, .07, .6, 16), am);
        const head = new Mesh(new ConeGeometry(.2, .32, 24), am);
        head.position.y = .45;
        arrow.add(shaft, head);
        arrow.position.y = 1.35;
        wrap.add(arrow);
        parts.push((p, time) => {
            const t = win(p, .74, .77);
            arrow.visible = t > 0;
            if (!arrow.visible) return;
            const k = (time * .7) % 1;
            arrow.position.y = 1.2 + easeOut(t) * .1 + k * .35;
            arrow.scale.setScalar(Math.max(.001, easeOut(t)) * (1 - Math.max(0, k - .7) / .3 * .6));
        });
        shadow(px, pz, 3.4, 2.2, .68, .77);
        label(4, px, pz + 1.75, .74, .78);
        pulse(.77, px, pz, 1.8);
    }

    /* =========================================================
       6. SERVIDOR — rack com três gavetas e LEDs
    ========================================================= */
    const leds = [];
    {
        const [px, pz] = POS.server;
        const wrap = new Group();
        wrap.position.set(px, 0, pz);
        scene.add(wrap);
        bobbers.push([wrap, 1.5, 0]);
        const rack = new Mesh(rbox(1.55, 2.45, 1.3, .07, 4), bodyMat(0x2a3550, { metalness: .4, roughness: .38 }));
        rack.position.y = 1.225;
        const eR = addEdges(rack);
        const strip = new Mesh(new BoxGeometry(1.2, .04, .02), glowMat(C.accent, 1.6));
        strip.position.set(0, 1.08, .66);
        rack.add(strip);
        wrap.add(rack);
        appear(rack, .77, .82, { edges: [eR] });
        [[.6, .80, .82], [1.225, .815, .835], [1.85, .83, .85]].forEach(([y, a, b], i) => {
            const u = new Group();
            u.position.set(0, y, .7);
            const face = new Mesh(rbox(1.32, .6, .08, .03), bodyMat(0x34415f, { metalness: .45, roughness: .34 }));
            const eU = addEdges(face, C.accent2, .22);
            const led = new Mesh(new SphereGeometry(.05, 12, 8), glowMat(C.green, 2));
            led.position.set(-.48, 0, .06);
            leds.push([led.material, i * 1.7]);
            u.add(face, led);
            for (let v = 0; v < 3; v++) {
                const bar = new Mesh(new BoxGeometry(.62, .035, .02), bodyMat(0x0a0d13));
                bar.position.set(.18, .12 - v * .12, .05);
                u.add(bar);
            }
            wrap.add(u);
            appear(u, a, b, { edges: [eU], rest: .22 });
        });
        shadow(px, pz, 2.6, 2.4, .77, .83);
        label(5, px, pz + 1.55, .82, .86);
        pulse(.85, px, pz, 1.5);
    }

    /* =========================================================
       7. BANCO DE DADOS — discos empilhados com anéis de luz
    ========================================================= */
    const dbRings = [];
    {
        const [px, pz] = POS.db;
        const wrap = new Group();
        wrap.position.set(px, 0, pz);
        scene.add(wrap);
        bobbers.push([wrap, 3, 0]);
        [[.23, .86, .89], [.73, .875, .905], [1.23, .89, .93]].forEach(([y, a, b], i) => {
            const disc = new Group();
            disc.position.y = y;
            const cyl = new Mesh(new CylinderGeometry(.85, .85, .44, 72), bodyMat(i === 2 ? 0x34415f : 0x2a3550, { metalness: .6, roughness: .28, clearcoat: .8 }));
            const ring = new Mesh(new TorusGeometry(.855, .02, 8, 72), glowMat(C.accent2, 1.2));
            ring.rotation.x = PI / 2; ring.position.y = .22;
            dbRings.push([ring.material, i]);
            disc.add(cyl, ring);
            wrap.add(disc);
            appear(disc, a, b, { drop: 1.6 });
        });
        shadow(px, pz, 2.8, 2.8, .86, .9);
        label(6, px, pz + 1.55, .90, .94);
        pulse(.93, px, pz, 1.4);
    }

    /* =========================================================
       Cabos de luz entre as etapas e pacotes de dados
    ========================================================= */
    const v = (x, y, z) => new Vector3(x, y, z);
    const PIPES = [
        [v(-3.3, .06, -4.6), v(-1.6, .6, -4.4), v(-.2, .6, -4.4), v(1.4, .06, -4.6), .11, .16],
        [v(3.2, .06, -3.4), v(3.4, .5, -2.2), v(4.0, .5, -1.4), v(4.2, .06, -.2), .40, .46],
        [v(1.4, .06, 1.25), v(.4, .55, 1.3), v(-1.0, .55, 1.4), v(-1.9, .06, 1.5), .55, .59],
        [v(-3.9, .06, 3.5), v(-3.9, .5, 4.3), v(-3.7, .5, 4.7), v(-3.6, .06, 5.4), .66, .70],
        [v(-2.1, .06, 6.4), v(-1.2, .45, 6.3), v(-.3, .45, 6.2), v(.8, .06, 6.15), .76, .79],
        [v(2.6, .06, 6.1), v(3.2, .4, 6.1), v(3.8, .4, 6.1), v(4.45, .06, 6.1), .85, .88]
    ];
    const packets = [];
    const pkM = new SpriteMaterial({ map: glowT, color: 0xbfe0ff, transparent: true, blending: AdditiveBlending, depthWrite: false, opacity: 0 });
    PIPES.forEach(([a, b, c, d, w0, w1], i) => {
        const curve = new CubicBezierCurve3(a, b, c, d);
        const col = new Color(C.accent).lerp(new Color(C.green), i / (PIPES.length - 1));
        const core = new TubeGeometry(curve, 64, .035, 6, false);
        const glow = new TubeGeometry(curve, 64, .11, 8, false);
        const mc = new Mesh(core, new MeshBasicMaterial({ color: col, toneMapped: false }));
        const mg = new Mesh(glow, new MeshBasicMaterial({ color: col, transparent: true, opacity: .16, blending: AdditiveBlending, depthWrite: false, toneMapped: false }));
        scene.add(mc, mg);
        const nc = core.index.count / 64, ng = glow.index.count / 64;
        parts.push(p => {
            const t = win(p, w0, w1);
            mc.visible = mg.visible = t > 0;
            const s = Math.round(easeOut(t) * 64);
            core.setDrawRange(0, s * nc); glow.setDrawRange(0, s * ng);
        });
        for (let k = 0; k < 2; k++) {
            const s = new Sprite(pkM); s.scale.setScalar(.32); scene.add(s);
            packets.push({ s, curve, sp: .45 + i * .04, o: k * .5 + i * .13 });
        }
    });

    // partículas subindo quando está tudo no ar
    const motesN = mobile ? 50 : 90;
    const mp = new Float32Array(motesN * 3), seeds = [];
    for (let i = 0; i < motesN; i++) {
        seeds.push([lerp(-7, 7.5, Math.random()), lerp(-6, 8.5, Math.random()), Math.random(), .25 + Math.random() * .4]);
    }
    const mg = new BufferGeometry();
    mg.setAttribute('position', new Float32BufferAttribute(mp, 3));
    const motesM = new PointsMaterial({ map: glowT, color: C.accent2, size: .16, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false });
    scene.add(new Points(mg, motesM));

    /* ---------- quadro ---------- */
    const cam = [0, 0, 0, 0, 0, 0, 0], tgt = new Vector3();
    let mx = 0, my = 0, tmx = 0, tmy = 0;
    if (fine && !mobile) {
        stage.addEventListener('pointermove', e => {
            const r = stage.getBoundingClientRect();
            tmx = Math.max(-1, Math.min(1, (e.clientX - r.left) / r.width * 2 - 1));
            tmy = Math.max(-1, Math.min(1, (e.clientY - r.top) / r.height * 2 - 1));
        });
        stage.addEventListener('pointerleave', () => { tmx = tmy = 0; });
    }

    const getP = () => (reduced ? 1 : typeof track.procP === 'number' ? track.procP : 0);
    const t0 = performance.now();

    function frame() {
        const time = reduced ? 3 : (performance.now() - t0) / 1000;
        const p = getP();
        for (let i = 0; i < parts.length; i++) parts[i](p, time);

        const live = win(p, .94, .98);
        floor.material.uniforms.uLive.value = live;
        pkM.opacity = live;
        for (const q of packets) {
            if (!live) break;
            q.s.position.copy(q.curve.getPointAt((time * q.sp + q.o) % 1));
        }
        motesM.opacity = .8 * live;
        if (live) {
            const a = mg.attributes.position.array;
            seeds.forEach(([x, z, ph, sp], i) => {
                const k = (ph + time * sp * .12) % 1;
                a[i * 3] = x + Math.sin(time * .6 + ph * 9) * .15; a[i * 3 + 1] = k * 6; a[i * 3 + 2] = z;
            });
            mg.attributes.position.needsUpdate = true;
        }
        for (const [w, ph, y0] of bobbers) w.position.y = y0 + Math.sin(time * 1.4 + ph) * .08 * live;
        for (const [m, ph] of leds) m.emissiveIntensity = 1 + 2.2 * (Math.sin(time * 5 + ph) > .2 ? 1 : .15);
        for (const [m, i] of dbRings) m.emissiveIntensity = 1 + 1.4 * live * (.5 + .5 * Math.sin(time * 3 - i * 1.1));

        // câmera
        cameraAt(mobile || reduced ? .99 : p, cam);
        mx += (tmx - mx) * .06; my += (tmy - my) * .06;
        const az = (cam[5] + mx * 7 + (mobile && !reduced ? Math.sin(time * .25) * 5 : 0)) * DEG;
        const el = (cam[6] - my * 4) * DEG;
        const dist = cam[4] * (mobile ? 1.02 : 1);
        tgt.set(cam[1], cam[2], cam[3]);
        camera.position.set(tgt.x + dist * Math.cos(el) * Math.sin(az), tgt.y + dist * Math.sin(el), tgt.z + dist * Math.cos(el) * Math.cos(az));
        camera.lookAt(tgt);
        if (post) post.render(scene, camera, time);
        else renderer.render(scene, camera);
    }

    function resize() {
        const w = stage.clientWidth, h = stage.clientHeight;
        if (!w || !h) return;
        renderer.setSize(w, h, false);
        if (post) post.setSize();
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        if (reduced) frame();
    }

    scene.traverse(o => {
        if (!o.isMesh || !o.material || !o.material.isMeshStandardMaterial || o.material.transparent) return;
        o.castShadow = true;
        o.receiveShadow = true;
    });

    stage.appendChild(cv);
    resize();
    new ResizeObserver(resize).observe(stage);

    let running = false, onScreen = false, raf = 0;
    const tick = () => { frame(); raf = requestAnimationFrame(tick); };
    const update = () => {
        const want = onScreen && !document.hidden && !reduced;
        if (want === running) return;
        running = want;
        if (want) raf = requestAnimationFrame(tick); else cancelAnimationFrame(raf);
    };
    new IntersectionObserver(es => { onScreen = es[es.length - 1].isIntersecting; update(); }, { rootMargin: '120px 0px' }).observe(stage);
    document.addEventListener('visibilitychange', update);

    cv.addEventListener('webglcontextlost', e => {
        e.preventDefault();
        cancelAnimationFrame(raf); running = false;
        stage.classList.remove('is-3d');
    });

    frame();
    stage.classList.add('is-3d');
    return true;
}
