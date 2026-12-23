// Özgün yaratıklar: Zapluk (elektrikli denizanası) ve Magmaka (lav kaplumbağası) + saldırı efektleri.
// Hiçbir mevcut karakterden esinlenilmemiştir; tamamen kodla üretilir.
import * as THREE from 'three';
import { toon } from './character.js';

const PI = Math.PI;
const glow = (c, i = 2) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: i, roughness: 0.5 });
const sph = (r, mat, x = 0, y = 0, z = 0, sc = null) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), mat); m.position.set(x, y, z); if (sc) m.scale.set(...sc); m.castShadow = true; return m; };
const eyes = (parent, y, z, sx, size = 0.075) => {
  for (const s of [-1, 1]) {
    parent.add(sph(size, toon('#1b1b2f'), s * sx, y, z, [0.85, 1.15, 0.6]));
    parent.add(sph(size * 0.38, new THREE.MeshBasicMaterial({ color: '#fff' }), s * sx + size * 0.2, y + size * 0.4, z + size * 0.55));
  }
};

function boltShape() {
  const sh = new THREE.Shape();
  [[0, 0.42], [-0.12, 0.1], [-0.02, 0.1], [-0.1, -0.2], [0.14, 0.14], [0.03, 0.14], [0.12, 0.42]].forEach(([x, y], i) => (i ? sh.lineTo(x, y) : sh.moveTo(x, y)));
  sh.closePath();
  return new THREE.ExtrudeGeometry(sh, { depth: 0.06, bevelEnabled: false });
}

export function buildZapluk(tint) {
  const g = new THREE.Group(); const body = new THREE.Group(); g.add(body); const mats = [];
  const domeMat = toon('#7fdcff'); mats.push(domeMat);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.44, 24, 16, 0, PI * 2, 0, PI * 0.62), domeMat); dome.position.y = 0.75; dome.castShadow = true; body.add(dome);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.405, 0.045, 8, 28), toon(tint || '#ff7ab6')); rim.rotation.x = PI / 2; rim.position.y = 0.58; body.add(rim);
  eyes(body, 0.74, 0.4, 0.15, 0.08);
  for (const s of [-1, 1]) { const ch = sph(0.065, glow('#ffe14d', 1.3), s * 0.26, 0.62, 0.36, [1, 1, 0.4]); body.add(ch); }
  const smile = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.012, 6, 12, PI), toon('#1b1b2f')); smile.position.set(0, 0.66, 0.43); smile.rotation.z = PI; body.add(smile);
  const bolt = new THREE.Mesh(boltShape(), glow('#ffe14d', 2.2)); bolt.position.set(0, 1.08, -0.03); bolt.castShadow = true; body.add(bolt);
  const tentacles = [];
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * PI * 2; const chain = [];
    for (let j = 0; j < 5; j++) { const s = sph(0.07 - j * 0.009, toon(j % 2 ? '#4aa8e8' : '#5fc0f5')); body.add(s); chain.push(s); }
    tentacles.push({ a, chain });
  }
  return { g, body, kind: 'zapluk', tentacles, bolt, mats, baseY: 0.2, bob: 1 };
}

export function buildMagmaka(tint) {
  const g = new THREE.Group(); const body = new THREE.Group(); g.add(body); const mats = [];
  const shellMat = toon('#5d4a4d'); mats.push(shellMat);
  const shell = sph(0.52, shellMat, 0, 0.5, 0, [1, 0.62, 1.15]); body.add(shell);
  // lav damarları
  const veinMat = glow('#ff8a2b', 1.8);
  for (let k = 0; k < 7; k++) {
    const th = 0.45 + (k % 3) * 0.22, ph = (k / 7) * PI * 2;
    const p = new THREE.Vector3(0.53 * Math.sin(th) * Math.cos(ph), 0.5 + 0.53 * 0.62 * Math.cos(th) * 1.02, 0.53 * 1.15 * Math.sin(th) * Math.sin(ph));
    const n = new THREE.Vector3(p.x, (p.y - 0.5) / 0.62 / 0.62, p.z / 1.15).normalize();
    const v = new THREE.Mesh(new THREE.BoxGeometry(0.2 + (k % 2) * 0.08, 0.03, 0.025), veinMat); v.position.copy(p).addScaledVector(n, 0.005);
    v.lookAt(p.clone().add(n)); v.rotateZ(k * 1.1); body.add(v);
  }
  for (const [x, z, h] of [[0, -0.1, 0.34], [-0.25, 0.1, 0.24], [0.25, 0.1, 0.24], [0, -0.4, 0.22]]) {
    const sp = new THREE.Mesh(new THREE.ConeGeometry(0.1, h, 6), toon('#3a2e30')); sp.position.set(x, 0.86 + (h - 0.24) * 0.2, z); sp.castShadow = true; body.add(sp);
    body.add(sph(0.035, glow('#ffb347', 2.4), x, 0.86 + (h - 0.24) * 0.2 + h / 2, z));
  }
  const head = new THREE.Group(); head.position.set(0, 0.42, 0.62); body.add(head);
  const headMat = toon('#d2763f'); mats.push(headMat);
  head.add(sph(0.25, headMat, 0, 0, 0, [1, 0.95, 1.05]));
  eyes(head, 0.05, 0.2, 0.12, 0.07);
  for (const s of [-1, 1]) { const h = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.16, 6), toon('#ffe3b5')); h.position.set(s * 0.12, 0.25, -0.02); h.rotation.z = -s * 0.35; head.add(h); }
  const snout = sph(0.09, toon('#e58d58'), 0, -0.07, 0.24, [1.2, 0.8, 0.9]); head.add(snout);
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.04, 8, 20), toon(tint || '#4f8fd6')); collar.rotation.x = PI / 2.4; collar.position.set(0, -0.14, -0.02); head.add(collar);
  const legs = [];
  for (const [x, z] of [[-0.34, 0.4], [0.34, 0.4], [-0.34, -0.38], [0.34, -0.38]]) { const l = sph(0.15, headMat, x, 0.12, z, [1, 0.9, 1.1]); body.add(l); legs.push(l); }
  const tail = new THREE.Group(); tail.position.set(0, 0.3, -0.62); body.add(tail);
  const tc = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.3, 8), headMat); tc.rotation.x = -PI / 2.6; tail.add(tc);
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.26, 8), glow('#ff6a1a', 2.6)); flame.position.set(0, 0.1, -0.24); flame.rotation.x = -PI / 2.2; tail.add(flame);
  const flame2 = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.17, 8), glow('#ffe066', 3)); flame2.position.set(0, 0.1, -0.22); flame2.rotation.x = -PI / 2.2; tail.add(flame2);
  return { g, body, kind: 'magmaka', head, flame, flame2, legs, mats, baseY: 0, bob: 0.3 };
}

class Creature {
  constructor(species, tint) {
    const b = species === 'zapluk' ? buildZapluk(tint) : buildMagmaka(tint);
    Object.assign(this, b); this.species = species; this.t = Math.random() * 6; this.anim = 'idle'; this.at = 0; this.lungeDir = new THREE.Vector3(0, 0, 1);
    this.root = new THREE.Group(); this.root.add(this.g); this.hp = 1; this.visibleT = 0;
  }
  play(a) { this.anim = a; this.at = 0; }
  update(dt, opp) {
    this.t += dt; this.at += dt; const t = this.t, b = this.body;
    // yüzünü rakibe çevir
    if (opp) { const dx = opp.x - this.root.position.x, dz = opp.z - this.root.position.z; this.g.rotation.y = Math.atan2(dx, dz); }
    let y = this.baseY + Math.sin(t * 2.2) * 0.06 * this.bob, sc = 1, rotZ = 0, fwd = 0, flash = 0, wob = 0;
    switch (this.anim) {
      case 'enter': { const k = Math.min(1, this.at / 0.7); sc = k < 1 ? 1 - Math.pow(1 - k, 3) + Math.sin(k * PI) * 0.18 : 1; y += (1 - k) * 0.6; if (k >= 1) this.anim = 'idle'; break; }
      case 'lunge': { const k = Math.min(1, this.at / 0.55); fwd = Math.sin(k * PI) * 0.9; y += Math.sin(k * PI) * 0.12; if (k >= 1) this.anim = 'idle'; break; }
      case 'hit': { const k = Math.min(1, this.at / 0.5); wob = Math.sin(this.at * 50) * (1 - k) * 0.1; flash = 1 - k; fwd = -Math.sin(k * PI) * 0.35; if (k >= 1) this.anim = 'idle'; break; }
      case 'faint': { const k = Math.min(1, this.at / 1.1); rotZ = k * 1.45; y = this.baseY * (1 - k) + 0.05 * (1 - k); sc = 1 - Math.max(0, k - 0.7) * 2.2; break; }
      case 'win': { y += Math.abs(Math.sin(this.at * 5)) * 0.5; wob = Math.sin(this.at * 10) * 0.08; break; }
      case 'off': sc = 0; break;
    }
    this.g.position.set(0, 0, 0); this.g.position.addScaledVector(new THREE.Vector3(Math.sin(this.g.rotation.y), 0, Math.cos(this.g.rotation.y)), fwd);
    b.position.y = y; b.rotation.z = rotZ + wob; b.scale.setScalar(Math.max(0.001, sc));
    const em = flash * 0.9; for (const m of this.mats) { m.emissive.setRGB(em, em, em); }
    if (this.species === 'zapluk') {
      this.tentacles.forEach((tn, k) => {
        tn.chain.forEach((s, j) => { const r = 0.3 - j * 0.02 + Math.sin(t * 3 + k + j * 0.7) * 0.05, a = tn.a + Math.sin(t * 1.6 + k) * 0.25; s.position.set(Math.cos(a) * r * (1 - j * 0.1), 0.52 - j * 0.15, Math.sin(a) * r * (1 - j * 0.1)); });
      });
      this.bolt.rotation.z = Math.sin(t * 3) * 0.08; this.bolt.material.emissiveIntensity = 1.8 + Math.sin(t * 14) * 0.6 + (this.anim === 'lunge' ? 2 : 0);
    } else {
      this.flame.scale.set(1, 0.85 + Math.sin(t * 17) * 0.25, 1); this.flame2.scale.set(1, 0.8 + Math.sin(t * 23 + 1) * 0.3, 1);
      this.head.position.y = 0.42 + Math.sin(t * 2.2 + 1) * 0.02; this.legs.forEach((l, i) => { l.position.y = 0.12 + (this.anim === 'win' ? Math.abs(Math.sin(this.at * 8 + i)) * 0.06 : 0); });
    }
  }
}

export function createCreatureStage(scene) {
  const root = new THREE.Group(); scene.add(root); root.visible = false;
  const sides = { a: null, b: null }; const fx = [];
  const boltMat = glow('#fff48a', 3);
  const pool = [];
  function addFx(o) { fx.push(o); root.add(o.obj); }
  function clearSide(s) { if (sides[s]) { root.remove(sides[s].root); sides[s] = null; } }
  function pos(s) { return sides[s].root.position; }
  const stage = {
    root,
    setup(a, b, pa, pb) {
      clearSide('a'); clearSide('b');
      for (const [s, def, p] of [['a', a, pa], ['b', b, pb]]) {
        const c = new Creature(def.species, def.tint); c.root.position.set(p.x, 0, p.z); root.add(c.root); sides[s] = c; c.play('enter');
      }
      root.visible = true;
    },
    event(ev) {
      const c = sides[ev.side]; if (!c) return; const o = sides[ev.side === 'a' ? 'b' : 'a'];
      if (ev.type === 'attack') {
        c.play('lunge');
        const from = pos(ev.side).clone().setY(0.8), to = o ? pos(ev.side === 'a' ? 'b' : 'a').clone().setY(0.7) : from;
        if (c.species === 'zapluk') {
          const segs = []; for (let i = 0; i < 9; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.4), boltMat); segs.push(m); }
          const obj = new THREE.Group(); segs.forEach((m) => obj.add(m)); addFx({ kind: 'bolt', obj, from, to, segs, t: 0, dur: 0.7, delay: 0.25 });
        } else {
          const obj = new THREE.Group(); const core = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), glow('#ff7a1a', 3)); const hot = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), glow('#ffe36a', 3.5)); obj.add(core, hot);
          addFx({ kind: 'fire', obj, from, to, t: 0, dur: 0.7, delay: 0.25 });
        }
      } else if (ev.type === 'hit') { c.play('hit'); impact(pos(ev.side).clone().setY(0.7), c.species === 'zapluk' ? o?.species === 'magmaka' : o?.species === 'magmaka', ev.crit); }
      else if (ev.type === 'faint') c.play('faint');
      else if (ev.type === 'win') c.play('win');
    },
    hide() { clearSide('a'); clearSide('b'); for (const f of fx) root.remove(f.obj); fx.length = 0; root.visible = false; },
    pos(s) { return sides[s] ? sides[s].root.position : null; },
    update(dt) {
      if (!root.visible) return;
      sides.a?.update(dt, sides.b?.root.position); sides.b?.update(dt, sides.a?.root.position);
      for (let i = fx.length - 1; i >= 0; i--) {
        const f = fx[i]; f.t += dt; const u = (f.t - (f.delay || 0)) / f.dur;
        if (f.kind === 'bolt') {
          f.obj.visible = u > 0 && u < 1;
          if (f.obj.visible) {
            const pts = []; for (let k = 0; k <= f.segs.length; k++) { const q = k / f.segs.length; const p = f.from.clone().lerp(f.to, q); if (k > 0 && k < f.segs.length) { p.x += (Math.random() - 0.5) * 0.5; p.y += (Math.random() - 0.5) * 0.5; p.z += (Math.random() - 0.5) * 0.5; } pts.push(p); }
            f.segs.forEach((m, k) => { const a = pts[k], b = pts[k + 1]; m.position.copy(a).add(b).multiplyScalar(0.5); m.scale.z = a.distanceTo(b) / 0.4; m.lookAt(b); });
          }
        } else if (f.kind === 'fire') {
          f.obj.visible = u > 0 && u < 1;
          if (f.obj.visible) { const k = Math.min(1, u * 1.15); f.obj.position.copy(f.from).lerp(f.to, k); f.obj.position.y += Math.sin(k * PI) * 0.5; f.obj.scale.setScalar(0.8 + Math.sin(f.t * 30) * 0.15); }
        } else if (f.kind === 'impact') {
          const k = Math.min(1, f.t / f.dur); f.obj.scale.setScalar(0.3 + k * f.size); f.obj.children.forEach((m) => { m.material.opacity = (1 - k) * 0.9; });
          if (f.parts) f.parts.forEach((p) => { p.m.position.addScaledVector(p.v, dt); p.v.y -= 6 * dt; });
        }
        if (f.t > (f.delay || 0) + f.dur + 0.05) { root.remove(f.obj); fx.splice(i, 1); }
      }
    },
  };
  function impact(p, fire, crit) {
    const obj = new THREE.Group(); obj.position.copy(p);
    const col = fire ? '#ffb347' : '#fff48a';
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 10), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9, depthWrite: false })); obj.add(m);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.05, 6, 20), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9, depthWrite: false })); ring.rotation.x = PI / 2; obj.add(ring);
    const parts = []; for (let i = 0; i < 8; i++) { const s = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 5), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9 })); obj.add(s); parts.push({ m: s, v: new THREE.Vector3((Math.random() - 0.5) * 3, 1 + Math.random() * 2.5, (Math.random() - 0.5) * 3) }); }
    root.add(obj); fx.push({ kind: 'impact', obj, t: 0, dur: 0.6, size: crit ? 2.2 : 1.4, parts });
  }
  return stage;
}
