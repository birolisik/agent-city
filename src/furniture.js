// Eşya modelleri (yerel koordinat: x=sağ, z=ileri; yer = y 0). Hepsi kodla üretilir.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { toon } from './character.js';

const PI = Math.PI;

export function RB(w, h, d, color, x = 0, y = 0, z = 0, r = 0.025, opts = {}) {
  const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1)), opts.mat || toon(color));
  m.position.set(x, y, z); m.castShadow = opts.cast !== false; m.receiveShadow = true;
  return m;
}
export function CYL(rt, rb, h, color, x = 0, y = 0, z = 0, seg = 16, opts = {}) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), opts.mat || toon(color));
  m.position.set(x, y, z); m.castShadow = opts.cast !== false; m.receiveShadow = true;
  return m;
}
export function SPH(r, color, x = 0, y = 0, z = 0, opts = {}) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, opts.seg || 14, opts.seg ? opts.seg - 4 : 10), opts.mat || toon(color));
  m.position.set(x, y, z); m.castShadow = opts.cast !== false; m.receiveShadow = true;
  if (opts.scale) m.scale.set(...opts.scale);
  return m;
}
export function glowMat(color, intensity = 2.2) {
  return new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: intensity, roughness: 0.6 });
}

export function canvasTexture(w, h, draw) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
export { roundRect };

const WOOD = '#d9a273', WOOD_D = '#a8714a', WHITE = '#f6f6fb', DARK = '#3a3550';

function monitor(g, x, y, z, w = 0.4, h = 0.26, reg) {
  const frame = RB(w, h, 0.03, '#2d3047', x, y + h / 2, z, 0.012); g.add(frame);
  const m = new THREE.MeshStandardMaterial({ color: '#7fd6ff', emissive: '#4cc9f0', emissiveIntensity: 1.1, roughness: 0.4 });
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.04, h - 0.04), m); scr.position.set(x, y + h / 2, z - 0.0165); scr.rotation.y = PI; g.add(scr);
  const stand = CYL(0.02, 0.03, 0.07, '#2d3047', x, y + 0.0, z + 0.0, 8); g.add(stand);
  if (reg) reg.push(m);
  return m;
}
function chair(g, x, z, color, scale = 1) {
  const c = new THREE.Group(); c.position.set(x, 0, z); c.scale.setScalar(scale);
  c.add(CYL(0.22, 0.22, 0.05, color, 0, 0.245, 0, 18));
  c.add(RB(0.4, 0.36, 0.05, color, 0, 0.45, -0.22, 0.02));
  c.add(CYL(0.025, 0.025, 0.18, '#444', 0, 0.13, 0, 6));
  c.add(CYL(0.18, 0.18, 0.025, '#444', 0, 0.012, 0, 10));
  g.add(c); return c;
}

export const BUILDERS = {
  desk(item, ctx) {
    const g = new THREE.Group(); const accent = ctx.accent(item) || '#6ab0ff';
    g.add(RB(1.05, 0.06, 0.66, WOOD, 0, 0.4, 1.0, 0.02));
    for (const s of [-1, 1]) g.add(RB(0.05, 0.38, 0.6, WOOD_D, s * 0.47, 0.19, 1.0, 0.015));
    g.add(RB(0.95, 0.2, 0.03, WOOD_D, 0, 0.3, 1.28, 0.01));
    monitor(g, 0, 0.43, 1.12, 0.44, 0.28, ctx.screens[item.id] = ctx.screens[item.id] || []);
    g.add(RB(0.3, 0.015, 0.1, '#e8e8f0', 0, 0.435, 0.8, 0.005));
    g.add(CYL(0.035, 0.03, 0.06, '#ff8fb1', 0.38, 0.46, 0.85, 10));
    g.add(RB(0.1, 0.02, 0.13, '#ffe08a', -0.38, 0.44, 0.88, 0.005));
    chair(g, 0, -0.04, accent);
    return g;
  },
  asstDesk(item, ctx) {
    const g = BUILDERS.desk(item, ctx);
    g.add(RB(0.2, 0.05, 0.03, '#ffd166', 0.3, 0.46, 0.7, 0.01));
    g.add(RB(0.22, 0.13, 0.015, '#fff', -0.32, 0.5, 0.9, 0.005));
    return g;
  },
  ceoDesk(item, ctx) {
    const g = new THREE.Group();
    g.add(RB(2.8, 0.08, 0.95, '#6b4a3a', 0, 0.45, 1.0, 0.03));
    for (const s of [-1, 1]) g.add(RB(0.08, 0.43, 0.85, '#523729', s * 1.3, 0.215, 1.0, 0.02));
    g.add(RB(2.5, 0.28, 0.04, '#523729', 0, 0.3, 1.42, 0.015));
    const reg = ctx.screens['ceo-masa'] = ctx.screens['ceo-masa'] || [];
    monitor(g, -0.5, 0.49, 1.15, 0.5, 0.3, reg); monitor(g, 0.5, 0.49, 1.15, 0.5, 0.3, reg);
    g.add(RB(0.4, 0.02, 0.13, '#e8e8f0', 0, 0.495, 0.8, 0.006));
    g.add(RB(0.34, 0.05, 0.08, '#f2c14e', 1.05, 0.515, 0.8, 0.01));
    g.add(CYL(0.05, 0.05, 0.1, '#444', -1.05, 0.54, 1.1, 10));
    g.add(SPH(0.09, '#4cc9f0', 1.1, 0.59, 1.2));
    const ch = chair(g, 0, -0.1, '#3a2f48', 1.25); ch.children[1].scale.set(1, 1.3, 1);
    return g;
  },
  sofa(item) {
    const g = new THREE.Group(); const c = item.renk || '#cf5d72';
    g.add(RB(3.0, 0.26, 0.95, c, 0, 0.14, 0.0, 0.05));
    for (const i of [-1, 0, 1]) g.add(RB(0.92, 0.12, 0.8, shade(c, 0.07), i, 0.3, 0.05, 0.05));
    g.add(RB(3.0, 0.5, 0.22, shade(c, -0.05), 0, 0.4, -0.36, 0.06));
    for (const s of [-1, 1]) g.add(RB(0.14, 0.38, 0.92, shade(c, -0.05), s * 1.5, 0.28, 0.0, 0.05));
    for (const s of [-1, 1]) g.add(RB(0.3, 0.3, 0.1, '#ffd166', s * 1.0, 0.44, -0.2, 0.05));
    return g;
  },
  bookshelf() {
    const g = new THREE.Group();
    g.add(RB(2.0, 1.15, 0.36, '#8a5a3c', 0.5, 0.575, -0.3, 0.02));
    const cols = ['#e63946', '#f4a261', '#2a9d8f', '#457b9d', '#e9c46a', '#9b5de5', '#06d6a0'];
    for (let r = 0; r < 4; r++) for (let k = 0; k < 11; k++) {
      const h = 0.18 + ((k * 7 + r * 3) % 5) * 0.015;
      g.add(RB(0.1, h, 0.22, cols[(k + r * 2) % cols.length], -0.4 + k * 0.18, 0.15 + r * 0.27 + h / 2 - 0.05, -0.2, 0.005, { cast: false }));
    }
    return g;
  },
  wb2() {
    const g = new THREE.Group();
    const tex = canvasTexture(256, 128, (ctx, w, h) => {
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#4361ee'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(14, 100); ctx.lineTo(60, 70); ctx.lineTo(100, 84); ctx.lineTo(150, 40); ctx.lineTo(210, 28); ctx.stroke();
      ctx.fillStyle = '#ffd166'; ctx.fillRect(160, 70, 34, 30); ctx.fillStyle = '#ff8fb1'; ctx.fillRect(200, 76, 34, 30); ctx.fillStyle = '#9bf6ff'; ctx.fillRect(14, 14, 40, 26);
      ctx.fillStyle = '#555'; for (let i = 0; i < 4; i++) ctx.fillRect(70, 18 + i * 9, 60 - i * 7, 3);
    });
    const board = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.72), new THREE.MeshBasicMaterial({ map: tex })); board.position.set(0.5, 0.85, -0.2); g.add(board);
    g.add(RB(1.9, 0.82, 0.05, '#cfd3dc', 0.5, 0.85, -0.23, 0.02));
    for (const s of [0, 1]) g.add(RB(0.05, 0.5, 0.05, '#aab', 0.5 + (s ? 0.8 : -0.8), 0.25, -0.22, 0.01));
    return g;
  },
  plant(item) {
    const g = new THREE.Group();
    g.add(CYL(0.16, 0.12, 0.26, '#d9825b', 0, 0.13, 0, 12));
    const cols = ['#5cb85c', '#6fcf7f', '#48a868'];
    [[0, 0.5, 0, 0.2], [0.12, 0.4, 0.06, 0.14], [-0.1, 0.42, -0.05, 0.15], [0.02, 0.62, 0.02, 0.12]].forEach(([x, y, z, r], k) => g.add(SPH(r, cols[k % 3], x, y, z, { seg: 12 })));
    g.userData.sway = 1;
    return g;
  },
  lampMasa() {
    const g = new THREE.Group();
    g.add(CYL(0.012, 0.012, 0.9, '#555', 0, 0.45, 0, 6)); g.add(CYL(0.12, 0.12, 0.02, '#555', 0, 0.01, 0, 10));
    const sh = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.18, 12, 1, true), glowMat('#ffe8a3', 1.6)); sh.position.y = 0.95; sh.material.side = THREE.DoubleSide; g.add(sh);
    return g;
  },
  lamp(item, ctx) {
    const g = new THREE.Group();
    g.add(CYL(0.025, 0.04, 1.15, '#3a3550', 0, 0.575, 0, 8)); g.add(CYL(0.09, 0.09, 0.05, '#3a3550', 0, 0.025, 0, 10));
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 10), glowMat('#ffe9a8', 0.4)); bulb.position.y = 1.2; g.add(bulb);
    g.add(CYL(0.0, 0.14, 0.09, '#3a3550', 0, 1.31, 0, 10));
    ctx.lampBulbs.push(bulb);
    const glow = new THREE.Mesh(new THREE.CircleGeometry(1.7, 24), new THREE.MeshBasicMaterial({ color: '#ffd98a', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.rotation.x = -PI / 2; glow.position.y = 0.03; g.add(glow); ctx.lampGlows.push(glow);
    return g;
  },
  tree(item, ctx) {
    const g = new THREE.Group();
    const k = (item.x * 7 + item.z * 13) % 3;
    g.add(CYL(0.07, 0.1, 0.5, '#8a5a3c', 0, 0.25, 0, 8));
    const cols = ['#79d08b', '#6bc17f', '#8fdc8a'];
    const s = 0.85 + ((item.x * 3 + item.z) % 5) * 0.07;
    g.add(SPH(0.4 * s, cols[k], 0, 0.85 * s, 0, { seg: 14 }));
    g.add(SPH(0.3 * s, cols[(k + 1) % 3], 0.18 * s, 1.18 * s, 0.05, { seg: 12 }));
    g.add(SPH(0.28 * s, cols[(k + 2) % 3], -0.16 * s, 1.1 * s, -0.08, { seg: 12 }));
    g.userData.sway = 0.6 + (k * 0.15);
    return g;
  },
  parasol(item) {
    const g = new THREE.Group();
    g.add(CYL(0.02, 0.02, 1.0, '#fff', 0, 0.5, 0, 6));
    const top = new THREE.Mesh(new THREE.ConeGeometry(0.75, 0.28, 14), toon(item.renk || '#ff7a90')); top.position.y = 1.08; top.castShadow = true; g.add(top);
    return g;
  },
  flowerbed(item) {
    const g = new THREE.Group();
    g.add(RB(0.92, 0.14, 0.92, '#8a5a3c', 0, 0.07, 0, 0.04));
    g.add(RB(0.84, 0.05, 0.84, '#5b3a29', 0, 0.15, 0, 0.02));
    const cols = ['#ff6b9d', '#ffd166', '#c77dff', '#ff9f43', '#f8f9fa'];
    for (let i = 0; i < 9; i++) { const a = (i * 2.4) % 3, b = (i * 1.7) % 3; g.add(SPH(0.07, cols[i % 5], -0.3 + a * 0.3, 0.26, -0.3 + b * 0.3, { seg: 8 })); g.add(CYL(0.01, 0.01, 0.1, '#3a9d5d', -0.3 + a * 0.3, 0.2, -0.3 + b * 0.3, 4)); }
    return g;
  },
  fountain(item, ctx) {
    const g = new THREE.Group(); g.position.add(new THREE.Vector3(0.5, 0, 0.5));
    g.add(CYL(0.98, 1.02, 0.28, '#e8e2d6', 0, 0.14, 0, 28));
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.88, 0.02, 28), new THREE.MeshToonMaterial({ color: '#5fd1f0', gradientMap: null, transparent: true, opacity: 0.85 })); w.position.y = 0.26; g.add(w);
    g.add(CYL(0.12, 0.16, 0.6, '#e8e2d6', 0, 0.5, 0, 12)); g.add(CYL(0.4, 0.2, 0.12, '#e8e2d6', 0, 0.82, 0, 18));
    ctx.fountains.push(new THREE.Vector3(item.x + 1.0, 0.9, item.z + 1.0));
    return g;
  },
  rack() {
    const g = new THREE.Group();
    g.add(RB(1.9, 0.5, 0.35, '#3a3550', 0.5, 0.25, -0.1, 0.02));
    for (let k = 0; k < 6; k++) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.06 + (k % 3) * 0.015, 0.06 + (k % 3) * 0.015, 0.22, 10), toon(['#e63946', '#4361ee', '#06d6a0'][k % 3])); m.rotation.z = PI / 2; m.position.set(-0.3 + k * 0.25, 0.55, -0.1); m.castShadow = true; g.add(m); }
    return g;
  },
  meetingTable() {
    const g = new THREE.Group();
    g.add(RB(4.7, 0.09, 1.55, '#e8d5b7', 0, 0.42, 0.5, 0.04));
    for (const s of [-1, 1]) g.add(RB(0.1, 0.38, 1.1, '#9c7a54', s * 2.0, 0.19, 0.5, 0.02));
    for (let i = -2; i <= 2; i++) { chair(g, i, -1.0 + 0.05, '#4f8fd6'); const c2 = chair(g, i, 2.0 - 0.05, '#4f8fd6'); c2.rotation.y = PI; }
    for (let i = -2; i <= 2; i += 2) { g.add(RB(0.3, 0.012, 0.22, '#fff', i * 0.85, 0.475, 0.2, 0.004)); g.add(RB(0.3, 0.012, 0.22, '#fff', i * 0.85 + 0.2, 0.475, 0.85, 0.004)); }
    g.add(CYL(0.1, 0.1, 0.16, '#4cc9f0', 0, 0.54, 0.5, 12));
    return g;
  },
  cafeTable(item) {
    const g = new THREE.Group();
    g.add(CYL(0.4, 0.4, 0.05, '#fff1d6', 0, 0.4, 0, 20)); g.add(CYL(0.04, 0.06, 0.38, '#7a5a3a', 0, 0.2, 0, 8)); g.add(CYL(0.2, 0.2, 0.025, '#7a5a3a', 0, 0.012, 0, 12));
    g.add(CYL(0.05, 0.04, 0.07, '#ffffff', 0.12, 0.465, 0.08, 10)); g.add(SPH(0.03, '#ff6b9d', -0.12, 0.45, -0.05));
    for (const s of [-1, 1]) { g.add(CYL(0.17, 0.17, 0.05, '#e76f51', s * 1.0, 0.255, 0, 14)); g.add(CYL(0.025, 0.025, 0.22, '#555', s * 1.0, 0.12, 0, 6)); }
    return g;
  },
  cafeCounter() {
    const g = new THREE.Group();
    g.add(RB(5.0, 0.62, 0.7, '#c9824b', 0, 0.31, 0.15, 0.04)); g.add(RB(5.1, 0.07, 0.8, '#fff3da', 0, 0.65, 0.15, 0.03));
    g.add(RB(0.5, 0.36, 0.4, '#d0d4de', -1.0, 0.87, 0.2, 0.04)); g.add(CYL(0.04, 0.04, 0.1, '#333', -1.0, 1.1, 0.2, 8));
    const m = new THREE.MeshStandardMaterial({ color: '#ff7a90', emissive: '#ff7a90', emissiveIntensity: 0.5 }); g.add(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.12, 0.02), m)).position.set(-1.0, 0.92, -0.01);
    for (let k = 0; k < 4; k++) { g.add(CYL(0.12, 0.12, 0.04, '#fff', 0.3 + k * 0.45, 0.7, 0.05, 12)); g.add(SPH(0.07, ['#ffb86b', '#ff7a90', '#c77dff', '#f9e04b'][k], 0.3 + k * 0.45, 0.77, 0.05, { seg: 8 })); }
    g.add(RB(1.6, 0.8, 0.06, '#2d3047', 1.2, 1.3, 0.55, 0.02));
    return g;
  },
  treadmill(item, ctx) {
    const g = new THREE.Group();
    g.add(RB(0.62, 0.1, 1.3, '#2d3047', 0, 0.07, 0.05, 0.03));
    const belt = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 1.1), new THREE.MeshToonMaterial({ color: '#555b6e' })); belt.rotation.x = -PI / 2; belt.position.set(0, 0.125, 0.05); g.add(belt);
    for (const s of [-1, 1]) g.add(RB(0.06, 0.1, 1.3, '#9aa3b2', s * 0.31, 0.13, 0.05, 0.02));
    g.add(RB(0.05, 0.85, 0.05, '#9aa3b2', 0, 0.5, 0.62, 0.015)); g.add(RB(0.4, 0.2, 0.06, '#3a3550', 0, 0.95, 0.62, 0.02));
    const m = new THREE.MeshStandardMaterial({ color: '#8affc1', emissive: '#3ddc97', emissiveIntensity: 1 }); const s = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.12), m); s.position.set(0, 0.95, 0.585); s.rotation.y = PI; g.add(s);
    return g;
  },
  weightStation() {
    const g = new THREE.Group();
    g.add(RB(1.0, 0.03, 1.0, '#454b5e', 0, 0.015, 0.0, 0.01));
    for (const s of [-1, 1]) { const d = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.12, 8), toon('#e63946')); d.rotation.z = PI / 2; d.position.set(s * 0.32, 0.07, 0.38); g.add(d); }
    return g;
  },
  mat(item) {
    const g = new THREE.Group();
    g.add(RB(0.7, 0.025, 1.45, ['#ff8fb1', '#7ad7f0'][(item.z) % 2], 0, 0.013, 0.0, 0.01));
    return g;
  },
  ppTable() {
    const g = new THREE.Group(); g.position.add(new THREE.Vector3(0.5, 0, 1.0));
    g.add(RB(1.42, 0.06, 2.6, '#2a9d6a', 0, 0.4, 0, 0.02));
    g.add(RB(0.03, 0.005, 2.55, '#fff', 0, 0.436, 0, 0.002, { cast: false })); g.add(RB(1.38, 0.005, 0.03, '#fff', 0, 0.436, 1.27, 0.002, { cast: false })); g.add(RB(1.38, 0.005, 0.03, '#fff', 0, 0.436, -1.27, 0.002, { cast: false }));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(RB(0.07, 0.38, 0.07, '#2d3047', sx * 0.6, 0.19, sz * 1.1, 0.015));
    const net = new THREE.Mesh(new THREE.PlaneGeometry(1.62, 0.17), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.6, side: THREE.DoubleSide })); net.position.set(0, 0.53, 0); g.add(net);
    g.add(RB(1.66, 0.025, 0.025, '#ffffff', 0, 0.62, 0, 0.005));
    for (const sx of [-1, 1]) g.add(RB(0.03, 0.2, 0.03, '#e8e8f0', sx * 0.82, 0.52, 0, 0.005));
    return g;
  },
  bleacher(item) {
    const g = new THREE.Group(); const c = item.renk || '#ff7a45';
    // arka sıra (yüksek) ve ön sıra (alçak) oturaklar
    g.add(RB(7.3, 0.07, 1.0, '#9aa5c4', 0, 0.40, 0.0, 0.02)); g.add(RB(7.3, 0.08, 0.34, c, 0, 0.78, -0.18, 0.025));
    g.add(RB(7.3, 0.08, 0.34, c, 0, 0.38, 1.0, 0.025));
    for (let i = -3; i <= 3; i += 1.5) { g.add(RB(0.07, 0.4, 0.07, '#5b6485', i, 0.2, 0.55, 0.01)); g.add(RB(0.07, 0.8, 0.07, '#5b6485', i, 0.4, -0.3, 0.01)); }
    for (const sx of [-1, 1]) { g.add(RB(0.08, 0.95, 1.9, '#5b6485', sx * 3.65, 0.47, 0.5, 0.02)); }
    g.add(RB(7.3, 0.6, 0.06, '#ffffff', 0, 1.2, -0.5, 0.02, { mat: new THREE.MeshToonMaterial({ color: c }) }));
    for (let i = -3; i <= 3; i += 1) g.add(SPH(0.07, i % 2 ? '#ffd166' : '#ffffff', i, 1.2, -0.46, { seg: 8 }));
    return g;
  },
  scoreboard(item, ctx) {
    const g = new THREE.Group();
    for (const sx of [-1, 1]) g.add(RB(0.18, 2.5, 0.18, '#3a3f5c', sx * 3.4, 1.25, 0, 0.03));
    g.add(RB(7.2, 2.3, 0.22, '#232842', 0, 2.4, 0, 0.08));
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 330; const c2 = cv.getContext('2d');
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(6.9, 2.22), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })); face.position.set(0, 2.4, 0.12); g.add(face);
    ctx.scoreboard = { cv, c2, tex };
    return g;
  },
  podium(item) {
    const g = new THREE.Group();
    g.add(RB(1.0, 0.62, 0.9, '#ffd166', 0, 0.31, 0, 0.04)); g.add(RB(0.95, 0.4, 0.9, '#d9dce6', -1.0, 0.2, 0, 0.04)); g.add(RB(0.95, 0.28, 0.9, '#d9a066', 1.0, 0.14, 0, 0.04));
    return g;
  },
  trophy(item) {
    const g = new THREE.Group(); const gold = new THREE.MeshStandardMaterial({ color: '#ffcf3a', metalness: 0.7, roughness: 0.25, emissive: '#7a5a00', emissiveIntensity: 0.4 });
    g.add(RB(0.8, 0.5, 0.8, '#3b3258', 0, 0.25, 0, 0.04));
    const cup = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.2, 0.04], [0.3, 0.35], [0.28, 0.42], [0.22, 0.42]].map(([r, y]) => new THREE.Vector2(r, y)), 16), gold); cup.position.y = 0.62; cup.castShadow = true; g.add(cup);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.1, 0.12, 10), gold); stem.position.y = 0.55; g.add(stem);
    for (const sx of [-1, 1]) { const h = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.025, 8, 14), gold); h.position.set(sx * 0.33, 0.85, 0); g.add(h); }
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.12), gold); star.position.y = 1.2; star.userData.spin = true; g.add(star);
    return g;
  },
  bench(item) {
    const g = new THREE.Group();
    g.add(RB(0.95, 0.06, 0.42, '#c68b59', 0, 0.23, 0.0, 0.02)); g.add(RB(0.95, 0.3, 0.05, '#b57a4a', 0, 0.42, -0.2, 0.02));
    for (const s of [-1, 1]) g.add(RB(0.06, 0.22, 0.38, '#3a3550', s * 0.4, 0.11, 0, 0.01));
    return g;
  },
  lounger(item) {
    const g = new THREE.Group();
    g.add(RB(0.6, 0.1, 1.45, '#fefefe', 0, 0.15, -0.1, 0.04)); g.add(RB(0.6, 0.06, 1.4, item.renk || '#4cc9f0', 0, 0.2, -0.1, 0.03));
    g.add(RB(0.4, 0.07, 0.22, '#fff', 0, 0.25, -0.7, 0.03));
    for (const sx of [-1, 1]) for (const sz of [-0.7, 0.5]) g.add(RB(0.05, 0.12, 0.05, '#8892a6', sx * 0.25, 0.06, sz, 0.01));
    return g;
  },
  arch(item) {
    const g = new THREE.Group(); g.position.set(0, 0, 0.5);
    for (const z of [-1.0, 1.0]) g.add(RB(0.32, 1.5, 0.3, '#f6c84c', 0, 0.75, z, 0.05));
    g.add(RB(0.42, 0.3, 2.5, '#ff7a90', 0, 1.55, 0, 0.06));
    const tex = canvasTexture(256, 64, (ctx, w, h) => { ctx.fillStyle = '#fff'; ctx.font = 'bold 44px "Segoe UI",sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('GİRİŞ  ➜', w / 2, h / 2 + 3); });
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.26), new THREE.MeshBasicMaterial({ map: tex, transparent: true })); pl.position.set(0.22, 1.55, 0); pl.rotation.y = PI / 2; g.add(pl);
    return g;
  },
};

function shade(hex, amt) { const c = new THREE.Color(hex); const o = {}; c.getHSL(o); c.setHSL(o.h, o.s, Math.min(1, Math.max(0, o.l + amt))); return '#' + c.getHexString(); }
