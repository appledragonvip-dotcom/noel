import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import {
  createTeddyBear,
  createPropGift,
  createToyRobot,
  createRacket,
  createToyBall,
  createToyCar,
  createToyTrain,
  createSantaSleigh,
  setGroupOpacity,
} from './props.js';

/* =========================================================
   Config
   ========================================================= */
const CFG = Object.assign({
  recipient: 'LOAN CTE',
  greeting: 'Merry Christmas',
  primaryColor: '#F4A6C8',
  secondaryColor: '#FFD6EA',
  music: 'assets/music.mp3',
}, window.NOEL_CONFIG || {});

const params = new URLSearchParams(location.search);
const IS_MOBILE = matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 600;
const TOTAL = parseInt(params.get('n'), 10) || (IS_MOBILE ? 22000 : 52000);
// Compensate additive brightness when using fewer particles on mobile
const DENS = Math.min(1.8, Math.pow(52000 / TOTAL, 0.58));

const N_TREE = Math.floor(TOTAL * 0.72);
const N_RIBBON = Math.floor(TOTAL * 0.14);
const N_HEART = Math.floor(TOTAL * 0.06);
const N_GROUND = TOTAL - N_TREE - N_RIBBON - N_HEART;
const N_STARS = IS_MOBILE ? 750 : 1800;

// Tree geometry (world units)
const BASE_Y = -4.55;
const TREE_H = 8.15;
const TOP_Y = BASE_Y + TREE_H;
const TREE_R = 3.35;
const HEART_Y = TOP_Y + 0.36;
const SCENE_TOP = HEART_Y + 0.6;
const SCENE_MID = (BASE_Y + SCENE_TOP) / 2;
const SCENE_H = SCENE_TOP - BASE_Y + 0.25;

const COL_PRIMARY = new THREE.Color(CFG.primaryColor);
const COL_SECOND = new THREE.Color(CFG.secondaryColor);
const COL_WHITE = new THREE.Color('#FFFFFF');
const COL_HEART = new THREE.Color(CFG.primaryColor).lerp(new THREE.Color('#FF6FAE'), 0.35);

/* =========================================================
   Helpers
   ========================================================= */
let seed = 20241224;
function rand() {
  seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function gauss() {
  let u = 0, v = 0;
  while (u === 0) u = rand();
  while (v === 0) v = rand();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const seg = (t, a, b) => clamp01((t - a) / (b - a));
const easeInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const easeOut = (x) => 1 - Math.pow(1 - x, 3);
const easeOutBack = (x) => {
  const c1 = 1.9, c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};

function pickColor(out, i3, r) {
  // ~58% primary, ~34% light pink, ~8% white sparkles
  let c, sparkle = 0;
  if (r < 0.58) c = COL_PRIMARY;
  else if (r < 0.92) c = COL_SECOND;
  else { c = COL_WHITE; sparkle = 1; }
  out[i3] = c.r; out[i3 + 1] = c.g; out[i3 + 2] = c.b;
  return sparkle;
}

/* =========================================================
   Renderer / scene / camera
   ========================================================= */
const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
const DPR = Math.min(window.devicePixelRatio || 1, IS_MOBILE ? 1.6 : 2);
renderer.setPixelRatio(DPR);
renderer.setSize(innerWidth, innerHeight);
renderer.setClearColor(0x05020A, 1);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.1, 200);
const camTarget = new THREE.Vector3(0, SCENE_MID, 0);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.82, 0.52, 0.26);
composer.addPass(bloom);
composer.addPass(new OutputPass());

const shared = {
  uTime: { value: 0 },
  uPR: { value: DPR },
  uScale: { value: 1 },
  uDens: { value: DENS },
};

/* ---------- Background gradient (near-black purple, lighter at center) ---------- */
const bgMat = new THREE.ShaderMaterial({
  uniforms: {
    uC0: { value: new THREE.Color('#05020A') },
    uC1: { value: new THREE.Color('#13071D') },
    uAspect: { value: 1 },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.9999, 1.0); }`,
  fragmentShader: `
    uniform vec3 uC0; uniform vec3 uC1; uniform float uAspect; varying vec2 vUv;
    void main(){
      vec2 p = (vUv - vec2(0.5, 0.52)) * vec2(uAspect, 1.0);
      float d = length(p);
      vec3 col = mix(uC1, uC0, smoothstep(0.0, 0.85, d));
      gl_FragColor = vec4(col, 1.0);
    }`,
  depthTest: false,
  depthWrite: false,
});
const bg = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bgMat);
bg.frustumCulled = false;
bg.renderOrder = -1000;
scene.add(bg);

/* ---------- Shared point fragment shader ---------- */
const POINT_FRAG = `
  varying vec3 vColor; varying float vAlpha;
  void main(){
    vec2 p = gl_PointCoord - 0.5;
    float d = length(p) * 2.0;
    if (d > 1.0) discard;
    float core = exp(-d * d * 9.0);
    float halo = pow(1.0 - d, 2.0) * 0.12;
    gl_FragColor = vec4(vColor * (core + halo) * vAlpha, 1.0);
  }`;

const COMMON_GLSL = `
  uniform float uTime; uniform float uPR; uniform float uScale; uniform float uDens;
  vec2 rot2(vec2 p, float a){ float c = cos(a), s = sin(a); return vec2(c*p.x - s*p.y, s*p.x + c*p.y); }
  float easeIO(float x){ return x < 0.5 ? 4.0*x*x*x : 1.0 - pow(-2.0*x + 2.0, 3.0) / 2.0; }
  float pointSize(float worldSize, float z){ return max(1.0, worldSize * uPR * uScale / -z); }
`;

function pointsMaterial(uniforms, vertexShader) {
  return new THREE.ShaderMaterial({
    uniforms: Object.assign({}, shared, uniforms),
    vertexShader: COMMON_GLSL + vertexShader,
    fragmentShader: POINT_FRAG,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
  });
}

/* =========================================================
   Sample particle positions for recipient name
   ========================================================= */
let nameWorldW = 7.4;
function sampleNameInto(arr, count, text) {
  const cw = 1024, ch = 260;
  const c = document.createElement('canvas');
  c.width = cw; c.height = ch;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, cw, ch);
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  let fontSize = 148;
  const fontSpec = (s) => `600 italic ${s}px "Cormorant Garamond", Georgia, serif`;
  ctx.font = fontSpec(fontSize);
  const measured = ctx.measureText(text).width;
  if (measured > cw * 0.86) {
    fontSize = Math.max(48, Math.floor(fontSize * (cw * 0.86) / measured));
    ctx.font = fontSpec(fontSize);
  }
  ctx.fillText(text, cw / 2, ch / 2 + fontSize * 0.04);

  const img = ctx.getImageData(0, 0, cw, ch).data;
  const pts = [];
  let minX = cw, maxX = 0, minY = ch, maxY = 0;
  for (let y = 0; y < ch; y += 2) {
    for (let x = 0; x < cw; x += 2) {
      if (img[(y * cw + x) * 4 + 3] > 95) {
        pts.push(x, y);
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  const nPts = pts.length / 2;
  const spanX = Math.max(1, maxX - minX);
  const midX = (minX + maxX) / 2;
  const midY = (minY + maxY) / 2;
  const targetW = 7.4;
  const scale = targetW / spanX;
  nameWorldW = targetW;

  // deterministic sub-PRNG so re-sampling on font ready keeps clean distribution
  let s = 918273;
  const r0 = () => {
    s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const g0 = () => Math.sqrt(-2 * Math.log(Math.max(1e-6, r0()))) * Math.cos(2 * Math.PI * r0());

  const nGlyph = Math.floor(count * 0.80);
  for (let i = 0; i < count; i++) {
    const i4 = i * 4;
    if (i < nGlyph && nPts > 0) {
      const pick = Math.floor(r0() * nPts) * 2;
      arr[i4] = (pts[pick] - midX) * scale + g0() * 0.016;
      arr[i4 + 1] = -(pts[pick + 1] - midY) * scale + g0() * 0.016;
      arr[i4 + 2] = g0() * 0.055;
      arr[i4 + 3] = 1.0; // crisp glyph particle
    } else {
      const ang = r0() * Math.PI * 2;
      const rad = Math.sqrt(r0());
      arr[i4] = Math.cos(ang) * rad * (targetW * 0.62) + g0() * 0.25;
      arr[i4 + 1] = Math.sin(ang) * rad * 1.45 + g0() * 0.18;
      arr[i4 + 2] = g0() * 0.45;
      arr[i4 + 3] = 0.0; // soft elliptical stardust aura
    }
  }
}

/* =========================================================
   Tree particles (galaxy -> cylinder -> name -> tree)
   ========================================================= */
function treeRadius(h) {
  const T = 7;
  const f = (h * T) % 1;
  const cone = TREE_R * Math.pow(1 - h, 1.02);
  return cone * (0.8 + 0.2 * (1 - f));
}

// tier table for the fir shape
const N_TIERS = 10;
const TIERS = [];
let tierWSum = 0;
for (let k = 0; k < N_TIERS; k++) {
  const hb = Math.max(0, (k / N_TIERS) * 0.97 - 0.035);
  const ht = Math.min(1, ((k + 1) / N_TIERS) * 0.97 + 0.03);
  const R = TREE_R * Math.pow(1 - hb, 1.05) * (k === N_TIERS - 1 ? 0.6 : 1);
  const w = Math.pow(R, 1.4) + 0.05;
  tierWSum += w;
  TIERS.push({ hb, ht, R, w, nb: Math.round(11 + R * 9) });
}
let acc = 0;
for (const tr of TIERS) { acc += tr.w / tierWSum; tr.cdf = acc; }
function pickTier(r) { for (let k = 0; k < N_TIERS; k++) if (r <= TIERS[k].cdf) return k; return N_TIERS - 1; }

const treeGroup = new THREE.Group();
scene.add(treeGroup);

function buildTree() {
  const pos = new Float32Array(N_TREE * 3);
  const gal = new Float32Array(N_TREE * 3);
  const cyl = new Float32Array(N_TREE * 3);
  const nameAttr = new Float32Array(N_TREE * 4);
  const col = new Float32Array(N_TREE * 3);
  const rnd = new Float32Array(N_TREE * 4);
  sampleNameInto(nameAttr, N_TREE, CFG.recipient);
  const GR = 5.8;
  for (let i = 0; i < N_TREE; i++) {
    const i3 = i * 3, i4 = i * 4;

    // --- tree target: drooping fir branches in tiers + luminous core fill ---
    let tipBoost = 0;
    if (rand() < 0.78) {
      const k = pickTier(rand());
      const hb = TIERS[k].hb, ht = TIERS[k].ht, Rk = TIERS[k].R;
      const nb = TIERS[k].nb;
      const a = (Math.floor(rand() * nb) / nb) * Math.PI * 2 + k * 0.37 + gauss() * 0.045;
      const uu = Math.pow(rand(), 0.52);
      const r = (0.08 + 0.92 * uu) * Rk * (0.9 + 0.12 * rand());
      const y = ht - (ht - hb) * (0.22 * uu + 0.78 * uu * uu);
      pos[i3] = Math.cos(a) * r + gauss() * 0.035;
      pos[i3 + 1] = BASE_Y + y * TREE_H + gauss() * 0.028;
      pos[i3 + 2] = Math.sin(a) * r + gauss() * 0.035;
      tipBoost = uu > 0.72 ? 1 : 0;
    } else {
      const h = 1 - Math.sqrt(rand());
      const rMax = treeRadius(h);
      const a = rand() * Math.PI * 2;
      const r = rMax * Math.pow(rand(), 0.65) * 0.88;
      pos[i3] = Math.cos(a) * r;
      pos[i3 + 1] = BASE_Y + h * TREE_H + gauss() * 0.035;
      pos[i3 + 2] = Math.sin(a) * r;
    }

    // --- galaxy (local disk in xz plane) ---
    if (rand() < 0.84) {
      const gr = Math.pow(rand(), 0.78) * GR + 0.05;
      const arm = Math.floor(rand() * 2);
      const ga = arm * Math.PI + gr * 1.15 + gauss() * 0.24 * (1.25 - gr / GR);
      gal[i3] = Math.cos(ga) * gr + gauss() * 0.12;
      gal[i3 + 2] = Math.sin(ga) * gr + gauss() * 0.12;
      gal[i3 + 1] = gauss() * 0.08 * (1.05 - gr / GR);
    } else {
      const gr = Math.pow(rand(), 0.65) * GR;
      const ga = rand() * Math.PI * 2;
      gal[i3] = Math.cos(ga) * gr;
      gal[i3 + 2] = Math.sin(ga) * gr;
      gal[i3 + 1] = gauss() * 0.12;
    }

    // --- cylinder cloud ---
    const ca = rand() * Math.PI * 2;
    const cr = 3.4 * (rand() < 0.55 ? 0.82 + 0.18 * rand() : Math.sqrt(rand()));
    cyl[i3] = Math.cos(ca) * cr;
    cyl[i3 + 1] = BASE_Y + 1.0 + rand() * 1.9;
    cyl[i3 + 2] = Math.sin(ca) * cr;

    const sparkle = pickColor(col, i3, rand() * (tipBoost ? 1.04 : 1.0));
    rnd[i4] = rand();                                   // stagger
    rnd[i4 + 1] = rand();                               // phase
    rnd[i4 + 2] = (0.04 + rand() * 0.05) * (sparkle ? 1.85 : 1); // size
    rnd[i4 + 3] = sparkle;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aGalaxy', new THREE.BufferAttribute(gal, 3));
  g.setAttribute('aCyl', new THREE.BufferAttribute(cyl, 3));
  const nameBuf = new THREE.BufferAttribute(nameAttr, 4);
  g.setAttribute('aName', nameBuf);
  g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aRnd', new THREE.BufferAttribute(rnd, 4));

  const tilt = new THREE.Matrix4()
    .makeRotationZ(0.05)
    .multiply(new THREE.Matrix4().makeRotationX(0.22));
  const mat = pointsMaterial({
    uSpread: { value: 0 },
    uM1: { value: 0 },
    uToName: { value: 0 },
    uDissolve: { value: 0 },
    uM2: { value: 0 },
    uGalRot: { value: 0 },
    uAlpha: { value: 1 },
    uTilt: { value: new THREE.Matrix3().setFromMatrix4(tilt) },
    uGalY: { value: SCENE_MID },
    uNameCenter: { value: new THREE.Vector3(0, SCENE_MID, 0) },
    uNameScale: { value: 1 },
  }, `
    uniform float uSpread, uM1, uToName, uDissolve, uM2, uGalRot, uAlpha, uGalY, uNameScale;
    uniform vec3 uNameCenter;
    uniform mat3 uTilt;
    attribute vec3 aGalaxy; attribute vec3 aCyl; attribute vec4 aName; attribute vec3 aColor; attribute vec4 aRnd;
    varying vec3 vColor; varying float vAlpha;
    void main(){
      // galaxy
      vec3 g = aGalaxy;
      float r = length(g.xz);
      float rn = r / 5.8;
      float swirl = uGalRot * (0.45 + 0.85 / (r + 0.8)) + (1.0 - uSpread) * 5.0 * (1.0 - rn);
      g.xz = rot2(g.xz, swirl);
      g *= mix(0.14, 1.0, uSpread);
      g = uTilt * g;
      g.y += uGalY;

      // galaxy -> cylinder cloud
      float p1 = easeIO(clamp((uM1 - aRnd.x * 0.3) / 0.7, 0.0, 1.0));
      vec3 c = aCyl; c.xz = rot2(c.xz, uTime * 0.7);
      vec3 p = mix(g, c, p1);

      // cylinder cloud -> recipient name (hold 2s)
      float pN = easeIO(clamp((uToName - aRnd.x * 0.28) / 0.72, 0.0, 1.0));
      vec3 nm = aName.xyz * uNameScale + uNameCenter;
      // gentle breathing / shimmer while name is formed
      float nameActive = pN * (1.0 - uM2);
      float breathe = 1.0 + 0.015 * sin(uTime * 2.2);
      nm.xy = (nm.xy - uNameCenter.xy) * breathe + uNameCenter.xy;
      nm += vec3(sin(uTime * 1.5 + aRnd.y * 35.0), cos(uTime * 1.3 + aRnd.y * 29.0), 0.0) * (aName.w > 0.5 ? 0.012 : 0.09) * nameActive;

      // dissolve burst as name breaks apart into stardust
      float dis = sin(clamp(uDissolve, 0.0, 1.0) * 3.14159);
      vec3 burstDir = normalize(vec3(aName.x, aName.y * 1.6, (aRnd.y - 0.5) * 3.0) + vec3(0.001));
      nm += burstDir * dis * (0.55 + aRnd.x * 1.4);
      nm.xz = rot2(nm.xz - uNameCenter.xz, dis * 0.65 * (aRnd.y - 0.3)) + uNameCenter.xz;

      vec3 pAfterName = mix(p, nm, pN);
      // slight swirl arc while gathering into name
      float gatherArc = sin(pN * 3.14159);
      pAfterName.xz = rot2(pAfterName.xz, gatherArc * 0.55 * (1.0 - uM2));

      // name -> tree
      float p2 = easeIO(clamp((uM2 - aRnd.x * 0.42) / 0.58, 0.0, 1.0));
      vec3 m = mix(pAfterName, position, p2);
      float bump = sin(p2 * 3.14159);
      m.xz = rot2(m.xz, bump * 1.35);
      m.y += bump * 0.35 * (aRnd.y - 0.3);

      // idle shimmer on the finished tree
      m += vec3(sin(uTime*1.3 + aRnd.y*40.0), sin(uTime*1.1 + aRnd.y*23.0), cos(uTime*1.2 + aRnd.y*31.0)) * 0.018 * p2;

      float reveal = smoothstep(uSpread * 1.15, uSpread * 1.15 - 0.18, rn);
      float vis = max(reveal, step(0.0001, uM1));

      float tw = 0.5 + 0.5 * sin(uTime * (1.2 + aRnd.y * 3.5) + aRnd.y * 60.0);
      float spk = aRnd.w > 0.5 ? (0.25 + 1.55 * pow(tw, 3.2)) : (0.62 + 0.38 * tw);

      vec4 mv = modelViewMatrix * vec4(m, 1.0);
      gl_Position = projectionMatrix * mv;

      // crisp tighter particles while displaying the name, softer aura outside letters
      float nameSizeK = mix(1.0, aName.w > 0.5 ? 0.72 : 0.65, nameActive);
      float nameAlphaK = mix(1.0, aName.w > 0.5 ? 0.85 : 0.24, nameActive);
      gl_PointSize = pointSize(aRnd.z * nameSizeK * (0.78 + 0.42 * spk), mv.z);
      vColor = mix(aColor, vec3(1.0, 0.90, 0.96), nameActive * aName.w * 0.35);
      // brighter spiral arms while it's a galaxy
      float galBoost = (1.0 - p1) * (0.08 + smoothstep(0.5, 0.0, rn) * 0.16);
      vAlpha = uAlpha * vis * spk * (0.175 + galBoost) * nameAlphaK * uDens;
    }`);
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false;
  pts.renderOrder = 5;
  pts.userData.refreshName = () => {
    sampleNameInto(nameAttr, N_TREE, CFG.recipient);
    nameBuf.needsUpdate = true;
  };
  treeGroup.add(pts);
  return pts;
}

/* =========================================================
   Ribbon (spiral from bottom to tip)
   ========================================================= */
function buildRibbon() {
  const pos = new Float32Array(N_RIBBON * 3);
  const off = new Float32Array(N_RIBBON * 3);
  const col = new Float32Array(N_RIBBON * 3);
  const rnd = new Float32Array(N_RIBBON * 4);
  const TURNS = 4.6;
  const H0 = 0.035, H1 = 0.96;
  for (let i = 0; i < N_RIBBON; i++) {
    const i3 = i * 3, i4 = i * 4;
    // Arc-length uniform sampling so bottom wide turns are as bright and dense as top turns
    const s = (1 - Math.sqrt(0.0064 + 0.9936 * rand())) / 0.92;
    const h = H0 + (H1 - H0) * s;
    // Negative angle so across the front (+z) the ribbon sweeps bottom-left -> top-right like reference
    const ang = -s * TURNS * Math.PI * 2 + Math.PI * 1.05;
    const isCore = rand() < 0.62;
    const rr = TREE_R * Math.pow(1 - h, 1.02) * (1.01 + gauss() * (isCore ? 0.01 : 0.025)) + 0.06;
    const band = gauss() * (isCore ? 0.032 : 0.085);
    pos[i3] = Math.cos(ang) * rr;
    pos[i3 + 1] = BASE_Y + h * TREE_H + band;
    pos[i3 + 2] = Math.sin(ang) * rr;
    off[i3] = gauss() * 0.6; off[i3 + 1] = gauss() * 0.6 - 0.3; off[i3 + 2] = gauss() * 0.6;
    const r = rand();
    const c = isCore ? (r < 0.55 ? COL_WHITE : COL_SECOND) : (r < 0.65 ? COL_PRIMARY : COL_SECOND);
    col[i3] = c.r; col[i3 + 1] = c.g; col[i3 + 2] = c.b;
    rnd[i4] = s; rnd[i4 + 1] = rand();
    rnd[i4 + 2] = (isCore ? 0.048 : 0.038) + rand() * 0.035;
    rnd[i4 + 3] = isCore ? 1 : 0;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aOff', new THREE.BufferAttribute(off, 3));
  g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aRnd', new THREE.BufferAttribute(rnd, 4));
  const mat = pointsMaterial({ uRib: { value: 0 } }, `
    uniform float uRib;
    attribute vec3 aOff; attribute vec3 aColor; attribute vec4 aRnd;
    varying vec3 vColor; varying float vAlpha;
    void main(){
      float s = aRnd.x;
      float behind = uRib - s;
      float local = clamp(behind / 0.05, 0.0, 1.0);
      float vis = step(0.0, behind);
      vec3 p = position + aOff * pow(1.0 - local, 2.0);
      float head = exp(-max(behind, 0.0) * 28.0) * (1.0 - step(0.999, uRib));
      float flow = 0.82 + 0.18 * sin(s * 55.0 - uTime * 3.0);
      float tw = 0.5 + 0.5 * sin(uTime * (1.5 + aRnd.y * 3.0) + aRnd.y * 50.0);
      float spk = aRnd.w > 0.5 ? (0.75 + 0.45 * tw) : (0.55 + 0.35 * tw);
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      gl_Position = projectionMatrix * mv;
      // Softly dim the back half of the ribbon so it wraps 3D around the pine tree
      vec3 radN = normalize(vec3(p.x, 0.0, p.z) + vec3(0.0001));
      float facing = normalize((modelViewMatrix * vec4(radN, 0.0)).xyz).z;
      float front = smoothstep(-0.32, 0.42, facing);
      float depthDim = mix(0.20, 1.0, front);
      gl_PointSize = pointSize(aRnd.z * (1.0 + head * 1.2) * (0.85 + 0.25 * spk), mv.z);
      vColor = mix(aColor, vec3(1.0), head * 0.6);
      float base = aRnd.w > 0.5 ? 0.62 : 0.36;
      vAlpha = vis * depthDim * (base * flow * spk + head * 1.4) * uDens;
    }`);
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false;
  pts.renderOrder = 6;
  treeGroup.add(pts);
  return pts;
}

/* =========================================================
   Heart on top
   ========================================================= */
const heartGroup = new THREE.Group();
heartGroup.position.set(0, HEART_Y, 0);
scene.add(heartGroup);

function heartXY(t) {
  const x = 16 * Math.pow(Math.sin(t), 3);
  const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
  return [x, y];
}

function buildHeart() {
  const S = 0.032;
  const pos = new Float32Array(N_HEART * 3);
  const start = new Float32Array(N_HEART * 3);
  const col = new Float32Array(N_HEART * 3);
  const rnd = new Float32Array(N_HEART * 4);
  const nOutline = Math.floor(N_HEART * 0.48);
  for (let i = 0; i < N_HEART; i++) {
    const i3 = i * 3, i4 = i * 4;
    let x, y, order, isOutline = i < nOutline;
    if (isOutline) {
      const u = i / nOutline;
      // draw from the bottom point, both halves simultaneously
      const half = rand() < 0.5 ? -1 : 1;
      const t = Math.PI - half * u * Math.PI;
      [x, y] = heartXY(t);
      x += gauss() * 0.22; y += gauss() * 0.22;
      order = u * 0.7;
    } else {
      const t = rand() * Math.PI * 2;
      const k = Math.pow(rand(), 0.58);
      [x, y] = heartXY(t);
      x *= k; y = y * k + (1 - k) * 2.0;
      order = 0.45 + rand() * 0.5;
    }
    pos[i3] = x * S;
    pos[i3 + 1] = y * S + 0.08;
    pos[i3 + 2] = gauss() * 0.035;
    // start from the tree tip (relative to heart center)
    start[i3] = gauss() * 0.1;
    start[i3 + 1] = TOP_Y - HEART_Y - 0.05 + gauss() * 0.08;
    start[i3 + 2] = gauss() * 0.1;
    const r = rand();
    const c = isOutline ? (r < 0.55 ? COL_SECOND : r < 0.85 ? COL_WHITE : COL_HEART) : (r < 0.6 ? COL_HEART : r < 0.9 ? COL_SECOND : COL_WHITE);
    col[i3] = c.r; col[i3 + 1] = c.g; col[i3 + 2] = c.b;
    rnd[i4] = order; rnd[i4 + 1] = rand();
    rnd[i4 + 2] = (isOutline ? 0.044 : 0.034) + rand() * 0.028;
    rnd[i4 + 3] = isOutline ? 1 : 0;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aStart', new THREE.BufferAttribute(start, 3));
  g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aRnd', new THREE.BufferAttribute(rnd, 4));
  const mat = pointsMaterial({ uHeart: { value: 0 }, uPulse: { value: 1 } }, `
    uniform float uHeart, uPulse;
    attribute vec3 aStart; attribute vec3 aColor; attribute vec4 aRnd;
    varying vec3 vColor; varying float vAlpha;
    void main(){
      float local = smoothstep(aRnd.x, aRnd.x + 0.3, uHeart);
      vec3 target = position * uPulse;
      vec3 p = mix(aStart, target, local);
      p.x += sin(local * 3.14159) * (aRnd.y - 0.5) * 0.5;
      float tw = 0.5 + 0.5 * sin(uTime * (2.0 + aRnd.y * 3.0) + aRnd.y * 70.0);
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      gl_Position = projectionMatrix * mv;
      gl_PointSize = pointSize(aRnd.z * (0.8 + 0.3 * tw), mv.z);
      vColor = aColor;
      float base = aRnd.w > 0.5 ? 0.62 : 0.28;
      vAlpha = step(0.001, local) * base * (0.65 + 0.35 * tw) * (0.4 + 0.6 * local) * (0.88 + (uPulse - 1.0) * 4.0) * uDens;
    }`);
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false;
  pts.renderOrder = 6;
  heartGroup.add(pts);
  return pts;
}

/* =========================================================
   Ground rings + dust
   ========================================================= */
const groundGroup = new THREE.Group();
groundGroup.position.y = BASE_Y - 0.05;
scene.add(groundGroup);

function buildGround() {
  const pos = new Float32Array(N_GROUND * 3);
  const col = new Float32Array(N_GROUND * 3);
  const rnd = new Float32Array(N_GROUND * 4);
  const rings = [2.0, 3.1, 4.2, 5.3, 6.5];
  for (let i = 0; i < N_GROUND; i++) {
    const i3 = i * 3, i4 = i * 4;
    const a = rand() * Math.PI * 2;
    const tR = rand();
    let r;
    if (tR < 0.54) r = rings[Math.floor(rand() * rings.length)] + gauss() * 0.06;
    else if (tR < 0.78) r = Math.sqrt(rand()) * 2.6; // soft glow pool under tree base
    else r = Math.sqrt(rand()) * 7.0;
    pos[i3] = Math.cos(a) * r;
    pos[i3 + 1] = gauss() * 0.03;
    pos[i3 + 2] = Math.sin(a) * r;
    pickColor(col, i3, rand());
    rnd[i4] = r / 7.0; rnd[i4 + 1] = rand(); rnd[i4 + 2] = 0.032 + rand() * 0.038; rnd[i4 + 3] = tR >= 0.54 && tR < 0.78 ? 1 : 0;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aRnd', new THREE.BufferAttribute(rnd, 4));
  const mat = pointsMaterial({ uGround: { value: 0 } }, `
    uniform float uGround;
    attribute vec3 aColor; attribute vec4 aRnd;
    varying vec3 vColor; varying float vAlpha;
    void main(){
      float tw = 0.5 + 0.5 * sin(uTime * (1.0 + aRnd.y * 2.5) + aRnd.y * 40.0);
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      gl_Position = projectionMatrix * mv;
      gl_PointSize = pointSize(aRnd.z * (0.7 + 0.5 * tw), mv.z);
      vColor = aColor;
      float reveal = smoothstep(uGround * 1.2, uGround * 1.2 - 0.2, aRnd.x);
      float pool = aRnd.w > 0.5 ? 1.45 : 1.0;
      vAlpha = reveal * pool * (0.055 + 0.095 * tw) * (1.0 - aRnd.x * 0.52) * uDens;
    }`);
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false;
  pts.renderOrder = 0;
  groundGroup.add(pts);
  return pts;
}

/* =========================================================
   Background stars / snow
   ========================================================= */
function buildStars() {
  const pos = new Float32Array(N_STARS * 3);
  const rnd = new Float32Array(N_STARS * 4);
  for (let i = 0; i < N_STARS; i++) {
    const i3 = i * 3, i4 = i * 4;
    pos[i3] = (rand() - 0.5) * 44;
    pos[i3 + 1] = (rand() - 0.5) * 26;
    pos[i3 + 2] = -16 + rand() * 14;
    rnd[i4] = 0.1 + rand() * 0.25; rnd[i4 + 1] = rand(); rnd[i4 + 2] = 0.032 + rand() * 0.048; rnd[i4 + 3] = rand();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aRnd', new THREE.BufferAttribute(rnd, 4));
  const mat = pointsMaterial({ uStar: { value: 0.6 }, uCamY: { value: 0 } }, `
    uniform float uStar, uCamY;
    attribute vec4 aRnd;
    varying vec3 vColor; varying float vAlpha;
    void main(){
      vec3 p = position;
      p.y = mod(p.y - uTime * aRnd.x + 13.0, 26.0) - 13.0 + uCamY;
      p.x += sin(uTime * 0.25 + aRnd.y * 20.0) * 0.35;
      float tw = 0.5 + 0.5 * sin(uTime * (0.8 + aRnd.y * 2.5) + aRnd.y * 80.0);
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      gl_Position = projectionMatrix * mv;
      gl_PointSize = min(pointSize(aRnd.z * (0.6 + 0.6 * tw), mv.z), 7.5 * uPR);
      vColor = mix(vec3(1.0), vec3(1.0, 0.84, 0.92), aRnd.w);
      vAlpha = uStar * (0.16 + 0.62 * pow(tw, 2.4));
    }`);
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false;
  pts.renderOrder = -10;
  scene.add(pts);
  return pts;
}

/* =========================================================
   Gift box (meshes)
   ========================================================= */
scene.add(new THREE.AmbientLight(0xffffff, 1.0));
const keyLight = new THREE.DirectionalLight(0xffffff, 1.6);
keyLight.position.set(3, 6, 5);
scene.add(keyLight);
const rimLight = new THREE.DirectionalLight(0xF4A6C8, 0.8);
rimLight.position.set(-4, 2, -2);
scene.add(rimLight);

function createGift() {
  const group = new THREE.Group();
  const mats = [];
  const mk = (color, emissive = 0x000000, ei = 0) => {
    const m = new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.0, emissive, emissiveIntensity: ei, transparent: true });
    mats.push(m);
    return m;
  };
  const boxMat = mk(0xEAE0E6, 0x3a1828, 0.12);
  const ribMat = mk(0xF19AC0, 0x7a2a50, 0.30);
  const W = 1.6, H = 1.2, LH = 0.3, RW = 0.26;

  const body = new THREE.Mesh(new THREE.BoxGeometry(W, H, W), boxMat);
  group.add(body);
  const rb1 = new THREE.Mesh(new THREE.BoxGeometry(W + 0.02, H + 0.005, RW), ribMat);
  const rb2 = new THREE.Mesh(new THREE.BoxGeometry(RW, H + 0.005, W + 0.02), ribMat);
  group.add(rb1, rb2);

  const lid = new THREE.Group();
  lid.position.y = H / 2 + LH / 2;
  const lidBox = new THREE.Mesh(new THREE.BoxGeometry(W + 0.12, LH, W + 0.12), boxMat);
  const lr1 = new THREE.Mesh(new THREE.BoxGeometry(W + 0.14, LH + 0.01, RW), ribMat);
  const lr2 = new THREE.Mesh(new THREE.BoxGeometry(RW, LH + 0.01, W + 0.14), ribMat);
  lid.add(lidBox, lr1, lr2);

  // bow
  const loopGeo = new THREE.TorusGeometry(0.3, 0.075, 12, 32);
  const loopL = new THREE.Mesh(loopGeo, ribMat);
  loopL.position.set(-0.27, LH / 2 + 0.2, 0);
  loopL.rotation.set(0, 0.35, 0.55);
  const loopR = new THREE.Mesh(loopGeo, ribMat);
  loopR.position.set(0.27, LH / 2 + 0.2, 0);
  loopR.rotation.set(0, -0.35, -0.55);
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 12), ribMat);
  knot.position.y = LH / 2 + 0.08;
  const tailGeo = new THREE.BoxGeometry(0.14, 0.42, 0.04);
  const tailL = new THREE.Mesh(tailGeo, ribMat);
  tailL.position.set(-0.13, LH / 2 - 0.08, 0.2); tailL.rotation.set(-1.25, 0, 0.5);
  const tailR = new THREE.Mesh(tailGeo, ribMat);
  tailR.position.set(0.13, LH / 2 - 0.08, 0.2); tailR.rotation.set(-1.25, 0, -0.5);
  lid.add(loopL, loopR, knot, tailL, tailR);
  group.add(lid);

  group.userData = { lid, mats, lidY: lid.position.y };
  group.rotation.set(0.32, -0.62, 0);
  return group;
}

function setGiftOpacity(gift, o) {
  gift.visible = o > 0.001;
  for (const m of gift.userData.mats) m.opacity = o;
}

/* =========================================================
   Build everything
   ========================================================= */
const tree = buildTree();
const ribbon = buildRibbon();
const heart = buildHeart();
const ground = buildGround();
const stars = buildStars();

// Invisible depth-only occluder cone inside the tree so the train (and back props)
// are properly occluded behind the pine tree in true 3D depth.
const treeOccluder = new THREE.Mesh(
  new THREE.ConeGeometry(TREE_R * 0.88, TREE_H * 0.90, 24),
  new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: true, depthTest: true })
);
treeOccluder.position.y = BASE_Y + TREE_H * 0.45;
treeOccluder.renderOrder = 1;
treeOccluder.visible = false;
treeGroup.add(treeOccluder);

const bigGift = createGift();
scene.add(bigGift);

/* =========================================================
   1. Under-tree Low-Poly 3D Toys & Gifts (arc around front base)
   ========================================================= */
const FLOOR_Y = BASE_Y - 0.05;
const groundPropsGroup = new THREE.Group();
scene.add(groundPropsGroup);

// Natural front semicircle arc (9 items: alternating large/medium/small, clear of ribbon & trunk)
const PROP_SPECS = [
  { build: () => createPropGift(0.42, 0.56, 0.40, 0xF6DFE9, 0xE85A8B), deg: 152, r: 2.88, sc: 0.94, rotY: 0.42 },
  { build: () => createTeddyBear(),                                    deg: 132, r: 3.04, sc: 1.06, rotY: 0.35 },
  { build: () => createPropGift(0.32, 0.28, 0.32, 0xE2C8F4, 0xF482B8), deg: 114, r: 3.16, sc: 0.96, rotY: -0.28 },
  { build: () => createToyCar(),                                       deg: 96,  r: 3.12, sc: 1.06, rotY: -0.35 },
  { build: () => createPropGift(0.46, 0.38, 0.42, 0xF7DFA8, 0xE05268), deg: 79,  r: 2.98, sc: 0.96, rotY: 0.26 },
  { build: () => createToyRobot(),                                     deg: 61,  r: 3.06, sc: 1.02, rotY: -0.32 },
  { build: () => createRacket(),                                       deg: 44,  r: 2.94, sc: 1.05, rotY: -0.45 },
  { build: () => createToyBall(),                                      deg: 35,  r: 3.22, sc: 0.96, rotY: 0.2 },
  { build: () => createPropGift(0.50, 0.30, 0.36, 0xF5C6B4, 0xFFF0CE), deg: 22,  r: 2.86, sc: 0.94, rotY: -0.42 },
];

const groundProps = PROP_SPECS.map((sp, i) => {
  const obj = sp.build();
  const rad = THREE.MathUtils.degToRad(sp.deg);
  const x = Math.cos(rad) * sp.r;
  const z = Math.sin(rad) * sp.r;
  obj.position.set(x, FLOOR_Y, z);
  obj.rotation.y = sp.rotY;
  obj.scale.setScalar(0.001);
  obj.visible = false;
  groundPropsGroup.add(obj);
  return { obj, x, z, baseScale: sp.sc, spawnAt: 10.2 + i * 0.2 };
});

// Sparkle burst particles for each prop's pop-in entrance
function buildPopSparkles() {
  const PER_PROP = 22;
  const N = groundProps.length * PER_PROP;
  const pos = new Float32Array(N * 3);
  const vel = new Float32Array(N * 3);
  const col = new Float32Array(N * 3);
  const meta = new Float32Array(N * 4); // x: spawnAt, y: phase, z: size, w: unused
  const gold = new THREE.Color('#FFE299');
  let k = 0;
  for (const gp of groundProps) {
    for (let j = 0; j < PER_PROP; j++, k++) {
      const k3 = k * 3, k4 = k * 4;
      const a = rand() * Math.PI * 2;
      const spd = 0.45 + rand() * 0.85;
      pos[k3] = gp.x + gauss() * 0.08;
      pos[k3 + 1] = FLOOR_Y + 0.22 + rand() * 0.16;
      pos[k3 + 2] = gp.z + gauss() * 0.08;
      vel[k3] = Math.cos(a) * spd;
      vel[k3 + 1] = 0.55 + rand() * 0.85;
      vel[k3 + 2] = Math.sin(a) * spd;
      const r = rand();
      const c = r < 0.45 ? gold : r < 0.8 ? COL_SECOND : COL_WHITE;
      col[k3] = c.r; col[k3 + 1] = c.g; col[k3 + 2] = c.b;
      meta[k4] = gp.spawnAt;
      meta[k4 + 1] = rand();
      meta[k4 + 2] = 0.045 + rand() * 0.045;
      meta[k4 + 3] = 0;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aVel', new THREE.BufferAttribute(vel, 3));
  g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aMeta', new THREE.BufferAttribute(meta, 4));
  const mat = pointsMaterial({ uSeqT: { value: 0 } }, `
    uniform float uSeqT;
    attribute vec3 aVel; attribute vec3 aColor; attribute vec4 aMeta;
    varying vec3 vColor; varying float vAlpha;
    void main(){
      float age = uSeqT - aMeta.x;
      float p = clamp(age / 0.85, 0.0, 1.0);
      float vis = step(0.0, age) * step(age, 0.85);
      vec3 m = position + aVel * (1.0 - pow(1.0 - p, 2.2));
      m.y -= p * p * 0.55;
      float tw = 0.5 + 0.5 * sin(uTime * 10.0 + aMeta.y * 40.0);
      vec4 mv = modelViewMatrix * vec4(m, 1.0);
      gl_Position = projectionMatrix * mv;
      gl_PointSize = pointSize(aMeta.z * (1.1 - 0.5 * p) * (0.7 + 0.4 * tw), mv.z);
      vColor = aColor;
      vAlpha = vis * (1.0 - p) * (1.0 - p) * 1.15;
    }`);
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false;
  pts.renderOrder = 6;
  scene.add(pts);
  return pts;
}
const popSparkles = buildPopSparkles();

/* =========================================================
   2. Glowing 3-Carriage Toy Train running outside the toys
   ========================================================= */
const TRAIN_R = 4.08;
const train = createToyTrain(TRAIN_R);
train.root.position.y = FLOOR_Y;
for (const u of train.units) u.scale.setScalar(1.26);
setGroupOpacity(train.root, 0);
scene.add(train.root);

// Depth-tested steam sparkle puffs rising from locomotive funnel
const N_SMOKE = 30;
const smokePos = new Float32Array(N_SMOKE * 3);
const smokeCol = new Float32Array(N_SMOKE * 3);
const smokeInfo = new Float32Array(N_SMOKE * 4); // x: age(0..1), y: vx, z: vy, w: vz
for (let i = 0; i < N_SMOKE; i++) {
  smokeInfo[i * 4] = 2.0; // inactive
  smokeCol[i * 3] = 1.0; smokeCol[i * 3 + 1] = 0.90; smokeCol[i * 3 + 2] = 0.96;
}
const smokeGeo = new THREE.BufferGeometry();
smokeGeo.setAttribute('position', new THREE.BufferAttribute(smokePos, 3));
smokeGeo.setAttribute('aColor', new THREE.BufferAttribute(smokeCol, 3));
smokeGeo.setAttribute('aAge', new THREE.BufferAttribute(new Float32Array(N_SMOKE), 1));
const smokeMat = new THREE.ShaderMaterial({
  uniforms: Object.assign({}, shared),
  vertexShader: COMMON_GLSL + `
    attribute vec3 aColor; attribute float aAge;
    varying vec3 vColor; varying float vAlpha;
    void main(){
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      gl_Position = projectionMatrix * mv;
      float alive = step(0.0, aAge) * step(aAge, 1.0);
      gl_PointSize = pointSize((0.06 + aAge * 0.14), mv.z);
      vColor = aColor;
      vAlpha = alive * sin(clamp(aAge, 0.0, 1.0) * 3.14159) * 0.55;
    }`,
  fragmentShader: POINT_FRAG,
  transparent: true,
  depthWrite: false,
  depthTest: true,
  blending: THREE.AdditiveBlending,
});
const trainSmoke = new THREE.Points(smokeGeo, smokeMat);
trainSmoke.frustumCulled = false;
trainSmoke.renderOrder = 3;
scene.add(trainSmoke);
let smokeIdx = 0, smokeAcc = 0;
const tmpStackPos = new THREE.Vector3();

function updateTrainSmoke(dt, active) {
  const ageAttr = smokeGeo.attributes.aAge;
  const posAttr = smokeGeo.attributes.position;
  if (active) {
    smokeAcc += dt;
    while (smokeAcc >= 0.075) {
      smokeAcc -= 0.075;
      train.stack.getWorldPosition(tmpStackPos);
      const i = smokeIdx;
      smokeIdx = (smokeIdx + 1) % N_SMOKE;
      smokePos[i * 3] = tmpStackPos.x + (rand() - 0.5) * 0.03;
      smokePos[i * 3 + 1] = tmpStackPos.y + 0.07;
      smokePos[i * 3 + 2] = tmpStackPos.z + (rand() - 0.5) * 0.03;
      smokeInfo[i * 4] = 0.0;
      smokeInfo[i * 4 + 1] = (rand() - 0.5) * 0.14;
      smokeInfo[i * 4 + 2] = 0.36 + rand() * 0.22;
      smokeInfo[i * 4 + 3] = (rand() - 0.5) * 0.14;
    }
  }
  for (let i = 0; i < N_SMOKE; i++) {
    let a = smokeInfo[i * 4];
    if (a <= 1.0) {
      a += dt * 0.85;
      smokeInfo[i * 4] = a;
      smokePos[i * 3] += smokeInfo[i * 4 + 1] * dt;
      smokePos[i * 3 + 1] += smokeInfo[i * 4 + 2] * dt;
      smokePos[i * 3 + 2] += smokeInfo[i * 4 + 3] * dt;
      ageAttr.array[i] = a;
    } else {
      ageAttr.array[i] = 2.0;
    }
  }
  posAttr.needsUpdate = true;
  ageAttr.needsUpdate = true;
}

/* =========================================================
   3. Santa's Sleigh + Reindeer flying across top every ~12s + Stardust Trail
   ========================================================= */
const SLEIGH_FIRST = 16.6;
const SLEIGH_PERIOD = 12.0;
const SLEIGH_DUR = 4.6;
const santa = createSantaSleigh();
santa.group.visible = false;
scene.add(santa.group);

const sleighCfg = { y: 5.15, z: -1.4, x0: -5.0, x1: 11.0, arc: 0.42, scale: 0.62 };

// Stardust trail behind Santa's sleigh
const N_TRAIL = IS_MOBILE ? 110 : 180;
const trailPos = new Float32Array(N_TRAIL * 3);
const trailCol = new Float32Array(N_TRAIL * 3);
const trailAge = new Float32Array(N_TRAIL);
const trailVel = new Float32Array(N_TRAIL * 3);
const trailGold = new THREE.Color('#FFE08A');
for (let i = 0; i < N_TRAIL; i++) {
  trailAge[i] = 2.0;
  const r = rand();
  const c = r < 0.45 ? trailGold : r < 0.82 ? COL_SECOND : COL_WHITE;
  trailCol[i * 3] = c.r; trailCol[i * 3 + 1] = c.g; trailCol[i * 3 + 2] = c.b;
}
const trailGeo = new THREE.BufferGeometry();
trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
trailGeo.setAttribute('aColor', new THREE.BufferAttribute(trailCol, 3));
trailGeo.setAttribute('aAge', new THREE.BufferAttribute(trailAge, 1));
const trailMat = pointsMaterial({}, `
  attribute vec3 aColor; attribute float aAge;
  varying vec3 vColor; varying float vAlpha;
  void main(){
    float alive = step(0.0, aAge) * step(aAge, 1.0);
    float tw = 0.55 + 0.45 * sin(uTime * 11.0 + position.x * 9.0 + position.y * 7.0);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = pointSize((0.045 + (1.0 - clamp(aAge, 0.0, 1.0)) * 0.068) * tw, mv.z);
    vColor = aColor;
    vAlpha = alive * pow(1.0 - clamp(aAge, 0.0, 1.0), 1.35) * 1.45 * tw;
  }`);
const sleighTrail = new THREE.Points(trailGeo, trailMat);
sleighTrail.frustumCulled = false;
sleighTrail.renderOrder = 2;
scene.add(sleighTrail);
let trailIdx = 0, trailAcc = 0;

function sleighPosAt(u) {
  const x = sleighCfg.x0 + (sleighCfg.x1 - sleighCfg.x0) * u;
  const y = sleighCfg.y + Math.sin(u * Math.PI) * sleighCfg.arc;
  return { x, y, z: sleighCfg.z };
}

function seedFrozenSleighTrail(uNow) {
  for (let i = 0; i < N_TRAIL; i++) {
    const back = (i / N_TRAIL) * 0.34;
    const u = uNow - back;
    if (u <= 0 || u >= 1) {
      trailAge[i] = 2.0;
      continue;
    }
    const p = sleighPosAt(u);
    const sc = sleighCfg.scale;
    const spread = back * 1.15;
    trailPos[i * 3] = p.x - 0.55 * sc + (rand() - 0.5) * 0.25 * sc;
    trailPos[i * 3 + 1] = p.y + 0.06 * sc - spread * 0.55 + (rand() - 0.5) * (0.14 + spread * 0.65) * sc;
    trailPos[i * 3 + 2] = p.z + (rand() - 0.5) * 0.25;
    trailAge[i] = back / 0.34;
  }
  trailGeo.attributes.position.needsUpdate = true;
  trailGeo.attributes.aAge.needsUpdate = true;
}

function updateSleigh(T, time, dt) {
  let active = false, u = 0;
  if (started && T >= SLEIGH_FIRST) {
    const cycleT = (T - SLEIGH_FIRST) % SLEIGH_PERIOD;
    if (cycleT < SLEIGH_DUR) {
      active = true;
      u = cycleT / SLEIGH_DUR;
    }
  }
  if (active) {
    const p = sleighPosAt(u);
    santa.group.position.set(p.x, p.y, p.z);
    santa.group.scale.setScalar(sleighCfg.scale);
    // Gentle pitch matching the arc slope
    const slope = Math.cos(u * Math.PI) * sleighCfg.arc * Math.PI / Math.max(1, sleighCfg.x1 - sleighCfg.x0);
    santa.group.rotation.set(0.06, 0.08, Math.atan(slope) * 0.85);
    santa.updateGallop(time);
    const fade = Math.min(seg(u, 0, 0.12), 1 - seg(u, 0.88, 1.0));
    setGroupOpacity(santa.group, fade);
  } else {
    santa.group.visible = false;
  }

  if (FREEZE) {
    if (active) seedFrozenSleighTrail(u);
    else {
      trailAge.fill(2.0);
      trailGeo.attributes.aAge.needsUpdate = true;
    }
    return;
  }

  if (active) {
    trailAcc += dt;
    const sc = sleighCfg.scale;
    while (trailAcc >= 0.016) {
      trailAcc -= 0.016;
      const i = trailIdx;
      trailIdx = (trailIdx + 1) % N_TRAIL;
      trailPos[i * 3] = santa.group.position.x - 0.55 * sc + (rand() - 0.5) * 0.14 * sc;
      trailPos[i * 3 + 1] = santa.group.position.y + 0.08 * sc + (rand() - 0.5) * 0.14 * sc;
      trailPos[i * 3 + 2] = sleighCfg.z + (rand() - 0.5) * 0.15;
      trailVel[i * 3] = -0.35 - rand() * 0.35;
      trailVel[i * 3 + 1] = -0.18 + (rand() - 0.5) * 0.28;
      trailVel[i * 3 + 2] = (rand() - 0.5) * 0.18;
      trailAge[i] = 0.0;
    }
  }
  for (let i = 0; i < N_TRAIL; i++) {
    if (trailAge[i] <= 1.0) {
      trailAge[i] += dt * 0.62;
      trailPos[i * 3] += trailVel[i * 3] * dt;
      trailPos[i * 3 + 1] += trailVel[i * 3 + 1] * dt;
      trailPos[i * 3 + 2] += trailVel[i * 3 + 2] * dt;
    }
  }
  trailGeo.attributes.position.needsUpdate = true;
  trailGeo.attributes.aAge.needsUpdate = true;
}

/* =========================================================
   Decorative Multi-Color Glowing Ornaments on the tree
   (purely decorative, tucked between ribbon turns so they never cover the ribbon)
   ========================================================= */
function makeGlowTexture(innerRgba, midRgba) {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0.0, 'rgba(255, 255, 255, 0.95)');
  g.addColorStop(0.22, innerRgba);
  g.addColorStop(0.55, midRgba);
  g.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

// Red, yellow, blue, green, purple, orange
const ORB_PALETTE = [
  { hex: 0xFF4D6D, emissive: 0xE62E56, inner: 'rgba(255, 110, 138, 0.92)', mid: 'rgba(255, 64, 102, 0.34)' },
  { hex: 0xFFD166, emissive: 0xE6A82E, inner: 'rgba(255, 224, 130, 0.92)', mid: 'rgba(255, 194, 68, 0.34)' },
  { hex: 0x4EA8FF, emissive: 0x267EE6, inner: 'rgba(120, 196, 255, 0.92)', mid: 'rgba(66, 154, 255, 0.34)' },
  { hex: 0x5CE68A, emissive: 0x26BD60, inner: 'rgba(130, 245, 168, 0.92)', mid: 'rgba(68, 214, 122, 0.34)' },
  { hex: 0xC77DFF, emissive: 0x9B4CE6, inner: 'rgba(216, 158, 255, 0.92)', mid: 'rgba(178, 98, 255, 0.34)' },
  { hex: 0xFF924C, emissive: 0xE66A22, inner: 'rgba(255, 174, 118, 0.92)', mid: 'rgba(255, 130, 56, 0.34)' },
];
const orbTextures = ORB_PALETTE.map((p) => makeGlowTexture(p.inner, p.mid));

const orbGroup = new THREE.Group();
treeGroup.add(orbGroup);
const orbGeo = new THREE.SphereGeometry(0.088, 16, 12);

// 18 ornaments (3 per color) distributed evenly by canopy surface area,
// placed halfway between spiral ribbon turns so they never overlap or cover the ribbon.
const N_ORBS = 18;
const RIBBON_TURNS = 4.6;
const RIBBON_H0 = 0.035;
const RIBBON_H1 = 0.96;
const orbs = [];
for (let i = 0; i < N_ORBS; i++) {
  // Area-weighted height from bottom (0.12) to near top (0.85) so lower wider tiers have more ornaments
  const u = (i + 0.5) / N_ORBS;
  const h = 0.85 - Math.sqrt(u) * 0.73;
  const s = (h - RIBBON_H0) / (RIBBON_H1 - RIBBON_H0);
  // Exact opposite side (+PI) from the spiral ribbon at height h, with small offset so it stays well clear of ribbon
  const ribbonAng = -s * RIBBON_TURNS * Math.PI * 2 + Math.PI * 1.05;
  const ang = ribbonAng + Math.PI + ((i % 3) - 1) * 0.32;
  // Slightly inside outer branch edge (ribbon sits outside at +0.06)
  const r = TREE_R * Math.pow(1 - h, 1.02) * 0.89;
  const x = Math.cos(ang) * r;
  const y = BASE_Y + h * TREE_H;
  const z = Math.sin(ang) * r;

  const ci = (i * 5 + Math.floor(i / 6)) % ORB_PALETTE.length;
  const pal = ORB_PALETTE[ci];
  const holder = new THREE.Group();
  holder.position.set(x, y, z);
  holder.visible = false;

  const coreMat = new THREE.MeshStandardMaterial({
    color: pal.hex,
    emissive: pal.emissive,
    emissiveIntensity: 0.72,
    roughness: 0.25,
    metalness: 0.1,
    transparent: true,
    opacity: 0,
  });
  const core = new THREE.Mesh(orbGeo, coreMat);
  holder.add(core);

  const haloMat = new THREE.SpriteMaterial({
    map: orbTextures[ci],
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: false,
  });
  const halo = new THREE.Sprite(haloMat);
  halo.scale.setScalar(0.42);
  holder.add(halo);

  orbGroup.add(holder);
  orbs.push({
    holder,
    core,
    coreMat,
    halo,
    haloMat,
    delay: (i / N_ORBS) * 1.4,
    phase: rand() * Math.PI * 2,
    speed: 1.5 + rand() * 1.5,
  });
}

/* =========================================================
   Code panel
   ========================================================= */
const esc = (s) => s.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
const CODE = [
  '// Christmas Eve',
  'const tree = new Pine();',
  '',
  'const light = gift.open();',
  'await light.spiral();',
  'const dust = light.scatter();',
  'await dust.gather();',
  '',
  'tree.formFrom(dust);',
  '',
  'await dust.trace(ribbon);',
  'tree.tip = heart(dust);',
  `write("${esc(CFG.greeting)}");`,
  `send("${esc(CFG.recipient)}");`,
];
// [start, end] in seconds for each line
// Name forms at 4.8-5.6, holds 2s (5.6-7.6), dissolves 7.6-8.3, forms tree 8.3-10.0
const CODE_TIMES = [
  [0.0, 0.12], [0.12, 0.3], [0.3, 0.3], [0.3, 0.5],
  [0.5, 1.2], [1.2, 2.4], [3.0, 4.2], [4.2, 4.2],
  [7.8, 8.6], [8.6, 8.6], [10.5, 12.5], [13.0, 14.3],
  [14.5, 15.5], [15.5, 16.5],
];

function tokenize(line) {
  if (line.startsWith('//')) return [['c', line]];
  const out = [];
  const re = /("[^"]*"?)|\b(const|await|new)\b|([A-Za-z_]\w*)(?=\()|([^"]+?)(?=$|"|\b(?:const|await|new)\b|[A-Za-z_]\w*\()/g;
  let m;
  while ((m = re.exec(line))) {
    if (m[1]) out.push(['s', m[1]]);
    else if (m[2]) out.push(['k', m[2]]);
    else if (m[3]) out.push(['f', m[3]]);
    else if (m[4]) out.push(['', m[4]]);
    if (m[0].length === 0) re.lastIndex++;
  }
  return out;
}
const CODE_TOKENS = CODE.map(tokenize);

const codeEl = document.getElementById('code-lines');
const lineEls = CODE.map((_, i) => {
  const d = document.createElement('div');
  d.className = 'code-line';
  codeEl.appendChild(d);
  return d;
});
const lineState = CODE.map(() => -1);
const cursorHTML = '<span class="cursor"></span>';
let cursorLine = -2;

function renderLine(i, n, withCursor) {
  let html = '', left = n;
  for (const [cls, text] of CODE_TOKENS[i]) {
    if (left <= 0) break;
    const part = text.slice(0, left);
    left -= part.length;
    const safe = part.replace(/&/g, '&amp;').replace(/</g, '&lt;');
    html += cls ? `<span class="tk-${cls}">${safe}</span>` : safe;
  }
  lineEls[i].innerHTML = `<span class="ln">${i + 1}</span>${html}${withCursor ? cursorHTML : ''}`;
}

function updateCode(t, started) {
  let cur = 0;
  for (let i = 0; i < CODE.length; i++) {
    const [a, b] = CODE_TIMES[i];
    if (started && t >= a) cur = i;
  }
  for (let i = 0; i < CODE.length; i++) {
    const [a, b] = CODE_TIMES[i];
    let n = -1;
    if (started && t >= a) {
      n = b > a ? Math.floor(CODE[i].length * clamp01((t - a) / (b - a)) + 0.0001) : CODE[i].length;
      if (t >= b) n = CODE[i].length;
    }
    const hasCursor = (!started && i === 0) || (started && i === cur);
    const key = n * 2 + (hasCursor ? 1 : 0);
    if (lineState[i] !== key) {
      lineState[i] = key;
      if (n < 0 && !hasCursor) lineEls[i].innerHTML = '';
      else renderLine(i, Math.max(n, 0), hasCursor);
    }
  }
}

/* =========================================================
   Wish text
   ========================================================= */
const titleEl = document.getElementById('wish-title');
const dividerEl = document.getElementById('wish-divider');
const toEl = document.getElementById('wish-to');
titleEl.textContent = CFG.greeting;
document.getElementById('wish-name').textContent = CFG.recipient;

function updateWish(t) {
  const p = seg(t, 14.5, 15.5);
  titleEl.style.setProperty('--p', (p * 1.1 - 0.07).toFixed(4));
  titleEl.style.opacity = p > 0 ? 1 : 0;
  dividerEl.style.opacity = easeOut(seg(t, 15.2, 15.9)).toFixed(3);
  const q = easeInOut(seg(t, 15.5, 16.5));
  toEl.style.opacity = q.toFixed(3);
  toEl.style.transform = `translateY(${((1 - q) * 6).toFixed(2)}px)`;
}

/* =========================================================
   Layout (landscape / portrait)
   ========================================================= */
let portrait = false;
function layout() {
  const w = innerWidth, h = innerHeight;
  const aspect = w / h;
  portrait = aspect < 1.05;
  document.body.classList.toggle('portrait', portrait);
  renderer.setSize(w, h);
  composer.setSize(w, h);
  bloom.resolution.set(w, h);
  camera.aspect = aspect;

  const tanH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  let frac = 0.72, shift = -0.025;
  let wishBottomFrac = 0.16;
  if (portrait) {
    // tree + toys + train in middle band; wish on top with open sky lane for Santa; code at bottom
    const codeEl = document.getElementById('code');
    const wishEl = document.getElementById('wish');
    wishBottomFrac = wishEl.getBoundingClientRect().bottom / h;
    const topPx = wishEl.getBoundingClientRect().bottom + h * 0.068;
    const botPx = codeEl.getBoundingClientRect().top - h * 0.045;
    const band = Math.max(0.28, (botPx - topPx) / h);
    // Fit the full glowing train track (diameter ~8.8) comfortably inside portrait screen width
    frac = Math.min(band, (0.90 * aspect * SCENE_H) / 9.05);
    const centerFrac = (topPx + botPx) / 2 / h; // 0 top .. 1 bottom
    shift = centerFrac - 0.5;
  }
  const visH = SCENE_H / frac;
  const dist = visH / (2 * tanH);
  const xShift = portrait ? 0 : visH * aspect * 0.07;
  camTarget.set(xShift, SCENE_MID + shift * visH, 0);
  camera.position.set(xShift, camTarget.y + dist * 0.06, dist);
  camera.lookAt(camTarget);
  camera.updateProjectionMatrix();

  shared.uScale.value = (h * DPR) / (2 * tanH);
  bgMat.uniforms.uAspect.value = aspect;
  tree.material.uniforms.uGalY.value = BASE_Y + 3.2;
  const visW = visH * aspect;
  tree.material.uniforms.uNameCenter.value.set(portrait ? 0 : xShift, camTarget.y + (portrait ? 0.15 : 0.1), 0);
  tree.material.uniforms.uNameScale.value = portrait
    ? Math.min(1.12, (visW * 0.86) / nameWorldW)
    : Math.min(1.5, (visW * 0.62) / nameWorldW);
  stars.material.uniforms.uCamY.value = camTarget.y;
  bigGift.position.x = xShift;
  bigGift.userData.baseY = SCENE_MID + 0.65;
  bigGift.userData.baseScale = 0.56;

  // Position Santa's sleigh flight lane cleanly clear of text & heart on both portrait and landscape
  if (portrait) {
    // Open sky corridor midway between "To: Quynh Anh" and the top of the heart
    const heartTopV = new THREE.Vector3(0, HEART_Y + 0.62, 0).project(camera);
    const heartTopFrac = (-heartTopV.y * 0.5 + 0.5);
    const laneFrac = wishBottomFrac + Math.max(0.028, (heartTopFrac - wishBottomFrac) * 0.44);
    const laneNdcY = 1 - laneFrac * 2;
    const zPlane = -1.2;
    const planeDist = dist - zPlane;
    const halfH = planeDist * tanH;
    const halfW = halfH * aspect;
    sleighCfg.z = zPlane;
    sleighCfg.y = camTarget.y + laneNdcY * halfH;
    sleighCfg.x0 = -halfW * 1.18;
    sleighCfg.x1 = halfW * 1.18;
    sleighCfg.arc = 0.22;
    sleighCfg.scale = Math.min(0.52, halfW * 0.105);
  } else {
    const zPlane = -1.6;
    const planeDist = dist - zPlane;
    const halfH = planeDist * tanH;
    const halfW = halfH * aspect;
    sleighCfg.z = zPlane;
    // Upper sky band well above the heart apex (~4.45) and high above "Merry Christmas"
    sleighCfg.y = Math.max(HEART_Y + 1.02, camTarget.y + halfH * 0.72);
    // Start right of noel.js code block, sweep cleanly across right sky
    sleighCfg.x0 = xShift - halfW * 0.36;
    sleighCfg.x1 = xShift + halfW * 1.14;
    sleighCfg.arc = 0.32;
    sleighCfg.scale = 0.62;
  }
}
addEventListener('resize', layout);
document.fonts && document.fonts.ready.then(() => {
  tree.userData.refreshName && tree.userData.refreshName();
  layout();
});

/* =========================================================
   Timeline
   ========================================================= */
const tapEl = document.getElementById('tap');
const replayEl = document.getElementById('replay');
let started = false;
let t = 0;
const FREEZE = params.has('freeze');
let audio = null;

function playMusic() {
  try {
    if (!audio) {
      audio = new Audio(CFG.music);
      audio.loop = true;
      audio.volume = 0.8;
      audio.addEventListener('error', () => { audio = null; });
    }
    audio.currentTime = 0;
    const p = audio.play();
    if (p && p.catch) p.catch(() => {});
  } catch (e) { /* no music, fine */ }
}

function start() {
  if (started) return;
  started = true;
  t = 0;
  tapEl.classList.add('hidden');
  document.body.classList.remove('idle');
  playMusic();
}

function replay() {
  t = 0;
  replayEl.classList.remove('show');
  playMusic();
}

addEventListener('pointerdown', (e) => {
  if (e.target === replayEl) return;
  start();
});
addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') start(); });
replayEl.addEventListener('click', (e) => { e.stopPropagation(); replay(); });

if (params.has('t')) {
  started = true;
  t = parseFloat(params.get('t')) || 0;
  tapEl.classList.add('hidden');
} else {
  document.body.classList.add('idle');
}

function update(time, dt) {
  shared.uTime.value = time;
  const T = started ? t : 0;

  // --- Gift ---
  const lidK = easeOut(seg(T, 0.5, 0.95));
  const giftFade = 1 - seg(T, 0.8, 1.2);
  const gift = bigGift.userData;
  const bob = started ? 0 : Math.sin(time * 2.0) * 0.06;
  bigGift.position.y = gift.baseY + bob;
  bigGift.scale.setScalar(gift.baseScale * (started ? 1 - seg(T, 0.8, 1.2) * 0.15 : 1 + Math.sin(time * 2.0) * 0.01));
  gift.lid.position.y = gift.lidY + lidK * 0.9;
  gift.lid.rotation.x = -lidK * 0.7;
  gift.lid.rotation.z = lidK * 0.35;
  bigGift.rotation.y = -0.62 + (started ? 0 : Math.sin(time * 0.8) * 0.12);
  setGiftOpacity(bigGift, giftFade);

  // --- Stars ---
  const starA = T < 1.2 ? 0.55 : T < 2.4 ? 0.55 - 0.3 * seg(T, 1.2, 1.5) : 0.25 + 0.75 * seg(T, 2.4, 4.0);
  stars.material.uniforms.uStar.value = started ? starA : 0.55;

  // --- Galaxy -> cylinder -> recipient name (2s) -> dissolve -> tree ---
  const u = tree.material.uniforms;
  u.uSpread.value = easeInOut(seg(T, 2.4, 3.3));
  u.uGalRot.value = Math.max(0, T - 2.4) * 1.1;
  u.uM1.value = seg(T, 4.2, 4.8);
  u.uToName.value = seg(T, 4.8, 5.6);
  u.uDissolve.value = seg(T, 7.6, 8.3);
  u.uM2.value = seg(T, 7.8, 10.0);
  tree.visible = started && T >= 2.4;
  treeOccluder.visible = started && T >= 9.6;
  // Keep treeGroup unrotated while showing the name so text faces viewer cleanly
  treeGroup.rotation.y = Math.max(0, T - 8.3) * 0.12;

  // --- Ribbon / heart / ground ---
  ribbon.material.uniforms.uRib.value = seg(T, 10.5, 12.5);
  ribbon.visible = T >= 10.5;
  heart.material.uniforms.uHeart.value = seg(T, 13.0, 14.3);
  heart.visible = T >= 13.0;
  const beat = T > 14.3 ? Math.pow(0.5 + 0.5 * Math.sin((T - 14.3) * 3.4), 6) : 0;
  heart.material.uniforms.uPulse.value = 1 + 0.07 * beat * seg(T, 14.3, 15.0);
  heartGroup.rotation.y = Math.sin(time * 0.6) * 0.15;
  ground.material.uniforms.uGround.value = easeOut(seg(T, 8.5, 10.5));
  ground.visible = T >= 8.5;
  groundGroup.rotation.y = time * 0.05;

  // --- Decorative multi-color twinkling ornaments ---
  const showOrbs = started && T >= 9.6;
  for (let i = 0; i < orbs.length; i++) {
    const o = orbs[i];
    const k = showOrbs ? easeOut(seg(T, 9.6 + o.delay, 10.4 + o.delay)) : 0;
    o.holder.visible = k > 0.005;
    if (o.holder.visible) {
      const tw = 0.5 + 0.5 * Math.sin(time * o.speed + o.phase);
      const s = k * (0.86 + 0.20 * tw);
      o.core.scale.setScalar(s);
      o.coreMat.opacity = k * (0.72 + 0.28 * tw);
      o.coreMat.emissiveIntensity = 0.45 + 0.55 * tw;
      o.halo.scale.setScalar(k * (0.34 + 0.16 * tw));
      o.haloMat.opacity = k * (0.32 + 0.30 * tw);
    }
  }

  // --- 1. Under-tree toys & gifts (sequential 0.2s pop-in with bounce + sparkles) ---
  for (let i = 0; i < groundProps.length; i++) {
    const gp = groundProps[i];
    const p = started ? seg(T, gp.spawnAt, gp.spawnAt + 0.48) : 0;
    gp.obj.visible = p > 0.001;
    if (gp.obj.visible) {
      const sc = Math.max(0.001, easeOutBack(p)) * gp.baseScale;
      gp.obj.scale.setScalar(sc);
      gp.obj.position.y = FLOOR_Y + Math.sin(p * Math.PI) * 0.22;
    }
  }
  popSparkles.material.uniforms.uSeqT.value = started ? T : 0;
  popSparkles.visible = started && T >= 10.2 && T <= 13.0;

  // --- 2. Glowing 3-carriage toy train circling outside the toys ---
  const trainFade = started ? easeInOut(seg(T, 11.8, 12.6)) : 0;
  setGroupOpacity(train.root, trainFade);
  if (trainFade > 0.004) {
    // Decreases angle so across the front (+Z) the train glides left -> right,
    // then curves smoothly behind the tree (occluded by treeOccluder)
    const baseAng = 3.85 - Math.max(0, T - 11.8) * 0.36;
    const offsets = [0, 0.148, 0.282, 0.416];
    for (let i = 0; i < train.units.length; i++) {
      const a = baseAng + offsets[i];
      const u = train.units[i];
      u.position.set(Math.cos(a) * TRAIN_R, 0, Math.sin(a) * TRAIN_R);
      u.rotation.y = Math.PI - a;
    }
  }
  updateTrainSmoke(dt, trainFade > 0.6 && !FREEZE);

  // --- 3. Santa's sleigh + reindeer flying every ~12s ---
  updateSleigh(T, time, dt);

  // --- Bloom ---
  bloom.strength = started ? 0.28 + 0.56 * seg(T, 2.4, 3.2) : 0.28;

  // --- DOM ---
  updateCode(T, started);
  updateWish(started ? T : 0);
  replayEl.classList.toggle('show', started && T >= 16.7);
}

layout();
const clock = new THREE.Clock();
let elapsed = 0;
const dbg = { frames: 0 };
window.__noel = dbg;
function frame() {
  const dt = Math.min(clock.getDelta(), 0.05);
  elapsed += dt;
  if (started && !FREEZE) t += dt;
  update(elapsed, dt);
  composer.render();
  dbg.frames++;
  requestAnimationFrame(frame);
}
frame();

// expose for debugging
dbg.setTime = (x) => { started = true; t = x; tapEl.classList.add('hidden'); document.body.classList.remove('idle'); };
dbg.setIdle = () => { started = false; t = 0; tapEl.classList.remove('hidden'); replayEl.classList.remove('show'); document.body.classList.add('idle'); };
