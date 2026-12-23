// Dünya modeli: kareler, odalar, kapılar, eşyalar, etkileşim noktaları ve yol ızgarası (üç.js gerektirmez).
import { TYPES, PI } from './types.js';
import { Grid } from './pathfinding.js';

export const TILE = { GRASS: 0, PAVE: 1, FLOOR: 2, WALL: 3, FENCE: 4, DOOR: 5 };

export function buildModel(cfg) {
  const W = cfg.genislik, H = cfg.yukseklik;
  const tiles = new Uint8Array(W * H);
  const tileRoom = new Int16Array(W * H).fill(-1);
  const blocked = new Uint8Array(W * H);
  const idx = (x, z) => z * W + x;
  const inb = (x, z) => x >= 0 && z >= 0 && x < W && z < H;

  for (const [x, z, w, d] of cfg.kaldirim) for (let zz = z; zz < z + d; zz++) for (let xx = x; xx < x + w; xx++) if (inb(xx, zz)) tiles[idx(xx, zz)] = TILE.PAVE;

  const rooms = cfg.odalar.map((r, ri) => {
    const [x, z, w, d] = r.rect;
    const room = { ...r, index: ri, interior: { x0: x + 1, z0: z + 1, x1: x + w - 2, z1: z + d - 2 }, count: 0, doors: [] };
    for (let zz = z; zz < z + d; zz++) for (let xx = x; xx < x + w; xx++) {
      const ring = xx === x || xx === x + w - 1 || zz === z || zz === z + d - 1;
      if (ring) { tiles[idx(xx, zz)] = r.tur === 'ic' ? TILE.WALL : TILE.FENCE; blocked[idx(xx, zz)] = 1; }
      else { tiles[idx(xx, zz)] = TILE.FLOOR; tileRoom[idx(xx, zz)] = ri; }
    }
    return room;
  });
  const doors = [];
  rooms.forEach((room) => {
    const ts = room.kapi;
    for (const [x, z] of ts) { tiles[idx(x, z)] = TILE.DOOR; blocked[idx(x, z)] = 0; }
    const horizontal = ts[0][1] === ts[1][1];
    const cx = (ts[0][0] + ts[1][0]) / 2 + 0.5, cz = (ts[0][1] + ts[1][1]) / 2 + 0.5;
    const door = { id: 'kapi-' + room.id, room: room.index, tiles: ts, cx, cz, axis: horizontal ? 'x' : 'z', open: 0, target: 0 };
    // Kapının odaya göre iç/dış yönü
    const r = room.rect;
    door.normal = horizontal ? (ts[0][1] === r[1] ? [0, -1] : [0, 1]) : (ts[0][0] === r[0] ? [-1, 0] : [1, 0]);
    room.doors.push(door); doors.push(door);
  });

  const spots = [];
  const items = [];
  const roomAtTile = (x, z) => (inb(x, z) ? tileRoom[idx(x, z)] : -1);

  cfg.esyalar.forEach((raw, k) => {
    const def = TYPES[raw.t];
    if (!def) { console.warn('Bilinmeyen eşya türü:', raw.t); return; }
    const theta = ((raw.rot || 0) * PI) / 180;
    const f = [Math.sin(theta), Math.cos(theta)], r = [Math.cos(theta), -Math.sin(theta)];
    const bx = raw.x + 0.5, bz = raw.z + 0.5;
    const w2 = (i, j) => [bx + i * r[0] + j * f[0], bz + i * r[1] + j * f[1]];
    const item = { ...raw, k, theta, id: raw.id || `${raw.t}-${k}`, wx: bx, wz: bz };
    items.push(item);

    if (def.rect) {
      const [rx, rz, rw, rd] = raw.rect;
      if (def.blocks === 'all') for (let zz = rz; zz < rz + rd; zz++) for (let xx = rx; xx < rx + rw; xx++) if (inb(xx, zz)) blocked[idx(xx, zz)] = 1;
      if (raw.t === 'pool') {
        const rows = [rz + 1.5, rz + rd - 1.5];
        const cols = []; for (let x = rx + 1.4; x < rx + rw - 0.8; x += 2.3) cols.push(x);
        rows.forEach((zc, ri) => cols.forEach((xc, ci) => spots.push({
          id: `${item.id}.swim${ri}${ci}`, kind: 'swim', x: xc, z: zc, yaw: ri ? -PI / 2 : PI / 2, item: k, direct: true,
          entry: { x: Math.floor(xc) + 0.5, z: rz - 0.5 }, lane: { x0: rx + 0.8, x1: rx + rw - 0.8 }, room: roomAtTile(Math.floor(xc), rz - 1), occupant: null,
        })));
      }
      if (raw.t === 'tennisCourt') {
        const cx = rx + rw / 2, cz = rz + rd / 2;
        spots.push({ id: `${item.id}.A`, kind: 'tennis', pair: raw.pair, side: 'A', x: cx, z: cz - 4.5, yaw: 0, item: k, room: roomAtTile(Math.floor(cx), Math.floor(cz)), occupant: null });
        spots.push({ id: `${item.id}.B`, kind: 'tennis', pair: raw.pair, side: 'B', x: cx, z: cz + 4.5, yaw: PI, item: k, room: roomAtTile(Math.floor(cx), Math.floor(cz)), occupant: null });
        item.court = { cx, cz };
      }
      if (raw.t === 'arenaField') {
        const cx = rx + rw / 2, cz = rz + rd / 2; const rm = roomAtTile(Math.floor(cx), Math.floor(cz));
        spots.push({ id: `${item.id}.A`, kind: 'arenaA', x: cx - 4, z: cz, yaw: PI / 2, item: k, room: rm, occupant: null });
        spots.push({ id: `${item.id}.B`, kind: 'arenaB', x: cx + 4, z: cz, yaw: -PI / 2, item: k, room: rm, occupant: null });
        item.field = { cx, cz };
      }
      return;
    }
    for (const [i, j] of def.blocks || []) {
      const [x, z] = w2(i, j); const tx = Math.floor(x), tz = Math.floor(z);
      if (inb(tx, tz)) blocked[idx(tx, tz)] = 1;
    }
    for (const s of def.spots || []) {
      const [x, z] = w2(s.i, s.j);
      spots.push({
        id: `${item.id}.${s.n}`, kind: s.kind, x, z, yaw: theta + s.f, item: k, room: roomAtTile(Math.floor(x), Math.floor(z)), occupant: null,
        pair: s.side ? raw.pair || item.id : undefined, side: s.side, dept: raw.dept,
      });
    }
  });

  // Giriş kapısı (haritanın sol kenarı)
  (cfg.kapi_giris || []).forEach(([x, z], n) => spots.push({ id: 'giris.' + n, kind: 'gate', x: x + 0.5, z: z + 0.5, yaw: PI / 2, item: -1, room: -1, occupant: null }));

  const grid = new Grid(W, H, blocked);
  const roomOf = (x, z) => roomAtTile(Math.floor(x), Math.floor(z));
  return { W, H, tiles, tileRoom, blocked, rooms, doors, items, spots, grid, roomOf, cfg };
}
