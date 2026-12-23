// Izgara üzerinde A* yol bulma + görüş hattıyla düzleştirme.
class Heap {
  constructor() { this.a = []; }
  push(n, p) { const a = this.a; a.push([n, p]); let i = a.length - 1; while (i > 0) { const q = (i - 1) >> 1; if (a[q][1] <= a[i][1]) break; [a[q], a[i]] = [a[i], a[q]]; i = q; } }
  pop() {
    const a = this.a; const top = a[0]; const last = a.pop();
    if (a.length) { a[0] = last; let i = 0; for (;;) { let l = 2 * i + 1, r = l + 1, m = i; if (l < a.length && a[l][1] < a[m][1]) m = l; if (r < a.length && a[r][1] < a[m][1]) m = r; if (m === i) break; [a[m], a[i]] = [a[i], a[m]]; i = m; } }
    return top[0];
  }
  get size() { return this.a.length; }
}

export class Grid {
  constructor(W, H, blocked) { this.W = W; this.H = H; this.blocked = blocked; }
  inb(x, z) { return x >= 0 && z >= 0 && x < this.W && z < this.H; }
  isBlocked(x, z) { return !this.inb(x, z) || this.blocked[z * this.W + x] === 1; }

  nearestWalkable(x, z) {
    if (!this.isBlocked(x, z)) return [x, z];
    for (let r = 1; r < 8; r++) {
      let best = null, bd = 1e9;
      for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        if (!this.isBlocked(x + dx, z + dz)) { const d = dx * dx + dz * dz; if (d < bd) { bd = d; best = [x + dx, z + dz]; } }
      }
      if (best) return best;
    }
    return null;
  }

  // Tile dizisi döner (başlangıç ve hedef dahil). Hedef/başlangıç karesi engelli olsa bile geçilebilir sayılır.
  findTiles(sx, sz, gx, gz) {
    const W = this.W, H = this.H;
    if (!this.inb(sx, sz) || !this.inb(gx, gz)) return null;
    const start = sz * W + sx, goal = gz * W + gx;
    if (start === goal) return [[sx, sz]];
    const g = new Float32Array(W * H).fill(1e9), from = new Int32Array(W * H).fill(-1), closed = new Uint8Array(W * H);
    const heap = new Heap();
    const h = (x, z) => { const dx = Math.abs(x - gx), dz = Math.abs(z - gz); return (dx + dz) + (1.41421356 - 2) * Math.min(dx, dz); };
    g[start] = 0; heap.push(start, h(sx, sz));
    const walk = (x, z) => this.inb(x, z) && (this.blocked[z * W + x] === 0 || z * W + x === goal || z * W + x === start);
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
    let guard = 0;
    while (heap.size && guard++ < 20000) {
      const cur = heap.pop();
      if (closed[cur]) continue;
      closed[cur] = 1;
      if (cur === goal) break;
      const cx = cur % W, cz = (cur / W) | 0;
      for (const [dx, dz] of dirs) {
        const nx = cx + dx, nz = cz + dz;
        if (!walk(nx, nz)) continue;
        if (dx && dz && (!walk(cx + dx, cz) || !walk(cx, cz + dz))) continue;
        const ni = nz * W + nx;
        if (closed[ni]) continue;
        const ng = g[cur] + (dx && dz ? 1.41421356 : 1);
        if (ng < g[ni]) { g[ni] = ng; from[ni] = cur; heap.push(ni, ng + h(nx, nz)); }
      }
    }
    if (from[goal] === -1) return null;
    const out = []; let c = goal;
    while (c !== -1) { out.push([c % W, (c / W) | 0]); c = from[c]; }
    return out.reverse();
  }

  // Dünya koordinatında (x,z) noktası yürünebilir mi (yarıçap payıyla)?
  clearAt(x, z, r, allow) {
    const pts = [[x - r, z - r], [x + r, z - r], [x - r, z + r], [x + r, z + r]];
    for (const [px, pz] of pts) {
      const tx = Math.floor(px), tz = Math.floor(pz);
      if (this.isBlocked(tx, tz) && !(allow && allow.has(tz * this.W + tx))) return false;
    }
    return true;
  }
  los(ax, az, bx, bz, allow, r = 0.2) {
    const d = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(d / 0.2));
    for (let i = 0; i <= n; i++) { const t = i / n; if (!this.clearAt(ax + (bx - ax) * t, az + (bz - az) * t, r, allow)) return false; }
    return true;
  }

  // Dünya koordinatından dünya koordinatına yol: nokta listesi [{x,z}]
  path(from, to) {
    const sx = Math.floor(from.x), sz = Math.floor(from.z);
    let gx = Math.floor(to.x), gz = Math.floor(to.z);
    const tiles = this.findTiles(sx, sz, gx, gz);
    if (!tiles) return null;
    if (tiles.length === 1) return [{ x: to.x, z: to.z }];
    const allow = new Set([sz * this.W + sx, gz * this.W + gz * 0 + gx]);
    allow.add(gz * this.W + gx);
    const pts = tiles.map(([x, z]) => ({ x: x + 0.5, z: z + 0.5 }));
    pts[0] = { x: from.x, z: from.z };
    pts[pts.length - 1] = { x: to.x, z: to.z };
    const out = [pts[0]]; let i = 0;
    while (i < pts.length - 1) {
      let j = pts.length - 1;
      while (j > i + 1 && !this.los(pts[i].x, pts[i].z, pts[j].x, pts[j].z, allow)) j--;
      out.push(pts[j]); i = j;
    }
    out.shift();
    return out;
  }
}
