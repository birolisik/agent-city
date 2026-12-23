// Anime/chibi karakter: kodla üretilen toon gölgeli, konturlu model + yüz ifadeleri + animasyonlar.
import * as THREE from 'three';

const PI = Math.PI;
const HIP = 0.33;
const OUTLINE_COLOR = new THREE.Color('#2a1d3a');

// ---------- Ortak kaynaklar ----------
let _grad = null;
export function toonGradient() {
  if (!_grad) {
    const data = new Uint8Array([120, 190, 255]);
    _grad = new THREE.DataTexture(data, 3, 1, THREE.RedFormat);
    _grad.minFilter = _grad.magFilter = THREE.NearestFilter;
    _grad.needsUpdate = true;
  }
  return _grad;
}
const _matCache = new Map();
export function toon(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (!_matCache.has(key)) _matCache.set(key, new THREE.MeshToonMaterial({ color, gradientMap: toonGradient(), ...opts }));
  return _matCache.get(key);
}
export const outlineUniforms = { thick: { value: 0.012 } };
const outlineMat = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  uniforms: { ...outlineUniforms, col: { value: OUTLINE_COLOR } },
  vertexShader: 'uniform float thick; void main(){ vec3 p = position + normalize(normal) * thick; gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.0); }',
  fragmentShader: 'uniform vec3 col; void main(){ gl_FragColor = vec4(col,1.0); }',
});
export function setOutlineEnabled(on) { outlineMat.visible = on; outlineMat.needsUpdate = true; }

function addOutline(mesh) {
  const o = new THREE.Mesh(mesh.geometry, outlineMat);
  o.userData.outline = true;
  mesh.add(o);
  return mesh;
}
function mesh(geo, material, { outline = true, cast = true } = {}) {
  const m = new THREE.Mesh(geo, material);
  m.castShadow = cast;
  if (outline) addOutline(m);
  return m;
}

// ---------- Yüz dokusu ----------
const _faceCache = new Map();
function eyePath(ctx, cx, cy, rx, ry, variant, iris, side) {
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const dark = '#2a1d3a';
  if (variant === 'blink' || variant === 'sleepy' || variant === 'happy') {
    ctx.strokeStyle = dark; ctx.lineWidth = 11;
    ctx.beginPath();
    if (variant === 'happy') ctx.arc(cx, cy + ry * 0.25, rx * 0.75, PI * 1.12, PI * 1.88);
    else ctx.arc(cx, cy - ry * 0.25, rx * 0.75, PI * 0.12, PI * 0.88);
    ctx.stroke();
    return;
  }
  const lid = variant === 'bored' ? 0.42 : 0; // yarı kapalı göz kapağı
  ctx.save();
  ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, PI * 2); ctx.clip();
  ctx.fillStyle = '#ffffff'; ctx.fillRect(cx - rx, cy - ry, rx * 2, ry * 2);
  const g = ctx.createLinearGradient(0, cy - ry, 0, cy + ry);
  g.addColorStop(0, shade(iris, -0.45)); g.addColorStop(0.55, iris); g.addColorStop(1, shade(iris, 0.45));
  ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(cx, cy + ry * 0.05, rx * 0.78, ry * 0.92, 0, 0, PI * 2); ctx.fill();
  ctx.fillStyle = dark; ctx.beginPath(); ctx.ellipse(cx, cy + ry * 0.05, rx * 0.36, ry * 0.5, 0, 0, PI * 2); ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(cx - rx * 0.3, cy - ry * 0.32, rx * 0.25, 0, PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(cx + rx * 0.32, cy + ry * 0.38, rx * 0.12, 0, PI * 2); ctx.fill();
  if (lid) { ctx.fillStyle = '#ffe0c8'; ctx.fillRect(cx - rx - 4, cy - ry - 4, rx * 2 + 8, ry * 2 * lid + 4); }
  ctx.restore();
  // üst kirpik çizgisi
  ctx.strokeStyle = dark; ctx.lineWidth = 12;
  ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, PI * 1.05, PI * 1.95); ctx.stroke();
  ctx.lineWidth = 9; ctx.beginPath();
  ctx.moveTo(cx + side * rx * 0.95, cy - ry * 0.25); ctx.lineTo(cx + side * (rx + 16), cy - ry * 0.55); ctx.stroke();
  if (lid) { ctx.lineWidth = 10; ctx.beginPath(); ctx.moveTo(cx - rx, cy - ry + ry * 2 * lid); ctx.lineTo(cx + rx, cy - ry + ry * 2 * lid); ctx.stroke(); }
}
function shade(hex, amt) {
  const c = new THREE.Color(hex); const hsl = {}; c.getHSL(hsl);
  c.setHSL(hsl.h, hsl.s, Math.min(1, Math.max(0, hsl.l + amt * 0.5)));
  return '#' + c.getHexString();
}
export function faceTexture(iris, brow, variant) {
  const key = iris + brow + variant;
  if (_faceCache.has(key)) return _faceCache.get(key);
  const W = 512, H = 340;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, W, H);
  const ex = [150, 362], ey = 172, rx = 58, ry = 76;
  // yanaklar
  ctx.fillStyle = variant === 'happy' ? 'rgba(255,110,140,0.55)' : 'rgba(255,130,150,0.32)';
  for (const x of [104, 408]) { ctx.beginPath(); ctx.ellipse(x, 252, 36, 20, 0, 0, PI * 2); ctx.fill(); }
  // kaşlar
  ctx.strokeStyle = brow; ctx.lineWidth = 9; ctx.lineCap = 'round';
  const browLift = variant === 'bored' ? 12 : variant === 'talk' ? -4 : 0;
  for (const [i, x] of ex.entries()) {
    ctx.beginPath(); ctx.moveTo(x - 38, ey - ry - 26 + browLift + (i ? 0 : 0)); ctx.quadraticCurveTo(x, ey - ry - 40 + browLift, x + 38, ey - ry - 24 + browLift); ctx.stroke();
  }
  ex.forEach((x, i) => eyePath(ctx, x, ey, rx, ry, variant, iris, i ? 1 : -1));
  // ağız
  ctx.strokeStyle = '#7a3b48'; ctx.fillStyle = '#7a3b48'; ctx.lineWidth = 8;
  const mx = W / 2, my = 276;
  ctx.beginPath();
  if (variant === 'talk') { ctx.ellipse(mx, my + 4, 22, 18, 0, 0, PI * 2); ctx.fill(); ctx.fillStyle = '#ff8a9a'; ctx.beginPath(); ctx.ellipse(mx, my + 12, 12, 7, 0, 0, PI * 2); ctx.fill(); }
  else if (variant === 'happy') { ctx.moveTo(mx - 30, my - 6); ctx.quadraticCurveTo(mx, my + 34, mx + 30, my - 6); ctx.closePath(); ctx.fill(); }
  else if (variant === 'bored') { ctx.moveTo(mx - 18, my + 4); ctx.lineTo(mx + 18, my + 4); ctx.stroke(); }
  else if (variant === 'sleepy') { ctx.ellipse(mx, my + 4, 10, 8, 0, 0, PI * 2); ctx.stroke(); }
  else { ctx.moveTo(mx - 22, my); ctx.quadraticCurveTo(mx, my + 20, mx + 22, my); ctx.stroke(); }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  _faceCache.set(key, tex);
  return tex;
}

// ---------- Emoji sprite ----------
const _emoCache = new Map();
export function emojiTexture(ch) {
  if (_emoCache.has(ch)) return _emoCache.get(ch);
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = 'rgba(255,255,255,0.96)'; ctx.beginPath(); ctx.arc(64, 64, 58, 0, PI * 2); ctx.fill();
  ctx.strokeStyle = '#2a1d3a'; ctx.lineWidth = 6; ctx.stroke();
  ctx.font = '70px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(ch, 64, 72);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  _emoCache.set(ch, t);
  return t;
}

// ---------- Saç ----------
function sphereCap(r, phiStart, phiLen, thStart, thLen, mat) {
  return mesh(new THREE.SphereGeometry(r, 28, 18, phiStart, phiLen, thStart, thLen), mat, { outline: false });
}
function spike(len, rad, mat, from, dir) {
  const m = mesh(new THREE.ConeGeometry(rad, len, 8), mat, { outline: true });
  const d = dir.clone().normalize();
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
  m.position.copy(from).addScaledVector(d, len * 0.5);
  return m;
}
const HEAD_C = new THREE.Vector3(0, 0.2, 0);
function surfacePoint(r, phi, theta) { return new THREE.Vector3(-r * Math.cos(phi) * Math.sin(theta), r * Math.cos(theta), r * Math.sin(phi) * Math.sin(theta)).add(HEAD_C); }

function buildHair(style, color) {
  const g = new THREE.Group();
  const mat = toon(color);
  const R = 0.285;
  const cap = sphereCap(R, 0, PI * 2, 0, 1.16, mat); cap.position.copy(HEAD_C); cap.position.y += 0.004; g.add(cap);
  const capO = new THREE.Mesh(cap.geometry, outlineMat); cap.add(capO);
  const backLen = { kisa: 1.95, kuyruk: 1.95, uzun: 2.75, bob: 2.3, dikenli: 1.9 }[style] || 1.95;
  const back = sphereCap(style === 'bob' ? R + 0.025 : R, PI / 2 + 0.78, PI * 2 - 1.56, 0, backLen, mat);
  back.position.copy(HEAD_C); back.position.z -= 0.008; g.add(back);
  back.add(new THREE.Mesh(back.geometry, outlineMat));
  // kâkül
  const bangs = style === 'dikenli' ? [-2, -1, 0, 1, 2] : [-2, -1, 0, 1, 2];
  bangs.forEach((k) => {
    const phi = PI / 2 + k * 0.31, th = 1.12;
    const p = surfacePoint(R - 0.004, phi, th);
    const out = new THREE.Vector3(-Math.cos(phi) * 0.5, 0, Math.sin(phi) * 0.6);
    const dir = out.add(new THREE.Vector3(0, -1, 0.35)).normalize();
    const len = style === 'dikenli' ? 0.11 + (k === 0 ? 0.03 : 0) : 0.085 + (Math.abs(k) === 1 ? 0.015 : 0);
    g.add(spike(len, 0.07, mat, p, dir));
  });
  // yan perçemler
  for (const s of [-1, 1]) {
    const p = surfacePoint(R - 0.01, PI / 2 + s * 1.05, 1.52);
    g.add(spike(0.2, 0.055, mat, p, new THREE.Vector3(s * 0.25, -1, -0.05)));
  }
  const extras = { tail: null };
  if (style === 'kuyruk') {
    const pivot = new THREE.Group(); pivot.position.set(0, 0.34, -0.25); g.add(pivot);
    const knot = mesh(new THREE.SphereGeometry(0.045, 12, 10), toon('#ffd166'), { outline: false }); pivot.add(knot);
    const tail = mesh(new THREE.CapsuleGeometry(0.07, 0.2, 6, 10), mat); tail.position.set(0, -0.15, -0.04); tail.rotation.x = 0.35; pivot.add(tail);
    extras.tail = pivot;
  }
  if (style === 'uzun') {
    for (const s of [-1, 1]) {
      const l = mesh(new THREE.CapsuleGeometry(0.055, 0.28, 6, 10), mat); l.position.set(s * 0.215, 0.08, 0.02); g.add(l);
    }
  }
  if (style === 'dikenli') {
    for (let k = 0; k < 7; k++) {
      const phi = (k / 7) * PI * 2 + 0.3, th = 0.75;
      const p = surfacePoint(R - 0.01, phi, th);
      g.add(spike(0.17, 0.065, mat, p, p.clone().sub(HEAD_C).normalize().add(new THREE.Vector3(0, 0.6, 0))));
    }
    g.add(spike(0.2, 0.07, mat, surfacePoint(R, 0, 0.1), new THREE.Vector3(0, 1, 0.1)));
  }
  return { group: g, tail: extras.tail };
}

// ---------- Aksesuarlar ----------
function buildAccessory(kind, accent) {
  const g = new THREE.Group();
  if (kind === 'gozluk') {
    const m = toon('#26233a');
    for (const s of [-1, 1]) { const r = mesh(new THREE.TorusGeometry(0.066, 0.011, 8, 22), m, { outline: false }); r.position.set(s * 0.078, 0.172, 0.263); g.add(r); }
    const b = mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.06, 6), m, { outline: false }); b.rotation.z = PI / 2; b.position.set(0, 0.185, 0.268); g.add(b);
  } else if (kind === 'kulaklik') {
    const m = toon(accent || '#ff6b9d');
    const arc = mesh(new THREE.TorusGeometry(0.295, 0.017, 8, 28, PI), m, { outline: false }); arc.position.copy(HEAD_C); g.add(arc);
    for (const s of [-1, 1]) { const c = mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.055, 16), m, { outline: true }); c.rotation.z = PI / 2; c.position.set(s * 0.292, 0.2, 0); g.add(c); }
  } else if (kind === 'bere') {
    const m = toon(accent || '#e11d48');
    const b = mesh(new THREE.SphereGeometry(0.2, 18, 12), m, { outline: true }); b.scale.set(1.15, 0.42, 1.05); b.position.set(0.02, 0.45, 0.0); b.rotation.z = -0.15; g.add(b);
    const t = mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.05, 6), m, { outline: false }); t.position.set(0.02, 0.5, 0); g.add(t);
  } else if (kind === 'toka') {
    const m = toon(accent || '#fde047');
    const c = mesh(new THREE.SphereGeometry(0.03, 10, 8), m, { outline: false }); c.position.set(0.15, 0.4, 0.14); g.add(c);
    for (const s of [-1, 1]) { const w = mesh(new THREE.ConeGeometry(0.045, 0.1, 8), m, { outline: false }); w.rotation.z = s * PI / 2; w.position.set(0.15 + s * 0.06, 0.4, 0.14); g.add(w); }
  }
  return g;
}

// ---------- Tutulan eşyalar ----------
function buildProps() {
  const props = {};
  // raket
  { const g = new THREE.Group(); const m = toon('#e9edf5');
    const h = mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.14, 6), toon('#2d3047'), { outline: false }); h.position.y = -0.05; g.add(h);
    const ring = mesh(new THREE.TorusGeometry(0.085, 0.012, 8, 20), toon('#e11d48'), { outline: false }); ring.rotation.y = PI / 2; ring.position.y = -0.2; ring.scale.set(1, 1.25, 1); g.add(ring);
    const net = new THREE.Mesh(new THREE.CircleGeometry(0.08, 14), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.35, side: THREE.DoubleSide })); net.rotation.y = PI / 2; net.position.y = -0.2; net.scale.set(1, 1.25, 1); g.add(net);
    props.racket = g; }
  // pinpon raketi
  { const g = new THREE.Group();
    const h = mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.09, 6), toon('#c08552'), { outline: false }); h.position.y = -0.03; g.add(h);
    const d = mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.014, 16), toon('#e11d48'), { outline: false }); d.rotation.z = PI / 2; d.position.y = -0.12; g.add(d);
    props.paddle = g; }
  // fincan
  { const g = new THREE.Group();
    const c = mesh(new THREE.CylinderGeometry(0.045, 0.036, 0.075, 12), toon('#ffffff'), { outline: true }); c.position.set(0, -0.02, 0.03); g.add(c);
    const t = mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.008, 12), toon('#7b4a2a'), { outline: false }); t.position.set(0, 0.016, 0.03); g.add(t);
    const s = mesh(new THREE.TorusGeometry(0.025, 0.007, 6, 10), toon('#ffffff'), { outline: false }); s.position.set(0.045, -0.02, 0.03); g.add(s);
    props.cup = g; }
  // tabak (yemek)
  { const g = new THREE.Group();
    const p = mesh(new THREE.CylinderGeometry(0.09, 0.08, 0.016, 14), toon('#ffffff'), { outline: true }); p.position.set(0, -0.02, 0.07); g.add(p);
    const f1 = mesh(new THREE.SphereGeometry(0.035, 8, 6), toon('#f59e0b'), { outline: false }); f1.position.set(-0.02, 0.005, 0.07); g.add(f1);
    const f2 = mesh(new THREE.SphereGeometry(0.028, 8, 6), toon('#84cc16'), { outline: false }); f2.position.set(0.03, 0.002, 0.08); g.add(f2);
    props.plate = g; }
  // tablet
  { const g = new THREE.Group();
    const b = mesh(new THREE.BoxGeometry(0.15, 0.2, 0.014), toon('#2d3047'), { outline: true }); b.position.set(0, -0.07, 0.07); b.rotation.x = -0.3; g.add(b);
    const s = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.18), new THREE.MeshBasicMaterial({ color: '#9bdcff' })); s.position.set(0, -0.07, 0.0785); s.rotation.x = -0.3; g.add(s);
    props.tablet = g; }
  // dambıl (çift)
  { const g = new THREE.Group();
    const bar = mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.13, 6), toon('#9aa3b2'), { outline: false }); bar.rotation.z = PI / 2; bar.position.y = -0.01; g.add(bar);
    for (const s of [-1, 1]) { const w = mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 10), toon('#2d3047'), { outline: false }); w.rotation.z = PI / 2; w.position.set(s * 0.07, -0.01, 0); g.add(w); }
    props.dumbbell = g; }
  Object.values(props).forEach((p) => { p.visible = false; });
  return props;
}

// ---------- Ana yapı ----------
export function createCharacter(def) {
  const root = new THREE.Group();
  const rig = new THREE.Group(); rig.position.y = HIP; root.add(rig);
  const skin = def.cilt || '#ffe0c8';
  const mats = {
    skin: toon(skin), top: new THREE.MeshToonMaterial({ color: def.ust, gradientMap: toonGradient() }),
    bottom: new THREE.MeshToonMaterial({ color: def.alt, gradientMap: toonGradient() }),
    leg: new THREE.MeshToonMaterial({ color: def.alt, gradientMap: toonGradient() }),
    shoe: toon('#f4f4f8'),
  };
  const isCEO = def.rol === 'ceo';
  // gövde
  const torso = mesh(new THREE.CapsuleGeometry(0.13, 0.085, 6, 14), mats.top); torso.position.y = 0.15; rig.add(torso);
  const pelvis = mesh(new THREE.SphereGeometry(0.125, 14, 10), mats.bottom); pelvis.scale.set(1, 0.62, 0.95); pelvis.position.y = 0.01; rig.add(pelvis);
  let tie = null;
  if (isCEO) {
    const shirt = mesh(new THREE.BoxGeometry(0.1, 0.2, 0.02), toon('#ffffff'), { outline: false }); shirt.position.set(0, 0.2, 0.118); shirt.rotation.x = -0.05; rig.add(shirt);
    tie = mesh(new THREE.ConeGeometry(0.03, 0.17, 6), toon(def.kravat || '#e04f5f'), { outline: false }); tie.rotation.x = PI; tie.position.set(0, 0.17, 0.134); rig.add(tie);
    const knot = mesh(new THREE.SphereGeometry(0.028, 8, 6), toon(def.kravat || '#e04f5f'), { outline: false }); knot.position.set(0, 0.27, 0.13); rig.add(knot); tie = new THREE.Group().add(tie).add(knot); rig.add(tie);
  }
  // kafa
  const headPivot = new THREE.Group(); headPivot.position.set(0, 0.3, 0); rig.add(headPivot);
  const head = mesh(new THREE.SphereGeometry(0.26, 32, 22), mats.skin); head.position.copy(HEAD_C); headPivot.add(head);
  const faceGeo = new THREE.SphereGeometry(0.2645, 28, 20, PI / 2 - 0.7, 1.4, PI / 2 - 0.38, 0.95);
  const brow = new THREE.Color(def.sac).multiplyScalar(0.55);
  const faceMat = new THREE.MeshBasicMaterial({ map: faceTexture(def.goz, '#' + brow.getHexString(), 'open'), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const face = new THREE.Mesh(faceGeo, faceMat); face.position.copy(HEAD_C); headPivot.add(face);
  const hair = buildHair(def.sacStil || 'kisa', def.sac); headPivot.add(hair.group);
  const hairMeshes = hair.group;
  const accessories = {};
  if (def.aksesuar) {
    const a = buildAccessory(def.aksesuar, def.ust);
    headPivot.add(a); accessories[def.aksesuar] = a;
  }
  if (def.rol === 'asistan') { // mikrofonlu kulaklık
    const a = buildAccessory('kulaklik', '#7e57c2'); headPivot.add(a); accessories.kulaklik = a;
    const mic = mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.13, 6), toon('#2d3047'), { outline: false }); mic.position.set(0.25, 0.12, 0.1); mic.rotation.set(0.9, 0, 0.5); headPivot.add(mic);
    accessories.mic = mic;
  }
  // kollar
  const arms = {};
  for (const [side, sx] of [['L', 0.155], ['R', -0.155]]) {
    const piv = new THREE.Group(); piv.position.set(sx, 0.27, 0); rig.add(piv);
    const arm = mesh(new THREE.CapsuleGeometry(0.04, 0.1, 5, 10), mats.top); arm.position.y = -0.085; piv.add(arm);
    const hand = new THREE.Group(); hand.position.y = -0.185; piv.add(hand);
    const hm = mesh(new THREE.SphereGeometry(0.045, 10, 8), mats.skin); hand.add(hm);
    arms[side] = { piv, hand, arm };
  }
  // bacaklar
  const legs = {};
  for (const [side, sx] of [['L', 0.065], ['R', -0.065]]) {
    const hip = new THREE.Group(); hip.position.set(sx, 0, 0); rig.add(hip);
    const th = mesh(new THREE.CapsuleGeometry(0.05, 0.05, 5, 10), mats.leg); th.position.y = -0.075; hip.add(th);
    const knee = new THREE.Group(); knee.position.y = -0.15; hip.add(knee);
    const sh = mesh(new THREE.CapsuleGeometry(0.045, 0.06, 5, 10), mats.leg); sh.position.y = -0.075; knee.add(sh);
    const foot = mesh(new THREE.BoxGeometry(0.1, 0.055, 0.15), mats.shoe, { outline: true }); foot.position.set(0, -0.165, 0.025); knee.add(foot);
    legs[side] = { hip, knee };
  }
  // eşyalar
  const props = buildProps();
  arms.R.hand.add(props.racket, props.paddle, props.cup, props.plate);
  arms.L.hand.add(props.tablet);
  const dumbL = props.dumbbell.clone(); arms.L.hand.add(dumbL); dumbL.visible = false;
  arms.R.hand.add(props.dumbbell);
  props.dumbbellL = dumbL;
  // yardımcı: seçim halkası ve tıklama alanı
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.42, 32), new THREE.MeshBasicMaterial({ color: '#ffd166', transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
  ring.rotation.x = -PI / 2; ring.position.y = 0.02; ring.visible = false; root.add(ring);
  const hit = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 1.2, 8), new THREE.MeshBasicMaterial({ visible: false })); hit.position.y = 0.6; root.add(hit);
  const shadowBlob = new THREE.Mesh(new THREE.CircleGeometry(0.28, 20), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.18, depthWrite: false })); shadowBlob.rotation.x = -PI / 2; shadowBlob.position.y = 0.012; root.add(shadowBlob);
  // emoji
  const emoji = new THREE.Sprite(new THREE.SpriteMaterial({ map: emojiTexture('💬'), transparent: true, depthTest: false }));
  emoji.scale.set(0.001, 0.001, 1); emoji.position.set(0, 1.55, 0); emoji.renderOrder = 10; root.add(emoji);

  const state = {
    root, rig, headPivot, arms, legs, props, mats, tie, accessories, hair, ring, hit, face, faceMat, emoji, shadowBlob,
    def, t: Math.random() * 10, phase: 0, swingT: 9, swimPhase: 0, swimW: 0, baseY: 0, outfit: 'work', expr: 'open', exprTimer: 0, blink: 0, nextBlink: 2 + Math.random() * 3,
    pose: { hipY: 0, lean: 0, side: 0, thL: 0, thR: 0, knL: 0, knR: 0, arL: 0, arR: 0, azL: 0.1, azR: -0.1, headX: 0, headY: 0, headZ: 0, rigX: 0 },
    emoT: 0, emoDur: 0, lookYaw: 0, holdR: null, holdL: null,
  };
  root.userData.charState = state;
  return state;
}

// ---------- Kıyafet / eşya / ifade ----------
export function setOutfit(c, kind) {
  if (c.outfit === kind) return;
  c.outfit = kind;
  const { mats, def } = c;
  const skin = def.cilt || '#ffe0c8';
  if (kind === 'swim') { mats.top.color.set(skin); mats.bottom.color.set('#ff5d73'); mats.leg.color.set(skin); }
  else if (kind === 'sport') { mats.top.color.set('#ffffff'); mats.bottom.color.set('#2d3142'); mats.leg.color.set(skin); }
  else { mats.top.color.set(def.ust); mats.bottom.color.set(def.alt); mats.leg.color.set(def.alt); }
  const work = kind === 'work';
  if (c.tie) c.tie.visible = work;
  if (c.accessories.bere) c.accessories.bere.visible = work;
  if (c.accessories.kulaklik) c.accessories.kulaklik.visible = work;
  if (c.accessories.mic) c.accessories.mic.visible = work;
}
export function setHold(c, right, left) {
  const P = c.props;
  ['racket', 'paddle', 'cup', 'plate', 'dumbbell'].forEach((k) => { P[k].visible = right === k; });
  P.tablet.visible = left === 'tablet';
  P.dumbbellL.visible = left === 'dumbbell';
  c.holdR = right; c.holdL = left;
}
export function setExpression(c, name) {
  if (c.expr === name) return;
  c.expr = name;
  const brow = new THREE.Color(c.def.sac).multiplyScalar(0.55);
  c.faceMat.map = faceTexture(c.def.goz, '#' + brow.getHexString(), name);
  c.faceMat.needsUpdate = true;
}
export function showEmoji(c, ch, dur = 2.5) {
  c.emoji.material.map = emojiTexture(ch); c.emoji.material.needsUpdate = true;
  c.emoT = 0; c.emoDur = dur;
}
export function swing(c) { c.swingT = 0; }

// ---------- Animasyon ----------
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (x) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);

export function animateCharacter(c, dt, anim, speed) {
  c.t += dt;
  const t = c.t, P = c.pose;
  const T = {
    hipY: 0, lean: 0, side: 0, thL: 0, thR: 0, knL: 0, knR: 0, arL: 0.05, arR: 0.05, azL: 0.12, azR: -0.12,
    headX: 0, headY: 0, headZ: 0, rigX: 0,
  };
  let swimming = false;
  switch (anim) {
    case 'walk': case 'run': {
      const run = anim === 'run';
      c.phase += dt * (run ? 11 : Math.max(4, speed * 4.6));
      const p = c.phase;
      const A = run ? 1.0 : 0.72;
      T.thL = -Math.sin(p) * A; T.thR = Math.sin(p) * A;
      T.knL = Math.max(0, Math.sin(p + 1.3)) * (run ? 1.5 : 0.9); T.knR = Math.max(0, -Math.sin(p + 1.3)) * (run ? 1.5 : 0.9);
      T.arL = Math.sin(p) * (run ? 0.9 : 0.6); T.arR = -Math.sin(p) * (run ? 0.9 : 0.6);
      if (run) { T.arL -= 0.5; T.arR -= 0.5; }
      T.hipY = Math.abs(Math.sin(p)) * (run ? 0.045 : 0.022); T.lean = run ? 0.16 : 0.05;
      T.headX = -T.lean * 0.6;
      break;
    }
    case 'sit': case 'type': case 'drink': case 'think': case 'sleepy': case 'sitTalk': {
      T.thL = T.thR = -PI / 2 + 0.04; T.knL = T.knR = PI / 2 - 0.04; T.hipY = -0.055;
      T.arL = T.arR = -0.55; T.azL = 0.1; T.azR = -0.1;
      if (anim === 'type') {
        T.arL = -1.12 + Math.sin(t * 17) * 0.06; T.arR = -1.12 + Math.sin(t * 13 + 1) * 0.06; T.headX = 0.12 + Math.sin(t * 0.8) * 0.03; T.azL = 0.05; T.azR = -0.05;
      } else if (anim === 'drink') {
        const k = (Math.sin(t * 0.9) + 1) / 2; T.arR = -0.6 - k * 1.7; T.headX = -0.05 * k; T.arL = -0.6;
      } else if (anim === 'think') { T.arR = -2.0; T.azR = -0.4; T.headZ = 0.1; T.headX = 0.1; }
      else if (anim === 'sleepy') { T.headX = 0.5 + Math.sin(t * 0.7) * 0.05; T.arL = T.arR = -0.2; }
      else if (anim === 'sitTalk') { T.arR = -0.9 + Math.sin(t * 5) * 0.35; T.headX = Math.sin(t * 6) * 0.05; }
      else { T.headY = Math.sin(t * 0.6) * 0.12; }
      break;
    }
    case 'talk': {
      T.arR = -0.9 + Math.sin(t * 5.2) * 0.4; T.arL = -0.35 + Math.sin(t * 4.1 + 1) * 0.3; T.azL = 0.25; T.headX = Math.sin(t * 6.5) * 0.05; T.headZ = Math.sin(t * 2) * 0.05;
      break;
    }
    case 'listen': { T.headX = Math.max(0, Math.sin(t * 2.2)) * 0.12; T.arL = T.arR = 0.1; break; }
    case 'tablet': { T.arL = -1.05; T.arR = -0.45 + Math.sin(t * 2) * 0.06; T.azL = 0.0; T.headX = 0.2; break; }
    case 'call': { T.arR = -2.5; T.azR = -0.35; T.headZ = 0.12; T.arL = 0.1; break; }
    case 'cheer': {
      T.arL = T.arR = -2.8 + Math.sin(t * 9) * 0.3; T.azL = 0.45; T.azR = -0.45; T.hipY = Math.abs(Math.sin(t * 7)) * 0.1; T.headX = -0.15;
      T.thL = T.thR = -0.1; break;
    }
    case 'tennis': {
      const s = c.swingT < 0.4 ? ease(c.swingT / 0.4) : 1;
      T.thL = -0.4; T.thR = 0.15; T.knL = 0.7; T.knR = 0.6; T.lean = 0.22; T.hipY = -0.05 + Math.sin(t * 6) * 0.012; T.side = 0;
      T.arL = -0.6 + Math.sin(t * 3) * 0.1; T.azL = 0.75;
      T.arR = c.swingT < 0.4 ? lerp(-0.2, -1.95, s) : -0.55; T.azR = c.swingT < 0.4 ? lerp(-0.9, 0.1, s) : -0.35;
      T.headX = -0.15;
      break;
    }
    case 'pingpong': {
      const s = c.swingT < 0.3 ? ease(c.swingT / 0.3) : 1;
      T.thL = -0.3; T.thR = 0.1; T.knL = 0.5; T.knR = 0.45; T.lean = 0.2; T.hipY = -0.035;
      T.arL = -0.3; T.azL = 0.55;
      T.arR = c.swingT < 0.3 ? lerp(-0.7, -1.55, s) : -1.0; T.azR = -0.15;
      T.headX = -0.1;
      break;
    }
    case 'weights': {
      const k = (Math.sin(t * 3.4) + 1) / 2;
      T.thL = T.thR = -0.1; T.knL = T.knR = 0.3; T.hipY = -0.02;
      T.arL = -0.15 - k * 1.9; T.arR = -0.15 - (1 - k) * 1.9; T.azL = 0.15; T.azR = -0.15; T.headX = -0.05;
      break;
    }
    case 'stretch': {
      T.arL = T.arR = -2.9 + Math.sin(t * 1.2) * 0.25; T.azL = 0.35; T.azR = -0.35; T.side = Math.sin(t * 1.0) * 0.28; T.headZ = -T.side * 0.4;
      T.thL = T.thR = -0.05; break;
    }
    case 'lounge': {
      T.rigX = -1.38; T.arL = T.arR = -2.5; T.azL = 0.7; T.azR = -0.7; T.thL = T.thR = 0; T.hipY = 0; T.headX = 0.15;
      T.arL += Math.sin(t * 0.8) * 0.05;
      break;
    }
    case 'swim': {
      swimming = true;
      c.swimPhase += dt * 5.5;
      T.rigX = 1.18; T.thL = Math.sin(t * 11) * 0.45; T.thR = -Math.sin(t * 11) * 0.45; T.knL = 0.1; T.knR = 0.1; T.headX = -0.95; T.hipY = 0;
      break;
    }
    case 'float': {
      swimming = true;
      T.rigX = -1.2; T.arL = -2.2; T.arR = -2.2; T.azL = 0.9; T.azR = -0.9; T.thL = 0.1; T.thR = -0.1; T.headX = 0.1;
      break;
    }
    default: { // idle
      T.arL = 0.06 + Math.sin(t * 1.7) * 0.04; T.arR = 0.06 - Math.sin(t * 1.7) * 0.04;
      T.hipY = Math.sin(t * 2.0) * 0.006; T.headY = Math.sin(t * 0.5 + c.def.sac.length) * 0.14;
    }
  }
  T.headY += Math.max(-0.8, Math.min(0.8, c.lookYaw || 0));
  const k = Math.min(1, dt * 11);
  for (const key in T) P[key] += (T[key] - P[key]) * k;
  // yüzme kolu: doğrudan faz ile
  c.swimW += ((swimming && anim === 'swim' ? 1 : 0) - c.swimW) * Math.min(1, dt * 8);
  const sw = c.swimW;
  const swL = c.swimPhase, swR = c.swimPhase + PI;
  const { rig, headPivot, arms, legs } = c;
  rig.position.y = HIP + P.hipY;
  rig.rotation.x = P.rigX + P.lean;
  rig.rotation.z = P.side;
  headPivot.rotation.set(P.headX, P.headY, P.headZ);
  legs.L.hip.rotation.x = P.thL; legs.R.hip.rotation.x = P.thR;
  legs.L.knee.rotation.x = P.knL; legs.R.knee.rotation.x = P.knR;
  arms.L.piv.rotation.set(lerp(P.arL, -swL, sw), 0, lerp(P.azL, 0.15, sw));
  arms.R.piv.rotation.set(lerp(P.arR, -swR, sw), 0, lerp(P.azR, -0.15, sw));
  if (c.hair.tail) c.hair.tail.rotation.set(Math.sin(c.phase * 0.5 + t * 2) * 0.08 + P.lean * 0.8, 0, Math.sin(t * 1.3) * 0.06);
  c.shadowBlob.visible = !swimming && anim !== 'lounge';

  // göz kırpma
  c.nextBlink -= dt;
  if (c.nextBlink <= 0 && c.blink <= 0) { c.blink = 0.13; c.nextBlink = 2.5 + Math.random() * 3.5; }
  if (c.blink > 0) c.blink -= dt;
  c.swingT += dt;
  // emoji
  if (c.emoDur > 0) {
    c.emoT += dt;
    const e = c.emoT / c.emoDur;
    const sc = e < 0.12 ? ease(e / 0.12) * 0.55 : e > 0.85 ? Math.max(0.001, (1 - e) / 0.15) * 0.55 : 0.55 + Math.sin(t * 6) * 0.02;
    c.emoji.scale.set(sc, sc, 1);
    c.emoji.position.y = 1.5 + Math.sin(t * 3) * 0.03;
    if (c.emoT >= c.emoDur) { c.emoDur = 0; c.emoji.scale.set(0.001, 0.001, 1); }
  }
}

export function currentFaceTexture(c, baseExpr) {
  // göz kırpma sırasında geçici yüz
  const want = c.blink > 0 && (baseExpr === 'open' || baseExpr === 'talk' || baseExpr === 'bored') ? 'blink' : baseExpr;
  setExpression(c, want);
}
