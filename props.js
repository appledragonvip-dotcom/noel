import * as THREE from 'three';

/* =========================================================
   Shared warm low-poly material with soft rose-gold rim glow
   ========================================================= */
const RIM_COLOR = new THREE.Color('#FFD6EA');

export function warmMat(hex, emissiveHex = 0x240E18, emissiveInt = 0.06, rimStr = 0.22) {
  const col = new THREE.Color(hex).multiplyScalar(0.76);
  const m = new THREE.MeshStandardMaterial({
    color: col,
    roughness: 0.58,
    metalness: 0.06,
    flatShading: true,
    emissive: emissiveHex,
    emissiveIntensity: emissiveInt * 0.52,
    transparent: true,
    opacity: 1,
  });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uRimCol = { value: RIM_COLOR };
    shader.uniforms.uRimStr = { value: rimStr * 0.62 };
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uRimCol;\nuniform float uRimStr;')
      .replace(
        '#include <dithering_fragment>',
        'float _fr = pow(1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), 2.4);\ngl_FragColor.rgb += uRimCol * _fr * uRimStr;\n#include <dithering_fragment>'
      );
  };
  return m;
}

export function makeGlowSpriteTex(innerRgba, midRgba) {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0.0, 'rgba(255,255,255,0.95)');
  g.addColorStop(0.28, innerRgba);
  g.addColorStop(0.6, midRgba);
  g.addColorStop(1.0, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function collectMats(root) {
  const mats = [];
  const seen = new Set();
  root.traverse((obj) => {
    if (obj.isMesh || obj.isSprite) {
      obj.renderOrder = obj.isSprite ? 3 : 2;
      const m = obj.material;
      if (m && !seen.has(m)) { seen.add(m); mats.push(m); }
    }
  });
  return mats;
}

export function setGroupOpacity(group, o) {
  group.visible = o > 0.004;
  const mats = group.userData._mats || (group.userData._mats = collectMats(group));
  for (const m of mats) {
    const base = m.userData._baseOp !== undefined ? m.userData._baseOp : (m.userData._baseOp = m.opacity);
    m.opacity = base * o;
  }
}

/* =========================================================
   1. Low-poly Teddy Bear (sitting, facing +Z)
   ========================================================= */
export function createTeddyBear() {
  const g = new THREE.Group();
  const fur = warmMat(0xC98850, 0x3A1E0C, 0.18, 0.42);
  const cream = warmMat(0xF5DABF, 0x3D2418, 0.16, 0.32);
  const bow = warmMat(0xF482B8, 0x6B1C42, 0.30, 0.42);
  const dark = warmMat(0x23141C, 0x000000, 0.0, 0.15);

  const add = (geo, mat, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    m.rotation.set(rx, ry, rz);
    g.add(m);
    return m;
  };

  // Sitting body + belly patch
  add(new THREE.SphereGeometry(0.21, 9, 7), fur, 0, 0.22, 0, 1.0, 1.12, 0.92);
  add(new THREE.SphereGeometry(0.14, 8, 6), cream, 0, 0.21, 0.11, 0.95, 1.05, 0.65);

  // Head + muzzle + eyes + nose
  add(new THREE.SphereGeometry(0.18, 9, 7), fur, 0, 0.49, 0.01, 1.04, 0.98, 0.96);
  add(new THREE.SphereGeometry(0.085, 8, 6), cream, 0, 0.45, 0.15, 1.15, 0.85, 0.8);
  add(new THREE.SphereGeometry(0.03, 6, 5), dark, 0, 0.48, 0.21, 1.2, 0.9, 0.8);
  add(new THREE.SphereGeometry(0.024, 6, 5), dark, -0.068, 0.52, 0.155);
  add(new THREE.SphereGeometry(0.024, 6, 5), dark, 0.068, 0.52, 0.155);

  // Ears
  add(new THREE.SphereGeometry(0.068, 7, 6), fur, -0.14, 0.63, -0.01, 1, 1, 0.6);
  add(new THREE.SphereGeometry(0.068, 7, 6), fur, 0.14, 0.63, -0.01, 1, 1, 0.6);
  add(new THREE.SphereGeometry(0.038, 6, 5), cream, -0.14, 0.63, 0.022, 1, 1, 0.4);
  add(new THREE.SphereGeometry(0.038, 6, 5), cream, 0.14, 0.63, 0.022, 1, 1, 0.4);

  // Outstretched sitting legs + paw pads
  add(new THREE.CylinderGeometry(0.072, 0.082, 0.22, 8), fur, -0.12, 0.09, 0.14, 1, 1, 1, Math.PI / 2.2, 0, 0.18);
  add(new THREE.CylinderGeometry(0.072, 0.082, 0.22, 8), fur, 0.12, 0.09, 0.14, 1, 1, 1, Math.PI / 2.2, 0, -0.18);
  add(new THREE.SphereGeometry(0.078, 7, 6), cream, -0.14, 0.085, 0.25, 0.9, 1.0, 0.45);
  add(new THREE.SphereGeometry(0.078, 7, 6), cream, 0.14, 0.085, 0.25, 0.9, 1.0, 0.45);

  // Arms
  add(new THREE.CylinderGeometry(0.056, 0.064, 0.22, 8), fur, -0.21, 0.30, 0.06, 1, 1, 1, 0.55, 0, 0.45);
  add(new THREE.CylinderGeometry(0.056, 0.064, 0.22, 8), fur, 0.21, 0.30, 0.06, 1, 1, 1, 0.55, 0, -0.45);

  // Pink bow tie
  add(new THREE.ConeGeometry(0.055, 0.09, 5), bow, -0.05, 0.36, 0.16, 1, 1, 0.6, 0, 0, -Math.PI / 2);
  add(new THREE.ConeGeometry(0.055, 0.09, 5), bow, 0.05, 0.36, 0.16, 1, 1, 0.6, 0, 0, Math.PI / 2);
  add(new THREE.SphereGeometry(0.028, 6, 5), bow, 0, 0.36, 0.17);

  collectMats(g);
  return g;
}

/* =========================================================
   2. Low-poly Gift Box (varied sizes & warm colors)
   ========================================================= */
export function createPropGift(w, h, d, boxHex, ribHex) {
  const g = new THREE.Group();
  const boxM = warmMat(boxHex, 0x301420, 0.15, 0.38);
  const ribM = warmMat(ribHex, 0x5A1C38, 0.26, 0.44);
  const lh = Math.max(0.06, h * 0.22);
  const rw = Math.min(w, d) * 0.18;

  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), boxM);
  body.position.y = h / 2;
  g.add(body);

  const r1 = new THREE.Mesh(new THREE.BoxGeometry(w + 0.012, h + 0.005, rw), ribM);
  r1.position.y = h / 2;
  const r2 = new THREE.Mesh(new THREE.BoxGeometry(rw, h + 0.005, d + 0.012), ribM);
  r2.position.y = h / 2;
  g.add(r1, r2);

  const lid = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, lh, d + 0.04), boxM);
  lid.position.y = h + lh * 0.35;
  const lr1 = new THREE.Mesh(new THREE.BoxGeometry(w + 0.05, lh + 0.008, rw), ribM);
  lr1.position.y = h + lh * 0.35;
  const lr2 = new THREE.Mesh(new THREE.BoxGeometry(rw, lh + 0.008, d + 0.05), ribM);
  lr2.position.y = h + lh * 0.35;
  g.add(lid, lr1, lr2);

  const bowY = h + lh * 0.85;
  const loopR = Math.min(w, d) * 0.22;
  const loopGeo = new THREE.TorusGeometry(loopR, loopR * 0.28, 6, 14);
  const lL = new THREE.Mesh(loopGeo, ribM);
  lL.position.set(-loopR * 0.85, bowY + loopR * 0.55, 0);
  lL.rotation.set(0, 0.3, 0.55);
  const lR = new THREE.Mesh(loopGeo, ribM);
  lR.position.set(loopR * 0.85, bowY + loopR * 0.55, 0);
  lR.rotation.set(0, -0.3, -0.55);
  const knot = new THREE.Mesh(new THREE.SphereGeometry(loopR * 0.42, 7, 6), ribM);
  knot.position.set(0, bowY + loopR * 0.18, 0);
  g.add(lL, lR, knot);

  collectMats(g);
  return g;
}

/* =========================================================
   3. Low-poly Retro Toy Robot
   ========================================================= */
export function createToyRobot() {
  const g = new THREE.Group();
  const bodyM = warmMat(0x9CC6DF, 0x1A2E40, 0.18, 0.44);
  const headM = warmMat(0xDFECF4, 0x262838, 0.18, 0.44);
  const goldM = warmMat(0xFFD166, 0x5A3A0E, 0.28, 0.45);
  const coralM = warmMat(0xFF6B8B, 0x701A34, 0.35, 0.45);
  const visorM = warmMat(0x281D36, 0x0C0818, 0.05, 0.2);
  const eyeM = warmMat(0xFFE999, 0xFFC845, 0.85, 0.2);

  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    g.add(m);
    return m;
  };

  // Feet & legs
  add(new THREE.BoxGeometry(0.11, 0.06, 0.16), coralM, -0.085, 0.03, 0.02);
  add(new THREE.BoxGeometry(0.11, 0.06, 0.16), coralM, 0.085, 0.03, 0.02);
  add(new THREE.CylinderGeometry(0.042, 0.045, 0.15, 7), headM, -0.085, 0.13, 0);
  add(new THREE.CylinderGeometry(0.042, 0.045, 0.15, 7), headM, 0.085, 0.13, 0);

  // Torso + chest panel + glowing buttons
  add(new THREE.BoxGeometry(0.28, 0.26, 0.18), bodyM, 0, 0.33, 0);
  add(new THREE.BoxGeometry(0.18, 0.14, 0.03), goldM, 0, 0.34, 0.095);
  add(new THREE.SphereGeometry(0.024, 6, 5), coralM, -0.045, 0.34, 0.115);
  add(new THREE.SphereGeometry(0.024, 6, 5), eyeM, 0.045, 0.34, 0.115);

  // Neck + boxy head + visor + glowing eyes + antenna
  add(new THREE.CylinderGeometry(0.04, 0.045, 0.05, 7), goldM, 0, 0.48, 0);
  add(new THREE.BoxGeometry(0.23, 0.18, 0.18), headM, 0, 0.59, 0);
  add(new THREE.BoxGeometry(0.18, 0.075, 0.025), visorM, 0, 0.60, 0.088);
  add(new THREE.SphereGeometry(0.024, 6, 5), eyeM, -0.048, 0.60, 0.102);
  add(new THREE.SphereGeometry(0.024, 6, 5), eyeM, 0.048, 0.60, 0.102);
  add(new THREE.CylinderGeometry(0.026, 0.026, 0.04, 7), goldM, -0.13, 0.59, 0, 0, 0, Math.PI / 2);
  add(new THREE.CylinderGeometry(0.026, 0.026, 0.04, 7), goldM, 0.13, 0.59, 0, 0, 0, Math.PI / 2);
  add(new THREE.CylinderGeometry(0.012, 0.012, 0.09, 6), goldM, 0, 0.72, 0);
  add(new THREE.SphereGeometry(0.034, 7, 6), coralM, 0, 0.78, 0);

  // Arms (left relaxed, right waving cheerfully)
  add(new THREE.CylinderGeometry(0.035, 0.035, 0.21, 7), headM, -0.19, 0.32, 0.01, 0.2, 0, 0.22);
  add(new THREE.SphereGeometry(0.042, 6, 5), goldM, -0.22, 0.21, 0.03);
  add(new THREE.CylinderGeometry(0.035, 0.035, 0.21, 7), headM, 0.20, 0.39, 0.02, -0.2, 0, -2.35);
  add(new THREE.SphereGeometry(0.042, 6, 5), goldM, 0.28, 0.48, 0.04);

  collectMats(g);
  return g;
}

/* =========================================================
   4. Low-poly Tennis / Badminton Racket
   ========================================================= */
export function createRacket() {
  const g = new THREE.Group();
  const rig = new THREE.Group();
  const frameM = warmMat(0xF0789A, 0x5C1B34, 0.24, 0.45);
  const goldM = warmMat(0xFFD57A, 0x52340C, 0.22, 0.4);
  const gripM = warmMat(0xF6E3CF, 0x3A2418, 0.16, 0.32);
  const strM = warmMat(0xFFF3FA, 0x6A3A50, 0.35, 0.2);

  // Handle + butt cap + shaft
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.22, 7), gripM);
  grip.position.y = 0.11;
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.025, 7), goldM);
  cap.position.y = 0.012;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.16, 6), goldM);
  shaft.position.y = 0.28;
  rig.add(grip, cap, shaft);

  // V-throat
  const tL = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.14, 6), frameM);
  tL.position.set(-0.042, 0.39, 0); tL.rotation.z = 0.42;
  const tR = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.14, 6), frameM);
  tR.position.set(0.042, 0.39, 0); tR.rotation.z = -0.42;
  rig.add(tL, tR);

  // Oval head hoop
  const headY = 0.58;
  const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.020, 7, 18), frameM);
  hoop.position.y = headY;
  hoop.scale.set(0.84, 1.12, 0.75);
  rig.add(hoop);

  // Criss-cross strings
  for (let i = -2; i <= 2; i++) {
    const x = i * 0.046;
    const halfH = Math.sqrt(Math.max(0.01, 1 - (x / 0.138) ** 2)) * 0.18;
    const v = new THREE.Mesh(new THREE.BoxGeometry(0.006, halfH * 2, 0.006), strM);
    v.position.set(x, headY, 0);
    rig.add(v);
  }
  for (let j = -2; j <= 2; j++) {
    const y = j * 0.058;
    const halfW = Math.sqrt(Math.max(0.01, 1 - (y / 0.184) ** 2)) * 0.135;
    const h = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2, 0.006, 0.006), strM);
    h.position.set(0, headY + y, 0);
    rig.add(h);
  }

  // Slight jaunty lean
  rig.rotation.set(-0.22, 0.15, -0.26);
  rig.position.set(0.05, 0.02, 0);
  g.add(rig);

  collectMats(g);
  return g;
}

/* =========================================================
   5. Low-poly Festive Toy Ball
   ========================================================= */
export function createToyBall() {
  const g = new THREE.Group();
  const baseM = warmMat(0xFFE6AD, 0x523414, 0.22, 0.42);
  const redM = warmMat(0xEE5674, 0x62162A, 0.28, 0.45);
  const blueM = warmMat(0x64B8EE, 0x163858, 0.24, 0.42);

  const R = 0.165;
  const sph = new THREE.Mesh(new THREE.IcosahedronGeometry(R, 1), baseM);
  sph.position.y = R;
  g.add(sph);

  const band1 = new THREE.Mesh(new THREE.TorusGeometry(R * 0.99, 0.018, 6, 18), redM);
  band1.position.y = R;
  band1.rotation.set(Math.PI / 2.2, 0.4, 0);
  const band2 = new THREE.Mesh(new THREE.TorusGeometry(R * 0.99, 0.018, 6, 18), blueM);
  band2.position.y = R;
  band2.rotation.set(0.35, Math.PI / 2.4, 0);
  const capTop = new THREE.Mesh(new THREE.SphereGeometry(0.048, 7, 5), redM);
  capTop.position.set(0.04, R * 1.88, 0.04);
  g.add(band1, band2, capTop);

  collectMats(g);
  return g;
}

/* =========================================================
   6. Low-poly Vintage Toy Car (facing +X)
   ========================================================= */
export function createToyCar() {
  const g = new THREE.Group();
  const redM = warmMat(0xE84E6D, 0x5E1428, 0.22, 0.44);
  const creamM = warmMat(0xFCE5EE, 0x422030, 0.18, 0.4);
  const glassM = warmMat(0x3B2852, 0x140A24, 0.10, 0.3);
  const tireM = warmMat(0x281D2C, 0x05020A, 0.04, 0.2);
  const goldM = warmMat(0xFFD572, 0x5C3A0E, 0.28, 0.42);
  const lampM = warmMat(0xFFF6C8, 0xFFE082, 0.95, 0.2);

  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    g.add(m);
    return m;
  };

  // Lower chassis + hood
  add(new THREE.BoxGeometry(0.58, 0.13, 0.29), redM, 0, 0.135, 0);
  // Cabin roof
  add(new THREE.BoxGeometry(0.31, 0.125, 0.25), creamM, -0.04, 0.255, 0);
  // Front & rear windows
  add(new THREE.BoxGeometry(0.32, 0.08, 0.21), glassM, -0.04, 0.255, 0);
  add(new THREE.BoxGeometry(0.24, 0.08, 0.26), glassM, -0.04, 0.255, 0);

  // Gold bumpers
  add(new THREE.BoxGeometry(0.035, 0.04, 0.30), goldM, 0.30, 0.095, 0);
  add(new THREE.BoxGeometry(0.035, 0.04, 0.30), goldM, -0.30, 0.095, 0);

  // Headlights & taillights
  add(new THREE.SphereGeometry(0.028, 6, 5), lampM, 0.295, 0.155, -0.095);
  add(new THREE.SphereGeometry(0.028, 6, 5), lampM, 0.295, 0.155, 0.095);

  // 4 Wheels + gold hubcaps
  const wheelGeo = new THREE.CylinderGeometry(0.078, 0.078, 0.052, 10);
  const hubGeo = new THREE.CylinderGeometry(0.038, 0.038, 0.058, 8);
  for (const wx of [-0.18, 0.18]) {
    for (const wz of [-0.155, 0.155]) {
      add(wheelGeo, tireM, wx, 0.078, wz, Math.PI / 2);
      add(hubGeo, goldM, wx, 0.078, wz, Math.PI / 2);
    }
  }

  collectMats(g);
  return g;
}

/* =========================================================
   7. Glowing Miniature Christmas Train (Locomotive + 3 Gift Carriages + Track)
   ========================================================= */
export function createToyTrain(trackRadius) {
  const root = new THREE.Group();

  // --- Subtle glowing circular rail track ---
  const track = new THREE.Group();
  const railM = warmMat(0xE8C288, 0x5A3A18, 0.24, 0.3);
  const tieM = warmMat(0x704338, 0x220E14, 0.12, 0.2);

  for (const dr of [-0.068, 0.068]) {
    const rail = new THREE.Mesh(new THREE.TorusGeometry(trackRadius + dr, 0.011, 6, 84), railM);
    rail.rotation.x = Math.PI / 2;
    rail.position.y = 0.014;
    track.add(rail);
  }
  const tieGeo = new THREE.BoxGeometry(0.20, 0.010, 0.038);
  const N_TIES = 44;
  for (let i = 0; i < N_TIES; i++) {
    const a = (i / N_TIES) * Math.PI * 2;
    const tie = new THREE.Mesh(tieGeo, tieM);
    tie.position.set(Math.cos(a) * trackRadius, 0.006, Math.sin(a) * trackRadius);
    tie.rotation.y = -a;
    track.add(tie);
  }
  root.add(track);

  // Shared train materials
  const wheelM = warmMat(0x322036, 0x100614, 0.08, 0.25);
  const goldM = warmMat(0xFFD572, 0x6E4810, 0.36, 0.45);
  const winGlowM = warmMat(0xFFF3B8, 0xFFD966, 1.05, 0.2);
  const warmGlowTex = makeGlowSpriteTex('rgba(255, 232, 165, 0.92)', 'rgba(255, 185, 110, 0.32)');
  const pinkGlowTex = makeGlowSpriteTex('rgba(255, 200, 232, 0.90)', 'rgba(244, 130, 190, 0.30)');

  function addWheels(parent, zList) {
    const wGeo = new THREE.CylinderGeometry(0.052, 0.052, 0.026, 9);
    const hGeo = new THREE.CylinderGeometry(0.024, 0.024, 0.030, 7);
    for (const wz of zList) {
      for (const wx of [-0.072, 0.072]) {
        const w = new THREE.Mesh(wGeo, wheelM);
        w.position.set(wx, 0.054, wz); w.rotation.z = Math.PI / 2;
        const h = new THREE.Mesh(hGeo, goldM);
        h.position.set(wx, 0.054, wz); h.rotation.z = Math.PI / 2;
        parent.add(w, h);
      }
    }
  }

  // Each train unit faces +Z in local space
  const units = [];

  // --- Unit 0: Locomotive ---
  const loco = new THREE.Group();
  const locoRed = warmMat(0xDF4266, 0x6B1430, 0.32, 0.48);
  const locoRoof = warmMat(0xFCE2EE, 0x4C2236, 0.22, 0.42);

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.045, 0.46), wheelM);
  chassis.position.set(0, 0.085, 0);
  loco.add(chassis);

  // Cylindrical boiler (front +Z)
  const boiler = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.082, 0.28, 10), locoRed);
  boiler.rotation.x = Math.PI / 2;
  boiler.position.set(0, 0.175, 0.06);
  loco.add(boiler);
  // Boiler gold bands + front nose cap
  for (const bz of [0.02, 0.14]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.084, 0.010, 6, 12), goldM);
    ring.position.set(0, 0.175, bz);
    loco.add(ring);
  }
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.078, 8, 6), goldM);
  nose.scale.set(1, 1, 0.4);
  nose.position.set(0, 0.175, 0.20);
  loco.add(nose);

  // Smokestack funnel
  const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.022, 0.12, 8), goldM);
  stack.position.set(0, 0.29, 0.135);
  loco.add(stack);

  // Cab (back -Z) with glowing warm windows
  const cab = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.20, 0.17), locoRed);
  cab.position.set(0, 0.205, -0.145);
  const cabWin = new THREE.Mesh(new THREE.BoxGeometry(0.178, 0.078, 0.10), winGlowM);
  cabWin.position.set(0, 0.235, -0.145);
  const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.03, 0.21), locoRoof);
  cabRoof.position.set(0, 0.315, -0.145);
  loco.add(cab, cabWin, cabRoof);

  // Cowcatcher
  const catcher = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.09, 4), goldM);
  catcher.rotation.set(Math.PI / 2, Math.PI / 4, 0);
  catcher.position.set(0, 0.07, 0.255);
  loco.add(catcher);

  // Glowing headlight bulb + depth-tested glow halo
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.028, 7, 6), winGlowM);
  lamp.position.set(0, 0.205, 0.22);
  loco.add(lamp);
  const lampSprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: warmGlowTex,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: true,
  }));
  lampSprite.position.set(0, 0.205, 0.25);
  lampSprite.scale.setScalar(0.38);
  loco.add(lampSprite);

  addWheels(loco, [-0.14, 0.0, 0.14]);
  root.add(loco);
  units.push(loco);

  // --- Units 1..3: 3 Gift Carriages ---
  const carStyles = [
    { bed: 0x52A8CE, g1: [0xF6D9E8, 0xE85284], g2: [0xFFE08C, 0xDF4E66] },
    { bed: 0xE6AE52, g1: [0xD9C0F5, 0xF482B8], g2: [0x7CE0A2, 0xFFF0CE] },
    { bed: 0xC668A8, g1: [0xFFD6EA, 0xFF6B8B], g2: [0x88CCFF, 0xFFE699] },
  ];

  for (let c = 0; c < 3; c++) {
    const st = carStyles[c];
    const car = new THREE.Group();
    const bedM = warmMat(st.bed, 0x261428, 0.24, 0.44);

    // Base + low wagon sides
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, 0.34), wheelM);
    base.position.set(0, 0.085, 0);
    const walls = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.075, 0.32), bedM);
    walls.position.set(0, 0.135, 0);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.178, 0.016, 0.33), goldM);
    trim.position.set(0, 0.172, 0);
    // Coupling bar forward
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.018, 0.12), goldM);
    bar.position.set(0, 0.085, 0.21);
    car.add(base, walls, trim, bar);

    // Stacked mini gifts inside carriage
    const mg1 = createPropGift(0.115, 0.105, 0.115, st.g1[0], st.g1[1]);
    mg1.position.set(-0.01, 0.17, 0.065);
    mg1.rotation.y = 0.22;
    const mg2 = createPropGift(0.10, 0.13, 0.10, st.g2[0], st.g2[1]);
    mg2.position.set(0.012, 0.17, -0.07);
    mg2.rotation.y = -0.3;
    car.add(mg1, mg2);

    // Soft carriage fairy-light glow (depth-tested so occluded behind tree!)
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: c % 2 === 0 ? pinkGlowTex : warmGlowTex,
      transparent: true,
      opacity: 0.52,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: true,
    }));
    glow.position.set(0, 0.21, 0);
    glow.scale.setScalar(0.32);
    car.add(glow);

    addWheels(car, [-0.10, 0.10]);
    root.add(car);
    units.push(car);
  }

  collectMats(root);
  return { root, track, units, stack };
}

/* =========================================================
   8. Low-poly Santa's Sleigh + 2 Galloping Reindeer (facing +X)
   ========================================================= */
export function createSantaSleigh() {
  const g = new THREE.Group();
  const redM = warmMat(0xE23D5E, 0x6B1228, 0.34, 0.48);
  const goldM = warmMat(0xFFD670, 0x6E4A10, 0.38, 0.45);
  const whiteM = warmMat(0xFFF4F8, 0x523044, 0.26, 0.38);
  const skinM = warmMat(0xF8CFB8, 0x4A261C, 0.20, 0.30);
  const deerM = warmMat(0xB8784A, 0x3D200E, 0.24, 0.44);
  const antlerM = warmMat(0xF0C982, 0x5A3A10, 0.30, 0.42);
  const noseRedM = warmMat(0xFF3358, 0xFF1F4B, 1.35, 0.2);
  const sackM = warmMat(0xD89E6A, 0x402410, 0.22, 0.36);

  const add = (parent, geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    parent.add(m);
    return m;
  };

  // --- Sleigh (at x = -0.35) ---
  const sleigh = new THREE.Group();
  sleigh.position.set(-0.38, 0, 0);
  // Body + curved backrest + front dashboard
  add(sleigh, new THREE.BoxGeometry(0.62, 0.18, 0.32), redM, 0, 0.15, 0);
  add(sleigh, new THREE.BoxGeometry(0.14, 0.28, 0.33), redM, -0.27, 0.25, 0, 0, 0, 0.22);
  add(sleigh, new THREE.BoxGeometry(0.10, 0.20, 0.33), redM, 0.28, 0.21, 0, 0, 0, -0.28);
  add(sleigh, new THREE.BoxGeometry(0.64, 0.025, 0.34), goldM, 0, 0.245, 0);
  // Twin gold runners
  for (const rz of [-0.145, 0.145]) {
    add(sleigh, new THREE.BoxGeometry(0.76, 0.026, 0.026), goldM, 0.04, 0.02, rz);
    add(sleigh, new THREE.TorusGeometry(0.08, 0.016, 6, 10, Math.PI * 0.8), goldM, 0.42, 0.10, rz, 0, 0, -Math.PI / 2);
    add(sleigh, new THREE.BoxGeometry(0.025, 0.09, 0.024), goldM, -0.18, 0.06, rz);
    add(sleigh, new THREE.BoxGeometry(0.025, 0.09, 0.024), goldM, 0.18, 0.06, rz);
  }
  // Gift sack in back
  add(sleigh, new THREE.SphereGeometry(0.15, 8, 6), sackM, -0.14, 0.30, 0);
  add(sleigh, new THREE.BoxGeometry(0.09, 0.09, 0.09), goldM, -0.12, 0.42, 0.05, 0.2, 0.3, 0.1);

  // Cute Santa sitting in sleigh
  add(sleigh, new THREE.CylinderGeometry(0.085, 0.115, 0.20, 8), redM, 0.08, 0.31, 0);
  add(sleigh, new THREE.SphereGeometry(0.075, 8, 6), skinM, 0.09, 0.46, 0);
  add(sleigh, new THREE.ConeGeometry(0.068, 0.12, 6), whiteM, 0.14, 0.40, 0, 0, 0, 2.85);
  add(sleigh, new THREE.TorusGeometry(0.074, 0.02, 6, 12), whiteM, 0.09, 0.51, 0, Math.PI / 2);
  add(sleigh, new THREE.ConeGeometry(0.07, 0.17, 7), redM, 0.05, 0.59, 0, 0, 0, 0.35);
  add(sleigh, new THREE.SphereGeometry(0.026, 6, 5), whiteM, 0.0, 0.67, 0);
  g.add(sleigh);

  // --- 2 Galloping Reindeer in front (+X) ---
  const legs = [];
  function buildDeer(xPos, zPos, isRudolph) {
    const d = new THREE.Group();
    d.position.set(xPos, 0.16, zPos);
    // Body + tail
    add(d, new THREE.BoxGeometry(0.34, 0.14, 0.13), deerM, 0, 0.08, 0);
    add(d, new THREE.SphereGeometry(0.036, 6, 5), whiteM, -0.18, 0.14, 0);
    // Neck + head + snout
    add(d, new THREE.CylinderGeometry(0.042, 0.055, 0.17, 7), deerM, 0.16, 0.18, 0, 0, 0, -0.45);
    add(d, new THREE.BoxGeometry(0.14, 0.085, 0.085), deerM, 0.23, 0.27, 0, 0, 0, -0.12);
    // Glowing red nose for lead Rudolph
    add(d, new THREE.SphereGeometry(0.026, 6, 5), isRudolph ? noseRedM : skinM, 0.31, 0.27, 0);
    if (isRudolph) {
      const nGlow = new THREE.Sprite(new THREE.SpriteMaterial({
        map: makeGlowSpriteTex('rgba(255, 110, 140, 0.95)', 'rgba(255, 45, 90, 0.35)'),
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        depthTest: false,
      }));
      nGlow.position.set(0.32, 0.27, 0);
      nGlow.scale.setScalar(0.24);
      d.add(nGlow);
    }
    // Branching gold antlers
    for (const sz of [-0.036, 0.036]) {
      add(d, new THREE.CylinderGeometry(0.008, 0.011, 0.15, 5), antlerM, 0.20, 0.37, sz, sz * 6.0, 0, 0.22);
      add(d, new THREE.CylinderGeometry(0.006, 0.008, 0.08, 5), antlerM, 0.23, 0.40, sz * 1.4, sz * 8.0, 0, -0.55);
    }
    // 4 pivoting legs for galloping animation
    const legGeo = new THREE.CylinderGeometry(0.018, 0.014, 0.19, 6);
    const legSpecs = [
      { x: 0.12, z: -0.045, ph: 0 },
      { x: 0.12, z: 0.045, ph: 0.5 },
      { x: -0.12, z: -0.045, ph: Math.PI },
      { x: -0.12, z: 0.045, ph: Math.PI + 0.5 },
    ];
    for (const ls of legSpecs) {
      const piv = new THREE.Group();
      piv.position.set(ls.x, 0.03, ls.z);
      const leg = new THREE.Mesh(legGeo, deerM);
      leg.position.y = -0.09;
      piv.add(leg);
      d.add(piv);
      legs.push({ piv, ph: ls.ph + (isRudolph ? 0 : 1.1) });
    }
    g.add(d);
  }

  buildDeer(0.46, 0.05, false);
  buildDeer(1.06, -0.04, true);

  // Thin glowing gold reins connecting Santa to reindeer
  for (const rz of [-0.07, 0.07]) {
    add(g, new THREE.BoxGeometry(1.18, 0.010, 0.010), goldM, 0.44, 0.36, rz, 0, 0, 0.03);
  }

  collectMats(g);
  // Sleigh flies in background sky layer (renderOrder = 1) so it stays behind HUD text cleanly
  g.traverse((o) => { if (o.isMesh || o.isSprite) o.renderOrder = o.isSprite ? 2 : 1; });

  return {
    group: g,
    updateGallop(time) {
      for (const l of legs) {
        l.piv.rotation.z = Math.sin(time * 9.5 + l.ph) * 0.65;
      }
    },
  };
}
