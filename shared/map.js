// Shared between server (authoritative monsters) and client (collision/rendering).
export const CELL = 4, WALL_H = 4.6, FLOOR_H = 4.9; // FLOOR_H = vertical gap between floor 1 and floor 2

export const MAP = [
  '###################WWW###',
  '#......#........#.......#',
  'W......D........#.......W',
  'W......#........D.......W',
  '#......#........#.......#',
  '#D###D#####DD#######D####',
  '#..#....................#',
  '#..#....................E',
  '#..#.....#####D###D######',
  '#D###D#UU#......#.......#',
  '#.....#UU#......#.......D',
  '#.....#UU#......D.......D',
  '#.....#UU#......#.......#',
  '##D##########D###########',
  '#.......................#',
  '#....#.....#.....#......#',
  '#########################',
];

// Floor 2 (attic / upper bedrooms) — same grid footprint as floor 1 so collision/pathing code is reused unchanged.
// 'U' = stairwell opening down to floor 1 (also where floor-1 has 'S' = stairs up). '#' outside the house = open sky/railing edge (still solid).
export const MAP2 = [
  '#########################',
  '#.....#.......#.....#...#',
  '#.....#.......#.....#...#',
  '#.....D.......D.....D...#',
  '#.....#.......#.....#...#',
  '###D#####D#####D#####D###',
  '#...........#...........#',
  '#...........U.......#...#',
  '###D#########D#####D#####',
  '#.....#.............#...#',
  '#.....#.............#...#',
  '#.....D.............D...#',
  '#.....#.............#...#',
  '#########################',
  '#########################',
  '#########################',
  '#########################',
];

export const ROOMS = [
  [ // floor 0 (ground)
    { name: 'Master Bedroom', x0: 1, y0: 1, x1: 6, y1: 4 },
    { name: 'Living Room', x0: 8, y0: 1, x1: 15, y1: 4 },
    { name: 'Kitchen', x0: 17, y0: 1, x1: 23, y1: 4 },
    { name: 'Bathroom', x0: 1, y0: 6, x1: 2, y1: 8 },
    { name: 'Hallway', x0: 9, y0: 6, x1: 23, y1: 7 },
    { name: 'Utility', x0: 1, y0: 10, x1: 5, y1: 12 },
    { name: 'Library', x0: 10, y0: 9, x1: 15, y1: 12 },
    { name: 'Garage', x0: 17, y0: 9, x1: 23, y1: 12 },
    { name: 'Cellar Stores', x0: 1, y0: 14, x1: 10, y1: 15 },
    { name: 'Cellar Entrance', x0: 11, y0: 14, x1: 18, y1: 15 },
    { name: 'Cellar Depths', x0: 19, y0: 14, x1: 23, y1: 15 },
    { name: 'Stair Area', x0: 4, y0: 6, x1: 8, y1: 8 },
  ],
  [ // floor 1 (upstairs)
    { name: 'West Bedroom', x0: 1, y0: 1, x1: 5, y1: 4 },
    { name: 'Reading Nook', x0: 7, y0: 1, x1: 13, y1: 4 },
    { name: 'East Bedroom', x0: 15, y0: 1, x1: 19, y1: 4 },
    { name: 'Mirror Room', x0: 21, y0: 1, x1: 23, y1: 4 },
    { name: 'Upper Landing (West)', x0: 1, y0: 6, x1: 11, y1: 7 },
    { name: 'Upper Landing (East)', x0: 13, y0: 6, x1: 23, y1: 7 },
    { name: 'Attic Stairwell', x0: 11, y0: 7, x1: 13, y1: 7 },
    { name: 'West Nursery', x0: 1, y0: 9, x1: 5, y1: 12 },
    { name: 'East Attic', x0: 7, y0: 9, x1: 13, y1: 12 },
    { name: 'East Nursery', x0: 14, y0: 9, x1: 19, y1: 12 },
    { name: 'Linen Closet', x0: 21, y0: 9, x1: 23, y1: 12 },
  ],
];

export const W = MAP[0].length, H = MAP.length;
export const cellOf = v => Math.floor(v / CELL);
export const center = c => c * CELL + CELL / 2;
const gridOf = fl => fl ? MAP2 : MAP;
export const chAt = (cx, cy, fl = 0) => (cx < 0 || cy < 0 || cx >= W || cy >= H) ? '#' : gridOf(fl)[cy][cx];

export function solid(cx, cy, st, fl = 0) {
  const c = chAt(cx, cy, fl);
  if (c === '#') return true;
  if (c === 'W') return true; // window: a wall segment with a glazed look, still solid for collision
  if (c === 'L') return !(st && st.cellar);
  if (c === 'E') return !(st && st.gate);
  return false; // '.', 'D', 'U' are all walkable
}

const oc = (cx, cy) => ({ x: center(cx), z: center(cy) });

// Interactables. Stage flow: 1 fuses->fusebox, 2 key->cellar door, 3 crank (cellar), 4 gate.
// floor 0 = ground, 1 = upper. 'charm' is an optional bonus pickup that lives upstairs (lets the team disable a monster's speed boost, see server.js).
export const OBJECTS = [
  { id: 'fuse1', type: 'fuse', ...oc(2, 2), need: 0.4, floor: 0 },
  { id: 'fuse2', type: 'fuse', ...oc(20, 2), need: 0.4, floor: 0 },
  { id: 'fuse3', type: 'fuse', ...oc(12, 10), need: 0.4, floor: 0 },
  { id: 'key', type: 'key', ...oc(21, 10), need: 0.4, floor: 0 },
  { id: 'crank', type: 'crank', ...oc(21, 14), need: 0.5, floor: 0 },
  { id: 'fusebox', type: 'fusebox', x: 38, z: 26.5, need: 1.5, floor: 0 },
  { id: 'cellar', type: 'cellar', x: 54, z: 54.2, need: 1.5, floor: 0 },
  { id: 'gate', type: 'gate', x: 96.2, z: 30, need: 8, floor: 0 },
  { id: 'charm', type: 'charm', ...oc(10, 10), need: 0.5, floor: 1 }, // upstairs bonus: the Warded Charm (see settings.upstairs)
];
export const OBJ = Object.fromEntries(OBJECTS.map(o => [o.id, o]));

// Staircase: a real U-shaped flight (run up, 180° landing, run back) spanning the gap between floors,
// instead of a flat teleport trigger. Geometry lives here (shared) so the client's visual mesh and its
// walk-up-the-steps height logic always agree on the same numbers. All coordinates are relative to
// (x, z) = the centre of the stairwell opening; runW is the width of each flight.
export const STAIRS = {
  x: center(12), z: center(7), r: 2.6,
  runW: 1.3,
  runLen: 3.0,
  landingLen: 1.7,
  gap: 1.5,
};

export const STAIRS_SPAN = STAIRS.runLen * 2 + STAIRS.landingLen;

export function stairProgress(dx, dz) {
  const halfW = STAIRS.runW / 2, flightAX = -STAIRS.gap / 2, flightBX = STAIRS.gap / 2;
  const z0 = -STAIRS.runLen / 2, z1 = z0 + STAIRS.runLen;
  const landZ = z1 + STAIRS.landingLen;
  if (Math.abs(dx - flightAX) <= halfW && dz >= z0 && dz <= z1) {
    return { frac: (dz - z0) / STAIRS_SPAN };
  }
  if (dz > z1 && dz <= landZ && dx >= flightAX - halfW && dx <= flightBX + halfW) {
    return { frac: (STAIRS.runLen + (dz - z1)) / STAIRS_SPAN };
  }
  if (Math.abs(dx - flightBX) <= halfW && dz >= z0 && dz <= z1) {
    return { frac: (STAIRS.runLen + STAIRS.landingLen + (z1 - dz)) / STAIRS_SPAN };
  }
  return null;
}

const PROPS_EXPORT = [
  { x: 7.75, z: 8, y: -0.75, w: 5.09, d: 6.58, h: 2.12, floor: 0, model: 'Bed_Double.glb' },
  { x: 25.25, z: 5.25, y: -2.5, w: 3.12, d: 1.7, h: 5.46, floor: 0, model: 'Shelf_Double_closed.glb' },
  { x: 11.75, z: 5, y: -0.75, w: 1.63, d: 1.68, h: 2.27, floor: 0, model: 'Drawer.glb' },
  { x: 14.25, z: 18.75, w: 3.15, d: 0.53, h: 2, floor: 0, model: 'TV.glb', rotY: 3.142 },
  { x: 14.25, z: 19, y: -0.75, w: 4.46, d: 1.48, h: 0.94, floor: 0, model: 'Table_TV.glb' },
  { x: 26.25, z: 16.25, y: -0.75, w: 2.53, d: 5.66, h: 1.82, floor: 0, model: 'Bed_Single.glb', rotY: 3.142 },
  { x: 18, z: 4.5, y: 1.5, w: 2.62, d: 0.66, h: 0.58, floor: 0, model: 'Wall_Shelf.glb' },
  { x: 10, z: 24.75, y: -1.25, w: 1.73, d: 1.13, h: 2.95, floor: 0, model: 'Sink.glb' },
  { x: 10.75, z: 27.5, y: -1.5, w: 1.63, d: 2.21, h: 2.83, floor: 0, model: 'Toilet.glb', rotY: -1.571 },
  { x: 10.5, z: 32.5, y: -1.25, w: 5.35, d: 2.95, h: 2.95, floor: 0, model: 'Bath.glb', rotY: 1.571 },
  { x: 10.25, z: 29.5, y: -3.25, w: 4.65, d: 0.34, h: 4.08, floor: 0, model: 'Curtains.glb' },
  { x: 22.5, z: 50.75, y: -1, w: 2.26, d: 2.82, h: 3.24, floor: 0, model: 'Washing_Machine.glb', rotY: 3.142 },
  { x: 19.75, z: 50.75, y: -1, w: 2.26, d: 2.82, h: 3.24, floor: 0, model: 'Washing_Machine.glb', rotY: 3.142 },
  { x: 13.75, z: 52, y: 0.5, w: 1.98, d: 0.21, h: 1.07, floor: 0, model: 'Vent.glb' },
  { x: 10.5, z: 40.5, y: 1.5, w: 2.84, d: 0.85, h: 0.75, floor: 0, model: 'Wall_Shelf.glb' },
  { x: 6, z: 51, y: -2.75, w: 3.03, d: 2.2, h: 5.3, floor: 0, model: 'Shelf_Double_closed.glb', rotY: 3.142 },
  { x: 16.75, z: 51, y: -0.69, w: 1.75, d: 1.81, h: 2.44, floor: 0, model: 'Drawer.glb', rotY: 3.142 },
  { x: 10, z: 24, y: 0.75, w: 1.48, d: 0.22, h: 1.78, floor: 0, model: 'Mirror.glb' },
  { x: 10.5, z: 40.8, y: -1, w: 1.37, d: 1.37, h: 1.68, floor: 0, model: 'Bin.glb' },
  { x: 10.5, z: 40.5, y: 2.6, w: 1.61, d: 0.56, h: 0.93, floor: 0, model: 'Books.glb' },
  { x: 15.8, z: 40.1, y: -0.3, w: 4.87, d: 0.97, h: 3.13, floor: 0, model: 'Radiator.glb' },
  { x: 4, z: 42, y: 0.7, w: 1.91, d: 0.19, h: 0.89, floor: 0, model: 'Vent.glb', rotY: 1.571 },
];

// Furniture (client collision + visuals). x,z centre, w=x size, d=z size, h height. floor: 0 ground, 1 upstairs.
export const PROPS = PROPS_EXPORT.map(p => ({
  ...p,
  k: p.k || (p.model ? p.model.replace(/\.glb$/i, '').toLowerCase() : 'prop'),
}));

function pushOut(p, x0, z0, x1, z1, r) {
  const qx = Math.max(x0, Math.min(p.x, x1)), qz = Math.max(z0, Math.min(p.z, z1));
  let dx = p.x - qx, dz = p.z - qz; const d2 = dx * dx + dz * dz;
  if (d2 >= r * r) return;
  if (d2 < 1e-8) { // centre inside box: push along shallowest axis
    const l = p.x - x0, rr = x1 - p.x, t = p.z - z0, b = z1 - p.z, m = Math.min(l, rr, t, b);
    if (m === l) p.x = x0 - r; else if (m === rr) p.x = x1 + r; else if (m === t) p.z = z0 - r; else p.z = z1 + r;
    return;
  }
  const d = Math.sqrt(d2); p.x = qx + dx / d * r; p.z = qz + dz / d * r;
}

const propsByFloor = [PROPS.filter(p => !p.floor), PROPS.filter(p => p.floor === 1)];

export function resolve(x, z, r, st, props = true, fl = 0) {
  const p = { x, z };
  for (let it = 0; it < 2; it++) {
    const cx0 = cellOf(p.x - r), cx1 = cellOf(p.x + r), cz0 = cellOf(p.z - r), cz1 = cellOf(p.z + r);
    for (let cy = cz0; cy <= cz1; cy++) for (let cx = cx0; cx <= cx1; cx++)
      if (solid(cx, cy, st, fl)) pushOut(p, cx * CELL, cy * CELL, (cx + 1) * CELL, (cy + 1) * CELL, r);
    if (props) for (const o of propsByFloor[fl]) {
      if (Math.abs(p.x - o.x) > o.w / 2 + r + 0.1 || Math.abs(p.z - o.z) > o.d / 2 + r + 0.1) continue;
      pushOut(p, o.x - o.w / 2, o.z - o.d / 2, o.x + o.w / 2, o.z + o.d / 2, r);
    }
  }
  return p;
}

export function findPath(sx, sy, gx, gy, st, fl = 0) {
  if (solid(gx, gy, st, fl)) return [];
  const prev = new Map(), key = (x, y) => y * W + x, q = [[sx, sy]]; prev.set(key(sx, sy), null);
  for (let i = 0; i < q.length; i++) {
    const [x, y] = q[i];
    if (x === gx && y === gy) break;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy, k = key(nx, ny);
      if (solid(nx, ny, st, fl) || prev.has(k)) continue;
      prev.set(k, key(x, y)); q.push([nx, ny]);
    }
  }
  if (!prev.has(key(gx, gy))) return [];
  const out = []; let k = key(gx, gy);
  while (k !== null) { out.push([k % W, Math.floor(k / W)]); k = prev.get(k); }
  return out.reverse().slice(1);
}

export function hasLOS(x1, z1, x2, z2, st, fl = 0) {
  const d = Math.hypot(x2 - x1, z2 - z1), n = Math.ceil(d / 0.7);
  for (let i = 1; i < n; i++) {
    const t = i / n;
    if (solid(cellOf(x1 + (x2 - x1) * t), cellOf(z1 + (z2 - z1) * t), st, fl)) return false;
  }
  return true;
}

export const walkCells = (() => { const a = []; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!solid(x, y, { cellar: true, gate: false }, 0)) a.push([x, y]); return a; })();
export const walkCells2 = (() => { const a = []; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!solid(x, y, {}, 1)) a.push([x, y]); return a; })();

// Randomisation spots (world coords) aligned to the old MAP footprint.
export const SPOTS = {
  masterBedroom: [[8, 8], [22, 8], [14, 14], [24, 14]],
  livingRoom:    [[38, 8], [54, 8], [42, 14], [58, 14]],
  kitchen:       [[74, 8], [90, 8], [76, 14], [90, 14]],
  hallway:       [[42, 26], [62, 28], [78, 26], [90, 28]],
  utility:       [[8, 42], [18, 42], [10, 48], [20, 48]],
  library:       [[44, 42], [58, 42], [46, 48], [58, 48]],
  garage:        [[74, 42], [90, 42], [74, 48], [90, 48]],
  cellar:        [[8, 58], [22, 62], [36, 58], [50, 62], [64, 58], [78, 62], [90, 58]],
};

// Upstairs spots (world coords) aligned to MAP2, for the optional Warded Charm pickup.
export const SPOTS_UP = {
  westWing: [[10, 8], [20, 14], [34, 8], [48, 14], [10, 42], [18, 48]],
  eastWing: [[64, 8], [74, 14], [88, 8], [62, 42], [74, 48], [88, 42]],
  attic:    [[34, 42], [48, 48], [42, 26], [62, 26]],
};

export function locName(x, z, fl = 0) {
  const cx = cellOf(x), cy = cellOf(z);
  for (const r of ROOMS[fl] || []) if (cx >= r.x0 && cx <= r.x1 && cy >= r.y0 && cy <= r.y1) return r.name;
  return fl ? 'Upstairs Hallway' : 'Hallway';
}