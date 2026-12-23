// 3D sahne: zemin, duvarlar, kapılar, eşyalar, ışık/gökyüzü, su, efektler, kamera.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { TILE } from './worldmodel.js';
import { BUILDERS, RB, CYL, SPH, canvasTexture, roundRect, glowMat } from './furniture.js';
import { toon, toonGradient, createCharacter, animateCharacter, setOutlineEnabled } from './character.js';
import { RNG } from './rng.js';

const PI = Math.PI;
const WALL_H = 0.72;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

function lighten(hex, amt) { const c = new THREE.Color(hex); const o = {}; c.getHSL(o); c.setHSL(o.h, o.s, clamp(o.l + amt, 0, 1)); return '#' + c.getHexString(); }

// ---------- Zemin dokusu ----------
function drawGround(model, PX = 40) {
  const { W, H, tiles, tileRoom, rooms } = model;
  const rng = new RNG(7);
  return canvasTexture(W * PX, H * PX, (ctx) => {
    for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
      const t = tiles[z * W + x]; const px = x * PX, pz = z * PX;
      if (t === TILE.GRASS) {
        ctx.fillStyle = (x + z) % 2 ? '#9cdc90' : '#a5e298'; ctx.fillRect(px, pz, PX, PX);
      } else if (t === TILE.PAVE || t === TILE.DOOR) {
        ctx.fillStyle = (x + z) % 2 ? '#ece6db' : '#e6dfd2'; ctx.fillRect(px, pz, PX, PX);
        ctx.strokeStyle = 'rgba(160,150,130,0.35)'; ctx.lineWidth = 1.5; ctx.strokeRect(px + 0.75, pz + 0.75, PX - 1.5, PX - 1.5);
      } else if (t === TILE.FLOOR) {
        const room = rooms[tileRoom[z * W + x]]; const base = room.zemin;
        ctx.fillStyle = base; ctx.fillRect(px, pz, PX, PX);
        if (room.desen === 'tahta') {
          ctx.strokeStyle = 'rgba(90,50,20,0.25)'; ctx.lineWidth = 1.5;
          for (let k = 1; k < 4; k++) { ctx.beginPath(); ctx.moveTo(px, pz + (k * PX) / 4); ctx.lineTo(px + PX, pz + (k * PX) / 4); ctx.stroke(); }
          for (let k = 0; k < 4; k++) { const off = ((x * 3 + z * 5 + k * 7) % 4) * (PX / 4); ctx.beginPath(); ctx.moveTo(px + off, pz + (k * PX) / 4); ctx.lineTo(px + off, pz + ((k + 1) * PX) / 4); ctx.stroke(); }
        } else if (room.desen === 'hali') {
          ctx.fillStyle = (x + z) % 2 ? 'rgba(255,255,255,0.22)' : 'rgba(0,0,0,0.04)'; ctx.fillRect(px, pz, PX, PX);
        } else if (room.desen === 'fayans') {
          ctx.fillStyle = (x + z) % 2 ? 'rgba(255,255,255,0.4)' : 'rgba(0,0,0,0.05)'; ctx.fillRect(px, pz, PX, PX);
          ctx.strokeStyle = 'rgba(0,0,0,0.08)'; ctx.strokeRect(px + 0.5, pz + 0.5, PX - 1, PX - 1);
        } else if (room.desen === 'kauçuk') {
          ctx.fillStyle = 'rgba(0,0,0,0.07)'; for (let k = 0; k < 14; k++) { ctx.beginPath(); ctx.arc(px + rng.range(3, PX - 3), pz + rng.range(3, PX - 3), 1.6, 0, PI * 2); ctx.fill(); }
        } else if (room.desen === 'tas') {
          ctx.fillStyle = (x + z) % 2 ? 'rgba(255,255,255,0.5)' : 'rgba(180,200,210,0.15)'; ctx.fillRect(px, pz, PX, PX);
          ctx.strokeStyle = 'rgba(120,150,160,0.25)'; ctx.strokeRect(px + 0.5, pz + 0.5, PX - 1, PX - 1);
        } else if (room.desen === 'kort') {
          ctx.fillStyle = '#6fb773'; ctx.fillRect(px, pz, PX, PX);
        } else if (room.desen === 'arena') {
          ctx.fillStyle = (x + z) % 2 ? 'rgba(255,255,255,0.18)' : 'rgba(120,80,30,0.06)'; ctx.fillRect(px, pz, PX, PX);
        }
      } else { ctx.fillStyle = '#d8d0c2'; ctx.fillRect(px, pz, PX, PX); }
    }
    // havuz tabanı, kort çizgileri
    for (const it of model.items) {
      if (it.t === 'pool' || it.t === 'pond') {
        const [rx, rz, rw, rd] = it.rect;
        ctx.fillStyle = it.t === 'pool' ? '#9fe0f2' : '#7bc7b8'; ctx.fillRect(rx * PX, rz * PX, rw * PX, rd * PX);
        if (it.t === 'pool') { ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 3; for (let k = 1; k < 5; k++) { const zz = (rz + (k * rd) / 5) * PX; ctx.setLineDash([14, 10]); ctx.beginPath(); ctx.moveTo((rx + 0.7) * PX, zz); ctx.lineTo((rx + rw - 0.7) * PX, zz); ctx.stroke(); } ctx.setLineDash([]); }
      }
      if (it.t === 'arenaField') {
        const [rx, rz, rw, rd] = it.rect; const P = PX; const cx = (rx + rw / 2) * P, cz = (rz + rd / 2) * P;
        ctx.fillStyle = '#b98a4e'; ctx.beginPath(); ctx.ellipse(cx, cz, (rw / 2) * P, (rd / 2) * P, 0, 0, PI * 2); ctx.fill();
        ctx.fillStyle = '#c9985a'; ctx.beginPath(); ctx.ellipse(cx, cz, (rw / 2 - 0.5) * P, (rd / 2 - 0.4) * P, 0, 0, PI * 2); ctx.fill();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 5; ctx.beginPath(); ctx.ellipse(cx, cz, (rw / 2 - 0.5) * P, (rd / 2 - 0.4) * P, 0, 0, PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(cx, cz - (rd / 2 - 0.4) * P); ctx.lineTo(cx, cz + (rd / 2 - 0.4) * P); ctx.stroke();
        ctx.beginPath(); ctx.arc(cx, cz, 0.9 * P, 0, PI * 2); ctx.stroke();
        for (const sx of [-1.5, 1.5]) { ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.arc(cx + sx * P, cz, 0.75 * P, 0, PI * 2); ctx.fill(); }
      }
      if (it.t === 'tennisCourt') {
        const [rx, rz, rw, rd] = it.rect; const P = PX;
        ctx.fillStyle = '#4a90d9'; ctx.fillRect((rx + 0.4) * P, (rz + 0.7) * P, (rw - 0.8) * P, (rd - 1.4) * P);
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 3;
        const x0 = (rx + 0.5) * P, x1 = (rx + rw - 0.5) * P, z0 = (rz + 1) * P, z1 = (rz + rd - 1) * P, cx = (rx + rw / 2) * P, cz = (rz + rd / 2) * P;
        ctx.strokeRect(x0, z0, x1 - x0, z1 - z0);
        const sx0 = (rx + 1.1) * P, sx1 = (rx + rw - 1.1) * P;
        ctx.beginPath(); ctx.moveTo(sx0, z0); ctx.lineTo(sx0, z1); ctx.moveTo(sx1, z0); ctx.lineTo(sx1, z1); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(sx0, cz - 3.0 * P); ctx.lineTo(sx1, cz - 3.0 * P); ctx.moveTo(sx0, cz + 3.0 * P); ctx.lineTo(sx1, cz + 3.0 * P); ctx.moveTo(cx, cz - 3.0 * P); ctx.lineTo(cx, cz + 3.0 * P); ctx.stroke();
      }
    }
  });
}

// ---------- Ana sahne ----------
export function createWorldScene(host, model, settings = {}) {
  const W = model.W, H = model.H;
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: !!settings.kayit });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, settings.pixelRatio || 1.75));
  renderer.setSize(host.clientWidth, host.clientHeight);
  renderer.shadowMap.enabled = settings.golge !== false;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.0;
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#a8dcff');
  const camera = new THREE.PerspectiveCamera(32, host.clientWidth / host.clientHeight, 0.5, 400);
  const CENTER = new THREE.Vector3(W / 2, 0, H / 2 - 1);
  camera.position.set(W / 2, 46, H / 2 + 52);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(CENTER); controls.enableDamping = true; controls.dampingFactor = 0.09;
  controls.minDistance = 6; controls.maxDistance = 120; controls.maxPolarAngle = PI * 0.47; controls.minPolarAngle = 0.15;
  controls.screenSpacePanning = false; controls.panSpeed = 1.1; controls.zoomSpeed = 1.1;
  controls.update();

  // ışıklar
  const hemi = new THREE.HemisphereLight('#dff3ff', '#b8e0a0', 0.9); scene.add(hemi);
  const sun = new THREE.DirectionalLight('#fff4e0', 1.5); sun.castShadow = settings.golge !== false;
  sun.shadow.mapSize.set(3072, 3072);
  const sc = sun.shadow.camera; sc.left = -42; sc.right = 42; sc.top = 34; sc.bottom = -34; sc.near = 10; sc.far = 190;
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.04; sun.shadow.radius = 3;
  scene.add(sun); scene.add(sun.target); sun.target.position.copy(CENTER);
  const moon = new THREE.DirectionalLight('#8fa8ff', 0.0); scene.add(moon); moon.target.position.copy(CENTER); scene.add(moon.target);

  // son işlem
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(host.clientWidth, host.clientHeight, { type: THREE.HalfFloatType, samples: 4 }));
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(host.clientWidth, host.clientHeight), 0.28, 0.55, 1.12);
  bloom.enabled = settings.bloom !== false;
  composer.addPass(bloom); composer.addPass(new OutputPass());

  // diorama tabanı
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshLambertMaterial({ map: drawGround(model) }));
  ground.material.map.anisotropy = renderer.capabilities.getMaxAnisotropy();
  ground.rotation.x = -PI / 2; ground.position.set(W / 2, 0, H / 2); ground.receiveShadow = true; scene.add(ground);
  const base = RB(W + 0.8, 1.6, H + 0.8, '#9b7b5f', W / 2, -0.82, H / 2, 0.15); scene.add(base);
  const grassEdge = RB(W + 0.9, 0.12, H + 0.9, '#7fcf86', W / 2, -0.09, H / 2, 0.06); scene.add(grassEdge);
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), new THREE.MeshBasicMaterial({ color: '#7ac7f5' })); sea.rotation.x = -PI / 2; sea.position.set(W / 2, -1.7, H / 2); scene.add(sea);

  const ctx = { screens: {}, lampBulbs: [], lampGlows: [], fountains: [], accent: (item) => { const r = model.rooms[model.roomOf(item.x + 0.5, item.z + 0.5)]; return r ? r.seri : null; } };

  // ---------- Duvarlar ----------
  const isWall = (x, z) => x >= 0 && z >= 0 && x < W && z < H && tiles(x, z) === TILE.WALL;
  const isFence = (x, z) => x >= 0 && z >= 0 && x < W && z < H && tiles(x, z) === TILE.FENCE;
  function tiles(x, z) { return model.tiles[z * W + x]; }
  const wallSegs = [], capSegs = [], fenceSegs = [];
  const roomColorAt = (x, z) => {
    for (const r of model.rooms) { const [rx, rz, rw, rd] = r.rect; if (x >= rx && x < rx + rw && z >= rz && z < rz + rd) return r; }
    return model.rooms[0];
  };
  for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
    const t = tiles(x, z);
    if (t !== TILE.WALL && t !== TILE.FENCE) continue;
    const wallLike = t === TILE.WALL ? isWall : isFence;
    const hasW = wallLike(x - 1, z), hasE = wallLike(x + 1, z), hasN = wallLike(x, z - 1), hasS = wallLike(x, z + 1);
    const room = roomColorAt(x, z);
    const col = room.duvar;
    const doorNear = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => x + dx >= 0 && z + dz >= 0 && x + dx < W && z + dz < H && tiles(x + dx, z + dz) === TILE.DOOR);
    const cx = x + 0.5, cz = z + 0.5;
    const list = t === TILE.WALL ? wallSegs : fenceSegs;
    const th = t === TILE.WALL ? 0.22 : 0.09, h = t === TILE.WALL ? WALL_H : 0.46;
    if (hasW || hasE) list.push({ x: cx, z: cz, sx: 1.0 + (hasW && hasE ? 0.001 : 0), sz: th, h, col });
    if (hasN || hasS) list.push({ x: cx, z: cz, sx: th, sz: 1.0, h, col });
    const nb = (hasW ? 1 : 0) + (hasE ? 1 : 0) + (hasN ? 1 : 0) + (hasS ? 1 : 0);
    if (t === TILE.WALL && ((hasW || hasE) && (hasN || hasS) || nb <= 1 || doorNear)) list.push({ x: cx, z: cz, sx: 0.34, sz: 0.34, h: h + (doorNear ? 0.06 : 0.02), col: lighten(col, -0.06), pillar: true });
    if (t === TILE.FENCE && (nb <= 1 || ((hasW || hasE) && (hasN || hasS)) || (x + z) % 3 === 0 || doorNear)) list.push({ x: cx, z: cz, sx: 0.14, sz: 0.14, h: h + 0.1, col: room.seri, pillar: true });
    if (t === TILE.WALL) capSegs.push({ x: cx, z: cz, sx: (hasW || hasE) ? 1.0 : th + 0.04, sz: (hasN || hasS) ? 1.0 : th + 0.04, h: 0.04, y: h, col: room.seri });
  }
  function instanced(list, colorFn, yFn) {
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const mesh = new THREE.InstancedMesh(geo, new THREE.MeshToonMaterial({ gradientMap: toonGradient() }), Math.max(1, list.length));
    mesh.castShadow = true; mesh.receiveShadow = true;
    const m = new THREE.Matrix4(), c = new THREE.Color();
    list.forEach((s, i) => {
      m.compose(new THREE.Vector3(s.x, yFn(s), s.z), new THREE.Quaternion(), new THREE.Vector3(s.sx, s.h, s.sz));
      mesh.setMatrixAt(i, m); mesh.setColorAt(i, c.set(colorFn(s)));
    });
    mesh.count = list.length; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    scene.add(mesh); return mesh;
  }
  instanced(wallSegs, (s) => s.col, (s) => s.h / 2);
  instanced(fenceSegs, (s) => s.col, (s) => s.h / 2);
  instanced(capSegs, (s) => s.col, (s) => s.y + s.h / 2);

  // ---------- Kapılar ----------
  const doorObjs = [];
  for (const d of model.doors) {
    const room = model.rooms[d.room];
    const g = new THREE.Group(); g.position.set(d.cx, 0, d.cz);
    const alongX = d.axis === 'x';
    if (!alongX) g.rotation.y = PI / 2;
    const accent = room.seri;
    const half = 1.0;
    for (const s of [-1, 1]) {
      g.add(RB(0.16, 1.05, 0.26, accent, s * half, 0.525, 0, 0.04));
    }
    g.add(RB(2.34, 0.1, 0.28, accent, 0, 1.0, 0, 0.04));
    const panels = [];
    for (const s of [-1, 1]) {
      const p = RB(0.94, 0.62, 0.07, '#bfe6ff', s * 0.5, 0.33, 0, 0.03, { mat: new THREE.MeshToonMaterial({ color: '#bfe6ff', transparent: true, opacity: 0.55 }) });
      g.add(p); panels.push(p);
    }
    // tabela
    const tex = canvasTexture(640, 120, (c, w, h) => {
      c.fillStyle = accent; roundRect(c, 4, 4, w - 8, h - 8, 28); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.22)'; roundRect(c, 12, 12, w - 24, (h - 24) / 2, 20); c.fill();
      c.fillStyle = '#fff'; c.font = 'bold 56px "Nunito","Segoe UI","Trebuchet MS",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(`${room.ikon} ${room.ad}`, w / 2, h / 2 + 4);
    });
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true });
    for (const s of [1, -1]) { const sg = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.32), mat); sg.position.set(0, 1.3, s * 0.15); if (s < 0) sg.rotation.y = PI; g.add(sg); }
    const light = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.03, 0.05), new THREE.MeshStandardMaterial({ color: '#ff6b6b', emissive: '#ff6b6b', emissiveIntensity: 1.2 })); light.position.set(0, 0.94, 0); g.add(light);
    scene.add(g);
    doorObjs.push({ d, g, panels, light, label: new THREE.Vector3(d.cx, 1.55, d.cz) });
  }

  // ---------- Eşyalar ----------
  const sway = [];
  const poolWaters = [];
  for (const item of model.items) {
    if (item.t === 'pool' || item.t === 'pond') {
      const [rx, rz, rw, rd] = item.rect;
      const g = new THREE.Group();
      const rim = item.t === 'pool' ? '#f4fbff' : '#b9b09f';
      g.add(RB(rw + 0.5, 0.2, 0.25, rim, rx + rw / 2, 0.1, rz - 0.05, 0.05)); g.add(RB(rw + 0.5, 0.2, 0.25, rim, rx + rw / 2, 0.1, rz + rd + 0.05, 0.05));
      g.add(RB(0.25, 0.2, rd + 0.3, rim, rx - 0.05, 0.1, rz + rd / 2, 0.05)); g.add(RB(0.25, 0.2, rd + 0.3, rim, rx + rw + 0.05, 0.1, rz + rd / 2, 0.05));
      const geo = new THREE.PlaneGeometry(rw, rd, Math.round(rw * 2), Math.round(rd * 2));
      const wmat = new THREE.MeshStandardMaterial({ color: item.t === 'pool' ? '#3fc1ee' : '#4cb7a6', transparent: true, opacity: 0.78, roughness: 0.15, metalness: 0.0, emissive: item.t === 'pool' ? '#0b6f9a' : '#0b6f5a', emissiveIntensity: 0.35 });
      const water = new THREE.Mesh(geo, wmat); water.rotation.x = -PI / 2; water.position.set(rx + rw / 2, 0.15, rz + rd / 2); water.receiveShadow = true; g.add(water);
      const base0 = Float32Array.from(geo.attributes.position.array);
      const ctex = canvasTexture(256, 256, (c, w, h) => {
        c.clearRect(0, 0, w, h); c.strokeStyle = 'rgba(255,255,255,0.75)'; c.lineWidth = 3;
        for (let k = 0; k < 26; k++) { const x0 = ((k * 97) % 256), y0 = ((k * 53) % 256); c.beginPath(); c.moveTo(x0, y0); c.bezierCurveTo(x0 + 24, y0 - 20, x0 + 40, y0 + 22, x0 + 66, y0); c.stroke(); }
      });
      ctex.wrapS = ctex.wrapT = THREE.RepeatWrapping; ctex.repeat.set(rw / 5, rd / 5);
      const caus = new THREE.Mesh(new THREE.PlaneGeometry(rw, rd), new THREE.MeshBasicMaterial({ map: ctex, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
      caus.rotation.x = -PI / 2; caus.position.set(rx + rw / 2, 0.165, rz + rd / 2); g.add(caus);
      if (item.t === 'pond') { for (let k = 0; k < 7; k++) { const a = (k / 7) * PI * 2; g.add(SPH(0.16 + (k % 3) * 0.05, '#8d8a85', rx + rw / 2 + Math.cos(a) * (rw / 2 + 0.1), 0.1, rz + rd / 2 + Math.sin(a) * (rd / 2 + 0.1))); } for (let k = 0; k < 4; k++) { const pad = CYL(0.2, 0.2, 0.012, '#5cb85c', rx + 1 + k * 1.1, 0.17, rz + 1 + (k % 2) * 0.9, 12); g.add(pad); g.add(SPH(0.06, '#ff9ecb', rx + 1 + k * 1.1, 0.2, rz + 1 + (k % 2) * 0.9, { seg: 8 })); } }
      scene.add(g);
      poolWaters.push({ geo, base0, caus: ctex, water });
      continue;
    }
    if (item.t === 'rug') {
      const [rx, rz, rw, rd] = item.rect;
      const tex = canvasTexture(256, 256, (c, w, h) => { c.fillStyle = item.renk; c.fillRect(0, 0, w, h); c.strokeStyle = '#ffe8c2'; c.lineWidth = 10; c.strokeRect(14, 14, w - 28, h - 28); c.lineWidth = 3; c.strokeRect(34, 34, w - 68, h - 68); });
      const rug = new THREE.Mesh(new THREE.PlaneGeometry(rw, rd), new THREE.MeshToonMaterial({ map: tex })); rug.rotation.x = -PI / 2; rug.position.set(rx + rw / 2, 0.012, rz + rd / 2); rug.receiveShadow = true; scene.add(rug);
      continue;
    }
    if (item.t === 'arenaField') {
      const g = new THREE.Group(); const { cx, cz } = item.field;
      for (const sx of [-1.5, 1.5]) { g.add(CYL(0.85, 0.9, 0.08, '#ffb36b', cx + sx, 0.04, cz, 24)); g.add(new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.035, 8, 28), glowMat('#ff7a45', 1.6))); g.children[g.children.length - 1].rotation.x = PI / 2; g.children[g.children.length - 1].position.set(cx + sx, 0.09, cz); }
      scene.add(g); continue;
    }
    if (item.t === 'tennisCourt') {
      const g = new THREE.Group(); const { cx, cz } = item.court; const rw = item.rect[2];
      const netTex = canvasTexture(256, 32, (c, w, h) => { c.fillStyle = 'rgba(255,255,255,0.0)'; c.clearRect(0, 0, w, h); c.strokeStyle = 'rgba(255,255,255,0.9)'; c.lineWidth = 2; for (let x = 0; x < w; x += 8) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); } for (let y = 0; y < h; y += 8) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); } });
      const net = new THREE.Mesh(new THREE.PlaneGeometry(rw - 0.6, 0.42), new THREE.MeshBasicMaterial({ map: netTex, transparent: true, side: THREE.DoubleSide })); net.position.set(cx, 0.28, cz); g.add(net);
      g.add(RB(rw - 0.5, 0.03, 0.03, '#fff', cx, 0.5, cz, 0.005));
      for (const s of [-1, 1]) g.add(RB(0.06, 0.55, 0.06, '#333', cx + s * ((rw - 0.5) / 2), 0.275, cz, 0.01));
      scene.add(g);
      continue;
    }
    const builder = BUILDERS[item.t];
    if (!builder) continue;
    const g = builder(item, ctx);
    if (!g) continue;
    const holder = new THREE.Group();
    holder.position.set(item.wx, 0, item.wz);
    holder.rotation.y = item.t === 'arch' ? 0 : item.theta;
    holder.add(g);
    if (g.userData.sway) sway.push({ g: holder, amp: g.userData.sway, ph: item.x * 0.7 + item.z });
    scene.add(holder);
  }

  // ---------- Bulutlar ----------
  const clouds = [];
  const cmat = new THREE.MeshToonMaterial({ color: '#ffffff', transparent: true, opacity: 0.92 });
  for (let k = 0; k < 8; k++) {
    const c = new THREE.Group();
    const n = 3 + (k % 3);
    for (let j = 0; j < n; j++) { const s = new THREE.Mesh(new THREE.SphereGeometry(2.2 + (j % 2) * 1.2, 12, 8), cmat); s.position.set(j * 2.6 - n, (j % 2) * 0.6, 0); s.scale.y = 0.65; c.add(s); }
    c.position.set((k * 37) % (W + 60) - 30, 26 + (k % 3) * 4, -8 + ((k * 23) % (H + 30)));
    scene.add(c); clouds.push(c);
  }

  // ---------- Efektler ----------
  // Çeşme
  const jets = new THREE.InstancedMesh(new THREE.SphereGeometry(0.045, 6, 5), new THREE.MeshBasicMaterial({ color: '#bdeaff' }), 48);
  scene.add(jets);
  const tmpM = new THREE.Matrix4();
  // Konfeti
  const CONF = 260;
  const conf = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.12, 0.08), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), CONF);
  const confData = Array.from({ length: CONF }, () => ({ p: new THREE.Vector3(0, -50, 0), v: new THREE.Vector3(), r: new THREE.Euler(), rv: new THREE.Vector3(), life: 0 }));
  { const c = new THREE.Color(); const cols = ['#ff6b9d', '#ffd166', '#4cc9f0', '#80ed99', '#c77dff', '#ff9f43']; for (let i = 0; i < CONF; i++) conf.setColorAt(i, c.set(cols[i % cols.length])); conf.instanceColor.needsUpdate = true; }
  scene.add(conf);
  // Dalgalar
  const ripples = []; const rippleMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false });
  for (let i = 0; i < 16; i++) { const r = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.0, 20), rippleMat.clone()); r.rotation.x = -PI / 2; r.visible = false; scene.add(r); ripples.push({ m: r, t: 1 }); }
  // Toplar
  function createBall(kind) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(kind === 'tennis' ? 0.065 : 0.04, 12, 10), toon(kind === 'tennis' ? '#d4f23b' : '#ffffff')); m.castShadow = true; m.visible = false; scene.add(m);
    const sh = new THREE.Mesh(new THREE.CircleGeometry(0.07, 10), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.25, depthWrite: false })); sh.rotation.x = -PI / 2; sh.visible = false; scene.add(sh);
    return { mesh: m, shadow: sh, set(x, y, z) { m.position.set(x, y, z); sh.position.set(x, 0.02, z); m.visible = sh.visible = true; }, hide() { m.visible = sh.visible = false; }, dispose() { scene.remove(m); scene.remove(sh); } };
  }

  // Karakter ekleme
  const characters = new Map();
  function addCharacter(def) {
    const c = createCharacter(def); c.root.visible = false; scene.add(c.root); characters.set(def.id, c);
    c.root.traverse((o) => { if (o.isMesh && !o.userData.outline && o.material && o.material !== undefined) o.receiveShadow = false; });
    return c;
  }

  // ---------- Kamera hareketleri ----------
  let fly = null; let follow = null; let followOffset = new THREE.Vector3(0, 7, 9);
  function flyTo(target, offset, dur = 1.3) {
    follow = null;
    fly = { t: 0, dur, t0: controls.target.clone(), t1: target.clone(), p0: camera.position.clone(), p1: target.clone().add(offset) };
  }
  function followChar(c) {
    fly = null; follow = c;
    if (c) followOffset.copy(camera.position).sub(controls.target); // mevcut açıyı koru
    if (c && followOffset.length() > 22) followOffset.setLength(14);
  }
  const VIEWS = {};
  const addView = (id, x, z, dist = 18, h = 0.65, az = 0) => { VIEWS[id] = { target: new THREE.Vector3(x, 0, z), offset: new THREE.Vector3(Math.sin(az) * dist * 0.35, dist * h * 1.1, dist * 0.95) }; };
  addView('genel', W / 2, H / 2 - 1, 80, 0.62);
  for (const r of model.rooms) { const i = r.interior; const big = r.tur === 'cit'; addView(r.id, (i.x0 + i.x1 + 1) / 2, (i.z0 + i.z1 + 1) / 2, r.id === 'arena' ? 40 : big ? 26 : r.id === 'asistan' ? 15 : 22, 0.7); }
  addView('avlu', 25, 12.5, 30, 0.6);

  // ---------- Güncelleme ----------
  const clock = { t: 0 };
  const skyDay = new THREE.Color('#a9ddff'), skyNight = new THREE.Color('#1a2147'), skyDawn = new THREE.Color('#ffbe9a');
  const tmpC = new THREE.Color();
  function setTimeOfDay(hour) {
    const ang = ((hour - 6) / 12) * PI; // 6→doğu, 12→tepe, 18→batı
    const elev = Math.sin(ang);
    const dayF = smooth(-0.05, 0.35, elev) * (hour > 4 && hour < 20 ? 1 : 0);
    const dusk = (1 - smooth(0.05, 0.45, elev)) * dayF;
    const r = 70;
    sun.position.set(CENTER.x + Math.cos(ang) * r * 0.9, Math.max(6, elev * r), CENTER.z + 28);
    sun.intensity = mix(0.0, 1.55, dayF);
    sun.color.set('#fff4e0').lerp(tmpC.set('#ffa56b'), dusk);
    moon.position.set(CENTER.x - Math.cos(ang) * 50, 45, CENTER.z - 20);
    moon.intensity = mix(0.55, 0.0, dayF);
    hemi.intensity = mix(0.55, 0.95, dayF);
    hemi.color.set('#dff3ff').lerp(tmpC.set('#9db4ff'), 1 - dayF);
    hemi.groundColor.set('#b8e0a0').lerp(tmpC.set('#4b5a7a'), 1 - dayF);
    const sky = tmpC.copy(skyNight).lerp(skyDay, dayF).lerp(skyDawn, dusk * 0.8);
    scene.background.copy(sky); sea.material.color.copy(sky).multiplyScalar(0.92);
    const night = 1 - dayF;
    ctx.lampGlows.forEach((gl) => { gl.material.opacity = night * 0.55; });
    ctx.lampBulbs.forEach((b) => { b.material.emissiveIntensity = mix(0.3, 3.2, night); });
    doorObjs.forEach((o) => { o.light.material.emissiveIntensity = mix(0.6, 1.6, night); });
    bloom.strength = mix(0.22, 0.5, night);
    return { dayF, night };
  }

  const tmpV = new THREE.Vector3();
  function update(dt, hour, chars) {
    clock.t += dt;
    const t = clock.t;
    const tod = setTimeOfDay(hour);
    // kapılar
    for (const o of doorObjs) {
      let near = false;
      for (const c of chars) { if (c.present && Math.abs(c.x - o.d.cx) < 1.9 && Math.abs(c.z - o.d.cz) < 1.9) { near = true; break; } }
      o.d.target = near ? 1 : 0;
      const prev = o.d.open; o.d.open += (o.d.target - o.d.open) * Math.min(1, dt * 7);
      o.panels[0].position.x = -0.5 - o.d.open * 0.92; o.panels[1].position.x = 0.5 + o.d.open * 0.92;
      o.light.material.color.set(o.d.open > 0.4 ? '#7cf29a' : '#ff6b6b'); o.light.material.emissive.set(o.d.open > 0.4 ? '#7cf29a' : '#ff6b6b');
      if (Math.abs(o.d.open - prev) > 0.0001) o.d.moving = true; else o.d.moving = false;
    }
    // karakterler
    for (const c of chars) { const st = characters.get(c.id); if (st) st.ring.visible = !!c.selected; }
    // su
    for (const p of poolWaters) {
      const a = p.geo.attributes.position;
      for (let i = 0; i < a.count; i++) { const x = p.base0[i * 3], y = p.base0[i * 3 + 1]; a.setZ(i, Math.sin(x * 1.6 + t * 1.8) * 0.018 + Math.cos(y * 1.9 + t * 1.3) * 0.015); }
      a.needsUpdate = true; p.caus.offset.set(t * 0.03, t * 0.02);
    }
    // ağaç/bitki sallanması
    for (const s of sway) { s.g.rotation.z = Math.sin(t * 1.2 + s.ph) * 0.025 * s.amp; s.g.rotation.x = Math.cos(t * 0.9 + s.ph) * 0.02 * s.amp; }
    clouds.forEach((c, i) => { c.position.x += dt * (0.5 + (i % 3) * 0.2); if (c.position.x > W + 40) c.position.x = -40; });
    // çeşme
    ctx.fountains.forEach((fp) => {
      for (let i = 0; i < 48; i++) {
        const ph = (t * 0.8 + i / 48) % 1, a = i * 2.399;
        const r = 0.1 + ph * 0.75, y = fp.y - 0.1 + 1.0 * 4 * ph * (1 - ph);
        tmpM.makeTranslation(fp.x + Math.cos(a) * r, y, fp.z + Math.sin(a) * r); jets.setMatrixAt(i, tmpM);
      }
      jets.instanceMatrix.needsUpdate = true;
    });
    // konfeti
    let any = false;
    for (let i = 0; i < CONF; i++) {
      const d = confData[i];
      if (d.life > 0) {
        any = true; d.life -= dt; d.v.y -= 6 * dt; d.v.multiplyScalar(1 - dt * 0.6); d.p.addScaledVector(d.v, dt); d.r.x += d.rv.x * dt; d.r.y += d.rv.y * dt;
        if (d.p.y < 0.03) { d.p.y = 0.03; d.v.set(0, 0, 0); d.rv.set(0, 0, 0); }
        tmpM.compose(d.p, new THREE.Quaternion().setFromEuler(d.r), new THREE.Vector3(1, 1, 1));
      } else tmpM.compose(new THREE.Vector3(0, -50, 0), new THREE.Quaternion(), new THREE.Vector3(0, 0, 0));
      conf.setMatrixAt(i, tmpM);
    }
    if (any) conf.instanceMatrix.needsUpdate = true;
    // dalgalar
    for (const r of ripples) { if (r.t < 1) { r.t += dt * 0.9; const s = 0.15 + r.t * 0.7; r.m.scale.set(s, s, s); r.m.material.opacity = (1 - r.t) * 0.7; if (r.t >= 1) r.m.visible = false; } }
    // kamera
    if (fly) {
      fly.t += dt; const k = clamp(fly.t / fly.dur, 0, 1), e = k * k * (3 - 2 * k);
      controls.target.lerpVectors(fly.t0, fly.t1, e); camera.position.lerpVectors(fly.p0, fly.p1, e);
      if (k >= 1) fly = null;
    } else if (follow) {
      const p = follow.root.position; tmpV.set(p.x, 0.5, p.z);
      const delta = tmpV.clone().sub(controls.target).multiplyScalar(Math.min(1, dt * 4));
      controls.target.add(delta); camera.position.add(delta);
    }
    controls.update();
    return tod;
  }

  function render() { composer.render(); }
  function resize() {
    const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h); composer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(host);

  return {
    THREE, renderer, scene, camera, controls, composer, bloom, sun, ctx, doorObjs, VIEWS, addCharacter, characters, createBall,
    update, render, resize, flyTo, followChar, isFollowing: () => follow,
    confetti(x, z, n = 120) {
      let k = 0;
      for (const d of confData) { if (d.life <= 0 && k < n) { k++; d.life = 3 + Math.random() * 1.5; d.p.set(x + (Math.random() - 0.5) * 1.5, 1.8 + Math.random(), z + (Math.random() - 0.5) * 1.5); d.v.set((Math.random() - 0.5) * 3, 2 + Math.random() * 3, (Math.random() - 0.5) * 3); d.rv.set(Math.random() * 12, Math.random() * 12, 0); } }
    },
    ripple(x, z) { const r = ripples.find((q) => q.t >= 1); if (r) { r.t = 0; r.m.visible = true; r.m.position.set(x, 0.18, z); } },
    setBloom(on) { bloom.enabled = on; }, setShadows(on) { renderer.shadowMap.enabled = on; sun.castShadow = on; scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; }); },
    setOutline: setOutlineEnabled,
    pick(ev) {
      const rect = renderer.domElement.getBoundingClientRect();
      const ndc = new THREE.Vector2(((ev.clientX - rect.left) / rect.width) * 2 - 1, -((ev.clientY - rect.top) / rect.height) * 2 + 1);
      const ray = new THREE.Raycaster(); ray.setFromCamera(ndc, camera);
      const hits = ray.intersectObjects([...characters.values()].filter((c) => c.root.visible).map((c) => c.hit), false);
      if (!hits.length) return null;
      for (const [id, c] of characters) if (c.hit === hits[0].object) return id;
      return null;
    },
    project(x, y, z) { tmpV.set(x, y, z).project(camera); return { x: (tmpV.x * 0.5 + 0.5) * host.clientWidth, y: (-tmpV.y * 0.5 + 0.5) * host.clientHeight, z: tmpV.z }; },
  };
}
