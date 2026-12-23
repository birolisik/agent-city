// Eşya türleri: kapladığı kareler (blocks) ve etkileşim noktaları (spots).
// Yerel koordinat: i = sağ, j = ileri (eşyanın baktığı yön). rot: 0=+z, 90=+x, 180=-z, 270=-x
export const PI = Math.PI;
const S = (n, kind, i, j, f = 0, extra = {}) => ({ n, kind, i, j, f, ...extra });
const rowTiles = (i0, i1, j0, j1 = j0) => { const a = []; for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) a.push([i, j]); return a; };

export const TYPES = {
  desk: { blocks: [[0, 1]], spots: [S('seat', 'work', 0, 0, 0)] },
  asstDesk: { blocks: [[0, 1]], spots: [S('seat', 'asstseat', 0, 0, 0), S('v', 'visit', 0, 2, PI)] },
  ceoDesk: { blocks: [[-1, 1], [0, 1], [1, 1]], spots: [S('seat', 'ceoseat', 0, 0, 0), S('v1', 'visit', 0, 2, PI), S('v2', 'visit', 1, 2, PI)] },
  sofa: { blocks: [[-1, 0], [0, 0], [1, 0]], spots: [S('a', 'sofa', -1, 0), S('b', 'sofa', 0, 0), S('c', 'sofa', 1, 0)] },
  bookshelf: { blocks: [[0, 0], [1, 0]] },
  wb2: { blocks: [[0, 0], [1, 0]] },
  plant: { blocks: [[0, 0]] },
  lampMasa: { blocks: [[0, 0]] },
  lamp: { blocks: [[0, 0]] },
  tree: { blocks: [[0, 0]] },
  parasol: { blocks: [[0, 0]] },
  flowerbed: { blocks: [[0, 0]] },
  fountain: { blocks: rowTiles(0, 1, 0, 1) },
  rack: { blocks: [[0, 0], [1, 0]] },
  meetingTable: {
    blocks: rowTiles(-2, 2, 0, 1),
    spots: [...[-2, -1, 0, 1, 2].map((i) => S('t' + i, 'meet', i, -1, 0)), ...[-2, -1, 0, 1, 2].map((i) => S('b' + i, 'meet', i, 2, PI))],
  },
  cafeTable: { blocks: [[0, 0]], spots: [S('l', 'cafeseat', -1, 0, PI / 2), S('r', 'cafeseat', 1, 0, -PI / 2)] },
  cafeCounter: { blocks: rowTiles(-2, 2, 0), spots: [S('o1', 'order', -1, -1, 0), S('o2', 'order', 1, -1, 0)] },
  treadmill: { blocks: [[0, 0]], spots: [S('run', 'treadmill', 0, 0, 0)] },
  weightStation: { blocks: [], spots: [S('lift', 'weights', 0, 0, 0)] },
  mat: { blocks: [], spots: [S('s', 'mat', 0, 0, 0)] },
  ppTable: { blocks: rowTiles(0, 1, 0, 2), spots: [S('A', 'pingpong', 0.5, -1, 0, { side: 'A' }), S('B', 'pingpong', 0.5, 3, PI, { side: 'B' })] },
  bench: { blocks: [[0, 0]], spots: [S('sit', 'bench', 0, 0, 0)] },
  lounger: { blocks: [[0, 0]], spots: [S('lie', 'lounger', 0, 0, 0)] },
  arch: { blocks: [] },
  bleacher: { blocks: [], spots: [...[-3, -2, -1, 0, 1, 2, 3].map((i) => S('h' + i, 'tribunHi', i, 0, 0)), ...[-3, -2, -1, 0, 1, 2, 3].map((i) => S('l' + i, 'tribunLo', i, 1, 0))] },
  scoreboard: { blocks: [] },
  podium: { blocks: rowTiles(-1, 1, 0), spots: [S('win', 'podium', 0, 0, 0)] },
  trophy: { blocks: [[0, 0]] },
  arenaField: { rect: true, blocks: 'none' },
  // Dikdörtgen türleri (rect ile tanımlanır)
  rug: { rect: true, blocks: 'none' },
  pool: { rect: true, blocks: 'all' },
  pond: { rect: true, blocks: 'all' },
  tennisCourt: { rect: true, blocks: 'none' },
};
