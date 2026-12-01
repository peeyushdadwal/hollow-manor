// HOLLOW MANOR — standalone level + furniture editor.
// Not part of the game runtime. Starts from the SAME shared/map.js data the server and game use,
// but everything (walls/doors/windows/stairs/room names) is copied into an in-memory, fully mutable
// grid (see `grid` below) so you can repaint the existing house OR build an entirely new map from
// scratch. Exports a ready-to-paste MAP/MAP2/ROOMS/WINDOWS/PROPS snippet for shared/map.js.
import * as M from '../shared/map.js';

const T = window.THREE;

// ------------------------------------------------------------ mutable grid/room/window data model
// This — not the static M.MAP/M.MAP2 import — is the single source of truth for both the Layout
// painter and the 3D Furniture view from here on, so edits in one show up immediately in the other.
const grid = {
  w: M.W, h: M.H,
  // one string-array grid per floor, same tile vocabulary as shared/map.js: '#' wall, '.' floor,
  // 'D' door, 'U' stairwell opening, 'L'/'E' special conditional gates (kept, rarely hand-painted),
  // 'W' window (new: solid like a wall for collision, but visually glazed).
  maps: [M.MAP.map(r => r.split('')), M.MAP2.map(r => r.split(''))],
  // rectangular named-room zones, per floor: {name, x0,y0,x1,y1} in CELL coordinates (inclusive).
  // Replaces shared/map.js's hand-coded locName() geometry rules with a generic, editable list.
  rooms: [[], []],
};
function seedRoomsFromLocName() {
  // Best-effort: sample the existing hand-coded locName() on a coarse grid so the starting house
  // already has sensible room labels in the editor, instead of starting blank. Approximate by design —
  // adjacent same-named cells get merged into one bounding rectangle per floor.
  for (let fl = 0; fl < 2; fl++) {
    const seen = new Map();
    for (let cy = 0; cy < grid.h; cy++) for (let cx = 0; cx < grid.w; cx++) {
      if (grid.maps[fl][cy][cx] !== '.') continue;
      const name = M.locName(M.center(cx), M.center(cy), fl);
      if (!seen.has(name)) seen.set(name, { x0: cx, y0: cy, x1: cx, y1: cy });
      else { const r = seen.get(name); r.x0 = Math.min(r.x0, cx); r.y0 = Math.min(r.y0, cy); r.x1 = Math.max(r.x1, cx); r.y1 = Math.max(r.y1, cy); }
    }
    for (const [name, r] of seen) if (!/doorway/i.test(name)) grid.rooms[fl].push({ name, ...r });
  }
}
seedRoomsFromLocName();
function chAtG(fl, cx, cy) { if (cx < 0 || cy < 0 || cx >= grid.w || cy >= grid.h) return '#'; return grid.maps[fl][cy][cx]; }
function setChG(fl, cx, cy, ch) { if (cx < 0 || cy < 0 || cx >= grid.w || cy >= grid.h) return; grid.maps[fl][cy][cx] = ch; }
function roomNameAt(fl, cx, cy) {
  for (const r of grid.rooms[fl]) if (cx >= r.x0 && cx <= r.x1 && cy >= r.y0 && cy <= r.y1) return r.name;
  return null;
}
const canvas = document.getElementById('viewport');
const renderer = new T.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
const scene = new T.Scene();
scene.background = new T.Color(0x151012);
// near/far kept tight to the map's real scale (~100 units across) — a far plane sized for a much
// bigger scene starves the depth buffer of precision at this distance and causes nearby small objects
// to lose z-fighting against farther geometry (a real bug that showed up as the player-reference figure
// rendering invisible even though it was correctly positioned and in the camera frustum).
const camera = new T.PerspectiveCamera(55, 1, 0.1, 160);
camera.position.set(M.center(12), 28, M.center(10) + 30);

const orbit = new THREE.OrbitControls(camera, renderer.domElement);
orbit.target.set(M.center(12), 0, M.center(8));
orbit.maxPolarAngle = Math.PI * 0.49;
orbit.update();

scene.add(new T.HemisphereLight(0xfff4e0, 0x3a3028, 1.35));
scene.add(new T.AmbientLight(0xffffff, 0.25));
const sun = new T.DirectionalLight(0xffe9c8, 0.85); sun.position.set(40, 60, 20); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048); sun.shadow.camera.left = -60; sun.shadow.camera.right = 60; sun.shadow.camera.top = 60; sun.shadow.camera.bottom = -60;
scene.add(sun);

// ------------------------------------------------------------ floor/grid/wall reference mesh
let floor = 0;
const floorGroup = new T.Group(); scene.add(floorGroup);
const C = M.CELL;
// W/H now track the mutable grid (which can be resized in Layout mode), not the static import.
function curW() { return grid.w; } function curH() { return grid.h; }
let W = curW(), H = curH();

function chAt(fl, cx, cy) { return chAtG(fl, cx, cy); }

function buildFloorRef(fl) {
  const g = new T.Group();
  const floorMat = new T.MeshStandardMaterial({ color: 0x4a4038, roughness: 1 });
  const wallMat = new T.MeshStandardMaterial({ color: 0x7a6a5a, roughness: .9 });
  const doorMat = new T.MeshStandardMaterial({ color: 0x9a7652, roughness: .8 });
  const specialMat = new T.MeshStandardMaterial({ color: 0xbaa05a, roughness: .8, emissive: 0x302005 });
  const windowMat = new T.MeshStandardMaterial({ color: 0x8ab8d0, roughness: .3, metalness: .1, emissive: 0x0a1a20 });
  const fl3d = new T.Mesh(new T.PlaneGeometry(W * C, H * C), floorMat);
  fl3d.rotation.x = -Math.PI / 2; fl3d.position.set(W * C / 2, -0.02, H * C / 2); fl3d.receiveShadow = true; g.add(fl3d);
  for (let cy = 0; cy < H; cy++) for (let cx = 0; cx < W; cx++) {
    const ch = chAt(fl, cx, cy);
    if (ch === '.') continue;
    const mat = ch === 'D' ? doorMat : (ch === 'U' || ch === 'S') ? specialMat : (ch === 'L' || ch === 'E') ? specialMat : ch === 'W' ? windowMat : wallMat;
    const h = (ch === 'D') ? M.WALL_H * 0.9 : (ch === 'U' || ch === 'S') ? 0.25 : (ch === 'W') ? M.WALL_H * 0.55 : M.WALL_H;
    const yOff = (ch === 'W') ? M.WALL_H * 0.22 : 0; // windows sit mid-wall, not floor-to-ceiling
    const box = new T.Mesh(new T.BoxGeometry(C * 0.98, h, C * 0.98), mat);
    box.position.set(M.center(cx), h / 2 + yOff, M.center(cy)); box.castShadow = true; box.receiveShadow = true;
    box.userData.isWall = true;
    if (ch === 'W') {
      // windows are solid for collision/placement (same as a wall), even though the visible glass pane
      // is shorter — an invisible full-height box keeps furniture-placement raycasts and the game's own
      // cell-based solid() check consistent with what the player actually can't walk through.
      const collisionBox = new T.Mesh(new T.BoxGeometry(C * 0.98, M.WALL_H, C * 0.98), new T.MeshBasicMaterial({ visible: false }));
      collisionBox.position.set(M.center(cx), M.WALL_H / 2, M.center(cy));
      collisionBox.userData.isWall = true;
      g.add(collisionBox);
    }
    g.add(box);
  }
  // thin grid lines on the floor plane for snap reference
  const gridHelper = new T.GridHelper(Math.max(W, H) * C, Math.max(W, H), 0x8a7a5a, 0x3a3230);
  gridHelper.position.set(W * C / 2, 0.01, H * C / 2); gridHelper.material.opacity = .25; gridHelper.material.transparent = true;
  g.add(gridHelper);
  return g;
}
// Floating room-name labels, so you always know which room you're looking at while placing furniture.
function makeLabelSprite(text) {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64;
  const ctx = cv.getContext('2d');
  ctx.font = 'bold 26px Georgia'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(10,8,8,.55)'; ctx.fillRect(0, 10, 256, 44);
  ctx.fillStyle = '#e8c26a'; ctx.fillText(text.toUpperCase(), 128, 32);
  const tex = new T.CanvasTexture(cv);
  const spr = new T.Sprite(new T.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  spr.scale.set(5.5, 1.4, 1); spr.renderOrder = 999;
  return spr;
}
function buildRoomLabels(fl) {
  const g = new T.Group();
  for (const r of grid.rooms[fl]) {
    const cx = (r.x0 + r.x1) / 2, cy = (r.y0 + r.y1) / 2;
    const spr = makeLabelSprite(r.name);
    spr.position.set(M.center(cx), 2.6, M.center(cy));
    g.add(spr);
  }
  return g;
}
function rebuildFloorRef() {
  floorGroup.clear();
  floorGroup.add(buildFloorRef(floor));
  floorGroup.add(buildRoomLabels(floor));
}
rebuildFloorRef();

// ------------------------------------------------------------ player reference model (scale guide)
// Matches the real game's player values (public/game.js): eye height 1.65 standing / 1.0 crouched,
// collision radius 0.4. Lets you judge furniture scale and door/corridor clearance against an actual
// human-sized reference instead of guessing.
const PLAYER_EYE = 1.65, PLAYER_H = 1.8, PLAYER_R = 0.4;
function buildPlayerRef() {
  const g = new T.Group();
  // Rendered with depthTest off and a high renderOrder: this figure is a measuring tool, not real scene
  // geometry, and it must always read clearly on top of walls/floor regardless of depth-buffer precision
  // at whatever distance it's placed — so it deliberately skips the depth test rather than competing in it.
  const mkMat = (hex, opacity = 1) => new T.MeshBasicMaterial({ color: hex, transparent: opacity < 1, opacity, depthTest: false });
  const mat = mkMat(0xff3b3b);
  const head = new T.Mesh(new T.SphereGeometry(0.19, 16, 12), mat); head.position.y = PLAYER_H - 0.19; head.renderOrder = 900; g.add(head);
  // r128's three.min.js predates CapsuleGeometry, so a rounded cylinder stands in — plenty for a scale reference.
  const torso = new T.Mesh(new T.CylinderGeometry(PLAYER_R * .85, PLAYER_R * .85, PLAYER_H - 0.9, 12), mat);
  torso.position.y = (PLAYER_H - 0.34) / 2 + 0.15; torso.renderOrder = 900; g.add(torso);
  const eyeMark = new T.Mesh(new T.RingGeometry(0.05, 0.08, 12), mkMat(0xffe08a).clone());
  eyeMark.material.side = T.DoubleSide; eyeMark.position.y = PLAYER_EYE; eyeMark.rotation.x = Math.PI / 2; eyeMark.renderOrder = 901; g.add(eyeMark);
  const footprint = new T.Mesh(new T.RingGeometry(PLAYER_R - 0.03, PLAYER_R, 20), mkMat(0xff3b3b, .7));
  footprint.material.side = T.DoubleSide; footprint.rotation.x = -Math.PI / 2; footprint.position.y = 0.015; footprint.renderOrder = 899; g.add(footprint);
  // a thin vertical beacon from head to ceiling so the figure is unmistakable to find even from far away or top-down.
  const beacon = new T.Mesh(new T.CylinderGeometry(0.025, 0.025, M.WALL_H, 6), mkMat(0xff3b3b, .55));
  beacon.position.y = M.WALL_H / 2; beacon.renderOrder = 898; g.add(beacon);
  g.userData.isPlayerRef = true;
  return g;
}
let playerRef = null, playerRefOn = false, draggingPlayerRef = false;
function togglePlayerRef(on) {
  playerRefOn = on;
  if (on && !playerRef) { playerRef = buildPlayerRef(); playerRef.position.set(M.center(12), 0, M.center(7)); scene.add(playerRef); }
  if (playerRef) playerRef.visible = on;
}

// ------------------------------------------------------------ WASD movement
// Two uses for the same keys, active in different contexts so they never conflict:
//  1) Player reference figure shown + not in Eye view → WASD walks the figure across the floor
//     (a ground-based speed, for checking real walking clearance through doors/corridors).
//  2) Eye view (FPV) active → WASD flies the camera itself (with mouse-look already wired up),
//     since there's no separate "figure" to move — the camera IS the player in that mode.
const movKeys = { w: false, a: false, s: false, d: false, W: false, A: false, S: false, D: false };
function clearMovKeys() { for (const k in movKeys) movKeys[k] = false; }
window.addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return;
  if (e.key in movKeys) movKeys[e.key] = true;
});
window.addEventListener('keyup', e => {
  if (e.key in movKeys) movKeys[e.key] = false;
});
// Safety net for the actual bug: if the window/tab loses focus while a key is held down (alt-tab,
// a native confirm()/file-picker dialog opening, clicking outside the page), the browser never sends
// a matching keyup, so that key would stay stuck "on" in movKeys forever and the player/camera would
// drift in that direction continuously. Clearing all keys on blur (and when the tab is hidden) means
// movement always stops the moment focus leaves, instead of only resuming to normal on the next keyup.
window.addEventListener('blur', clearMovKeys);
document.addEventListener('visibilitychange', () => { if (document.hidden) clearMovKeys(); });
const WALK_SPEED = 4.5; // units/sec, matches a brisk human walk at this map's scale
let lastMovTick = performance.now();
function applyWasdMovement() {
  const now = performance.now();
  const dt = Math.min(0.1, (now - lastMovTick) / 1000);
  lastMovTick = now;
  const fwd = (movKeys.w || movKeys.W ? 1 : 0) - (movKeys.s || movKeys.S ? 1 : 0);
  const strafe = (movKeys.d || movKeys.D ? 1 : 0) - (movKeys.a || movKeys.A ? 1 : 0);
  if (!fwd && !strafe) return;

  if (fpvOn && playerRef) {
    // fly the eye-view camera, relative to current look direction (yaw only, so it stays level)
    const sinY = Math.sin(fpvYaw), cosY = Math.cos(fpvYaw);
    const dx = (sinY * fwd + cosY * strafe) * WALK_SPEED * dt;
    const dz = (cosY * fwd - sinY * strafe) * WALK_SPEED * dt;
    playerRef.position.x += dx; playerRef.position.z += dz;
    camera.position.x = playerRef.position.x; camera.position.z = playerRef.position.z;
    return;
  }
  if (playerRefOn && playerRef && !draggingPlayerRef) {
    // walk the reference figure using the orbit camera's current facing, so W always means
    // "away from camera" the way it would in the actual game
    const camDir = new T.Vector3(); camera.getWorldDirection(camDir); camDir.y = 0; camDir.normalize();
    const right = new T.Vector3().crossVectors(camDir, new T.Vector3(0, 1, 0)).normalize();
    const dx = (camDir.x * fwd + right.x * strafe) * WALK_SPEED * dt;
    const dz = (camDir.z * fwd + right.z * strafe) * WALK_SPEED * dt;
    const nx = playerRef.position.x + dx, nz = playerRef.position.z + dz;
    // keep the figure within the current floor's footprint, like the player would be clamped in-game
    if (nx > 0 && nx < W * C) playerRef.position.x = nx;
    if (nz > 0 && nz < H * C) playerRef.position.z = nz;
  }
}

// a big invisible plane at y=0 used for raycasting "where on the floor did the user click"
// Bounded exactly to the real floor footprint (not an infinite plane) so a click can never resolve to a
// point beyond the map, and sits fractionally above y=0 so it's checked ahead of the floor mesh itself.
const pickPlane = new T.Mesh(new T.PlaneGeometry(W * C, H * C), new T.MeshBasicMaterial({ visible: false }));
pickPlane.rotation.x = -Math.PI / 2; pickPlane.position.set(W * C / 2, 0.001, H * C / 2); scene.add(pickPlane);

function resize() {
  const r = document.getElementById('centerwrap').getBoundingClientRect();
  renderer.setSize(r.width, r.height, false);
  camera.aspect = r.width / r.height; camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize); resize();

// ------------------------------------------------------------ furniture library
// Built-in procedural placeholders (match the game's own buildProp shapes), so you can block out
// a room instantly before swapping in real .glb models later. Custom .glb files you drop in appear
// alongside them automatically.
const BUILTIN = [
  { k: 'bed', icon: '🛏️', w: 2.2, d: 3.8, h: 0.7 },
  { k: 'wardrobe', icon: '🚪', w: 3.2, d: 1.2, h: 2.9 },
  { k: 'stand', icon: '🕯️', w: 1, d: 1, h: 0.6 },
  { k: 'shelf', icon: '📚', w: 6, d: 1, h: 2.8 },
  { k: 'table', icon: '🍽️', w: 4, d: 2.2, h: 0.9 },
  { k: 'sofa', icon: '🛋️', w: 1.6, d: 3, h: 0.8 },
  { k: 'piano', icon: '🎹', w: 2, d: 3, h: 1.3 },
  { k: 'crib', icon: '👶', w: 1.6, d: 2.4, h: 1 },
  { k: 'chest', icon: '📦', w: 2, d: 1, h: 0.7 },
  { k: 'tub', icon: '🛁', w: 2, d: 3.4, h: 0.8 },
  { k: 'clock', icon: '🕰️', w: 1.2, d: 1, h: 3 },
  { k: 'console', icon: '🗄️', w: 3, d: 0.8, h: 0.9 },
  { k: 'crate', icon: '▧', w: 2, d: 2, h: 1.4 },
  { k: 'barrel', icon: '🛢️', w: 1.2, d: 1.2, h: 1.1 },
  { k: 'mirror', icon: '🪞', w: 1.4, d: 0.3, h: 2.2 },
];
const library = []; // { id, kind:'builtin'|'glb', k?, name, file?, url?, defaultSize:{w,d,h} }
let toolIdx = -1; // selected library item to place on next floor click

function woodColor() { return 0x4a3222; }
function buildBuiltinMesh(k, w, d, h) {
  const wood = new T.MeshStandardMaterial({ color: woodColor(), roughness: .7 });
  const dark = new T.MeshStandardMaterial({ color: 0x1f1511, roughness: .9 });
  const cloth = new T.MeshStandardMaterial({ color: 0x5a2a2e, roughness: 1 });
  const pale = new T.MeshStandardMaterial({ color: 0x8d8577, roughness: 1 });
  const g = new T.Group();
  const box = (bw, bh, bd, mat, x = 0, y = 0, z = 0) => { const m = new T.Mesh(new T.BoxGeometry(bw, bh, bd), mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; return m; };
  switch (k) {
    case 'bed': g.add(box(w, .35, d, wood, 0, .3), box(w - .15, .28, d - .2, pale, 0, .6), box(w, 1.1, .15, wood, 0, .75, -d / 2)); break;
    case 'wardrobe': g.add(box(w, h, d, wood, 0, h / 2)); break;
    case 'stand': g.add(box(w, h, d, wood, 0, h / 2)); break;
    case 'shelf': g.add(box(w, h, d, wood, 0, h / 2)); break;
    case 'table': g.add(box(w, .1, d, wood, 0, h)); for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(box(.12, h, .12, wood, sx * (w / 2 - .15), h / 2, sz * (d / 2 - .15))); break;
    case 'sofa': g.add(box(w, .45, d, cloth, 0, .3), box(.35, .7, d, cloth, -w / 2 + .17, .6)); break;
    case 'piano': g.add(box(w, 1, d, dark, 0, .9)); break;
    case 'crib': g.add(box(w, .08, d, wood, 0, .5), box(.06, 1, d, wood, -w / 2 + .03, .8), box(.06, 1, d, wood, w / 2 - .03, .8)); break;
    case 'chest': g.add(box(w, h * .7, d, wood, 0, h * .35)); break;
    case 'tub': g.add(box(w, h, d, pale, 0, h / 2)); break;
    case 'clock': g.add(box(w, h, d, wood, 0, h / 2)); break;
    case 'console': g.add(box(w, .08, d, wood, 0, h)); break;
    case 'crate': g.add(box(w, h, d, new T.MeshStandardMaterial({ color: 0x5a4128, roughness: .9 }), 0, h / 2)); break;
    case 'barrel': { const c = new T.Mesh(new T.CylinderGeometry(.55, .5, h, 14), new T.MeshStandardMaterial({ color: 0x4a3320 })); c.position.y = h / 2; c.castShadow = c.receiveShadow = true; g.add(c); break; }
    case 'mirror': g.add(box(w, h, d, new T.MeshStandardMaterial({ color: 0xaad0e8, metalness: .6, roughness: .2 }), 0, h / 2)); break;
    default: g.add(box(w, h, d, wood, 0, h / 2));
  }
  return g;
}

function renderLibrary() {
  const grid = document.getElementById('libgrid');
  grid.innerHTML = '';
  library.forEach((item, i) => {
    const el = document.createElement('div');
    el.className = 'libitem' + (toolIdx === i ? ' selected-tool' : '');
    el.innerHTML = `<div class="thumb">${item.icon || '🧩'}</div>${item.name}`;
    el.title = 'Click, then click the floor to place. Drag onto the floor also works.';
    el.draggable = true;
    el.onclick = () => { toolIdx = (toolIdx === i) ? -1 : i; renderLibrary(); };
    el.ondragstart = e => { e.dataTransfer.setData('text/plain', String(i)); };
    grid.appendChild(el);
  });
}
BUILTIN.forEach(b => library.push({ id: 'builtin:' + b.k, kind: 'builtin', k: b.k, name: b.k, icon: b.icon, defaultSize: { w: b.w, d: b.d, h: b.h } }));
renderLibrary();

// .glb drag & drop import into the library
const dropzone = document.getElementById('dropzone');
['dragenter', 'dragover'].forEach(ev => dropzone.addEventListener(ev, e => { e.preventDefault(); dropzone.classList.add('drag'); }));
['dragleave', 'drop'].forEach(ev => dropzone.addEventListener(ev, e => { e.preventDefault(); dropzone.classList.remove('drag'); }));
dropzone.addEventListener('drop', e => {
  e.preventDefault();
  for (const f of e.dataTransfer.files) if (f.name.toLowerCase().endsWith('.glb') || f.name.toLowerCase().endsWith('.gltf')) importGlb(f);
});
dropzone.addEventListener('click', () => { const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.glb,.gltf'; inp.multiple = true; inp.onchange = () => { for (const f of inp.files) importGlb(f); }; inp.click(); });

const gltfLoader = new THREE.GLTFLoader();
function importGlb(file) {
  const url = URL.createObjectURL(file);
  // If a placeholder (or any earlier entry) for this exact filename already exists — most often from
  // restoring a save that referenced custom models not loaded into this browser session — relink it
  // to the freshly-dropped file instead of creating a duplicate library entry. Every placed object
  // using that library id then gets its real model rebuilt in place, keeping its saved position,
  // rotation and scale untouched.
  const existing = library.find(l => l.kind === 'glb' && l.file === file.name);
  gltfLoader.load(url, gltf => {
    const box = new T.Box3().setFromObject(gltf.scene);
    const size = box.getSize(new T.Vector3());
    if (existing) {
      existing.url = url;
      if (!existing.defaultSize || existing.defaultSize.w === 1 && existing.defaultSize.d === 1 && existing.defaultSize.h === 1) {
        existing.defaultSize = { w: +size.x.toFixed(2) || 1, d: +size.z.toFixed(2) || 1, h: +size.y.toFixed(2) || 1 };
      }
      let rebuilt = 0;
      for (const rec of placed) {
        if (rec.libId !== existing.id) continue;
        scene.remove(rec.mesh);
        rec.mesh = meshFor(existing, rec.w, rec.d, rec.h);
        rec.mesh.position.set(rec.x, rec.y || 0, rec.z); rec.mesh.rotation.y = rec.rotY;
        rec.mesh.visible = rec.floor === floor;
        scene.add(rec.mesh);
        if (selected === rec) gizmo.attach(rec.mesh);
        rebuilt++;
      }
      renderLibrary(); renderObjList();
      flash(`Relinked "${file.name}" — restored the real model on ${rebuilt} placed object${rebuilt === 1 ? '' : 's'}.`);
      return;
    }
    library.push({ id: 'glb:' + file.name + ':' + Date.now(), kind: 'glb', name: file.name.replace(/\.(glb|gltf)$/i, ''), icon: '🧱', url, file: file.name, defaultSize: { w: +size.x.toFixed(2) || 1, d: +size.z.toFixed(2) || 1, h: +size.y.toFixed(2) || 1 } });
    renderLibrary();
    flash(`Added "${file.name}" to your library — click it, then click the floor to place.`);
  }, undefined, err => { flash('Could not load ' + file.name + ' (' + (err?.message || 'invalid glb') + ')', true); });
}

// ------------------------------------------------------------ placed objects + history
let placed = []; // { uid, libId, floor, x, z, rotY, w, d, h, mesh }
let selected = null;
let uidSeq = 1;
const history = [];
// Call this BEFORE a mutation (placing/moving/deleting), so it snapshots the state to return TO on undo.
function snapshotBeforeChange() { history.push(JSON.stringify(placed.map(p => ({ uid: p.uid, libId: p.libId, floor: p.floor, x: p.x, y: p.y || 0, z: p.z, rotY: p.rotY, w: p.w, d: p.d, h: p.h })))); if (history.length > 60) history.shift(); }
function undo() {
  if (!history.length) { flash('Nothing to undo.'); return; }
  const snap = JSON.parse(history.pop());
  for (const p of placed) scene.remove(p.mesh);
  placed = [];
  for (const s of snap) addPlaced(s.libId, s.floor, s.x, s.z, s.rotY, s.w, s.d, s.h, s.uid, false, s.y || 0);
  select(null); renderObjList(); flash('Undid last change.');
}

// A stand-in box used whenever a .glb's real file isn't loaded into this browser session (e.g. right
// after importing a save — custom model binaries can't be embedded in JSON/localStorage, only their
// filename). Keeps the object's position/scale/rotation/floor fully intact and editable, and still
// exports referencing the real model filename — only the on-screen look is a placeholder, dropping the
// same .glb back onto the library slot swaps the placeholder for the real model (see relinkGlb below).
function buildGlbPlaceholder(libItem, w, d, h) {
  const g = new T.Group();
  const geo = new T.BoxGeometry(Math.max(0.05, w), Math.max(0.05, h), Math.max(0.05, d));
  const mat = new T.MeshStandardMaterial({ color: 0x7a5a9a, wireframe: false, transparent: true, opacity: 0.55 });
  const box = new T.Mesh(geo, mat);
  box.position.y = Math.max(0.05, h) / 2;
  box.castShadow = box.receiveShadow = true;
  const edges = new T.LineSegments(new T.EdgesGeometry(geo), new T.LineBasicMaterial({ color: 0xcdb0ff }));
  edges.position.copy(box.position);
  g.add(box, edges);
  g.userData.isGlbPlaceholder = true;
  g.userData.missingFile = libItem.file || libItem.name;
  return g;
}

function meshFor(libItem, w, d, h) {
  if (libItem.kind === 'builtin') return buildBuiltinMesh(libItem.k, w, d, h);
  if (!libItem.url) return buildGlbPlaceholder(libItem, w, d, h); // real file not loaded this session — see above
  const g = new T.Group();
  gltfLoader.load(libItem.url, gltf => {
    const model = gltf.scene;
    const box = new T.Box3().setFromObject(model);
    const size = box.getSize(new T.Vector3()); const center = box.getCenter(new T.Vector3());
    model.position.x -= center.x; model.position.z -= center.z; model.position.y -= box.min.y;
    const sx = size.x > 0.001 ? w / size.x : 1, sz = size.z > 0.001 ? d / size.z : 1, sy = size.y > 0.001 ? h / size.y : 1;
    model.scale.set(sx, sy, sz);
    model.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } });
    g.add(model);
  });
  return g;
}

function addPlaced(libId, fl, x, z, rotY, w, d, h, uid, record = true, y = 0) {
  const libItem = library.find(l => l.id === libId);
  if (!libItem) return null;
  if (record) snapshotBeforeChange();
  const mesh = meshFor(libItem, w, d, h);
  mesh.position.set(x, y || 0, z); mesh.rotation.y = rotY || 0;
  mesh.visible = fl === floor;
  scene.add(mesh);
  const rec = { uid: uid || uidSeq++, libId, floor: fl, x, y: y || 0, z, rotY: rotY || 0, w, d, h, mesh };
  placed.push(rec);
  renderObjList();
  return rec;
}

// ------------------------------------------------------------ gizmo (move/rotate/scale)
const gizmo = new THREE.TransformControls(camera, renderer.domElement);
gizmo.setMode('translate'); gizmo.setSpace('world'); gizmo.setSize(1.3);
scene.add(gizmo);
gizmo.addEventListener('mouseDown', () => { orbit.enabled = false; if (!draggingPlayerRef) snapshotBeforeChange(); });
gizmo.addEventListener('mouseUp', () => {
  orbit.enabled = true;
  if (draggingPlayerRef) {
    playerRef.position.y = 0; // the figure's own child meshes already carry their height offsets
    if (snapOn) { playerRef.position.x = Math.round(playerRef.position.x * 2) / 2; playerRef.position.z = Math.round(playerRef.position.z * 2) / 2; }
    draggingPlayerRef = false; gizmo.detach();
    return;
  }
  snapSelectedToGrid(); syncRecordFromMesh(selected); renderObjList(); updateInspector();
});
gizmo.addEventListener('objectChange', () => { if (selected) updateInspectorLive(); });

let snapOn = true;
let uniformScale = false;
// Snap increment in world units for X/Z/Y, selectable from the toolbar (quarter-cell by default).
// 1 = whole cell, 0.5 = half cell, 0.25 = quarter cell (old fixed behavior), 0.1 = fine 1/10 unit.
let snapSize = 0.25;
const snapSizeSel = document.getElementById('snap-size');
if (snapSizeSel) {
  snapSizeSel.value = String(snapSize);
  snapSizeSel.addEventListener('change', () => {
    snapSize = parseFloat(snapSizeSel.value) || 0.25;
    flash(`Snap increment set to ${snapSize} unit${snapSize === 1 ? '' : 's'}.`);
  });
}
function snapVal(v, size) { return Math.round(v / size) / (1 / size); }
// Snap-to-nearby-object: while dragging, if another placed item on this floor has an X or Z within
// half a snap-step, pull to align with it (simple edge/center alignment, not full edge-detection).
function snapToNeighbors(mesh) {
  if (!selected) return;
  const near = 0.18; // world units within which we consider two objects "aligned"
  for (const p of placed) {
    if (p === selected || p.floor !== floor) continue;
    if (Math.abs(mesh.position.x - p.x) < near) mesh.position.x = p.x;
    if (Math.abs(mesh.position.z - p.z) < near) mesh.position.z = p.z;
  }
}
function snapSelectedToGrid() {
  if (!selected) return;
  if (gizmo.getMode() === 'translate') {
    if (snapOn) {
      selected.mesh.position.x = snapVal(selected.mesh.position.x, snapSize);
      selected.mesh.position.z = snapVal(selected.mesh.position.z, snapSize);
      selected.mesh.position.y = snapVal(selected.mesh.position.y, snapSize);
    }
    snapToNeighbors(selected.mesh);
  } else if (gizmo.getMode() === 'rotate') {
    if (!snapOn) return;
    const step = Math.PI / 12; // 15°
    selected.mesh.rotation.y = Math.round(selected.mesh.rotation.y / step) * step;
  }
}
function syncRecordFromMesh(rec) {
  if (!rec) return;
  rec.x = rec.mesh.position.x; rec.y = rec.mesh.position.y; rec.z = rec.mesh.position.z; rec.rotY = rec.mesh.rotation.y;
  const s = rec.mesh.scale;
  if (uniformScale && gizmo.getMode() === 'scale') {
    // use whichever axis moved furthest from 1 as the uniform factor, so dragging any single handle scales all three
    const factors = [s.x, s.y, s.z];
    const factor = factors.reduce((a, b) => Math.abs(b - 1) > Math.abs(a - 1) ? b : a, 1);
    rec.w = +(rec.w * factor).toFixed(3); rec.d = +(rec.d * factor).toFixed(3); rec.h = +(rec.h * factor).toFixed(3);
  } else {
    rec.w = +(rec.w * s.x).toFixed(3); rec.d = +(rec.d * s.z).toFixed(3); rec.h = +(rec.h * s.y).toFixed(3);
  }
  rec.mesh.scale.set(1, 1, 1);
  // rebuild mesh at the new baked size so future scale drags are relative, not compounding
  const libItem = library.find(l => l.id === rec.libId);
  scene.remove(rec.mesh);
  rec.mesh = meshFor(libItem, rec.w, rec.d, rec.h);
  rec.mesh.position.set(rec.x, rec.y, rec.z); rec.mesh.rotation.y = rec.rotY;
  rec.mesh.visible = rec.floor === floor;
  scene.add(rec.mesh);
  gizmo.attach(rec.mesh);
}

function select(rec) {
  selected = rec;
  if (rec) gizmo.attach(rec.mesh); else gizmo.detach();
  renderObjList(); updateInspector();
}

// ------------------------------------------------------------ raycasting / click-to-place / click-to-select
const ray = new T.Raycaster(); const mouseNdc = new T.Vector2();
let dragStart = null;
renderer.domElement.addEventListener('pointerdown', e => { dragStart = { x: e.clientX, y: e.clientY, t: performance.now() }; });
renderer.domElement.addEventListener('pointerup', e => {
  if (!dragStart) return;
  const moved = Math.hypot(e.clientX - dragStart.x, e.clientY - dragStart.y);
  dragStart = null;
  if (moved > 6) return; // treat as orbit/pan drag, not a click
  if (gizmo.dragging) return;
  const rect = renderer.domElement.getBoundingClientRect();
  mouseNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  mouseNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  ray.setFromCamera(mouseNdc, camera);

  if (toolIdx >= 0) { // placement mode: click floor to drop the selected library item
    // Raycast against the real floor + walls TOGETHER and take whichever is closest to the camera,
    // so the object lands exactly on the surface you're actually looking at (not a point hidden behind
    // a wall that an unoccluded infinite ground-plane raycast would otherwise return).
    const wallMeshes = floorGroup.children.flatMap(g => g.children ? g.children.filter(c => c.userData.isWall) : []);
    const candidates = ray.intersectObjects([pickPlane, ...wallMeshes], false);
    candidates.sort((a, b) => a.distance - b.distance);
    const hit = candidates[0];
    if (window.__EDITOR_DEBUG) console.log('placement raycast hit:', hit ? hit.point : null);
    if (hit) {
      const libItem = library[toolIdx];
      let { x, z } = hit.point; // walls are vertical boxes, so x/z from the hit point is already the correct footprint position
      if (snapOn) { x = snapVal(x, snapSize); z = snapVal(z, snapSize); }
      const rec = addPlaced(libItem.id, floor, x, z, 0, libItem.defaultSize.w, libItem.defaultSize.d, libItem.defaultSize.h);
      select(rec);
      flash(`Placed "${libItem.name}". Drag the gizmo to fine-tune, or click another floor spot to place another.`);
    }
    return;
  }
  // player reference figure: click it to grab it with the move gizmo, like any other object
  if (playerRefOn && playerRef && playerRef.visible) {
    const prHit = ray.intersectObject(playerRef, true)[0];
    if (prHit) { select(null); gizmo.attach(playerRef); gizmo.setMode('translate'); draggingPlayerRef = true; return; }
  }
  // selection mode: click an existing object
  const meshes = placed.filter(p => p.floor === floor).map(p => p.mesh);
  const hits = ray.intersectObjects(meshes, true);
  if (hits.length) {
    let o = hits[0].object; while (o.parent && !placed.find(p => p.mesh === o)) o = o.parent;
    const rec = placed.find(p => p.mesh === o);
    select(rec || null);
  } else select(null);
});

// ------------------------------------------------------------ inspector (right panel)
function updateInspector() {
  const box = document.getElementById('inspector');
  if (!selected) { box.innerHTML = '<div style="color:var(--dim);font-size:12px;padding:10px 0;">Nothing selected.<br>Click an object in the 3D view or the list below.</div>'; return; }
  const r = selected;
  const libItem = library.find(l => l.id === r.libId);
  const isPlaceholder = !!(r.mesh?.userData?.isGlbPlaceholder);
  const placeholderNotice = isPlaceholder
    ? `<div style="font-size:11px;color:#cdb0ff;background:rgba(124,90,154,.18);border:1px solid rgba(205,176,255,.35);border-radius:5px;padding:5px 7px;margin-bottom:6px;">⧉ Placeholder box — drop <b>${libItem?.file || 'the original .glb'}</b> onto the library again to restore the real model. Position/rotation/scale are preserved, and exports already reference the real file.</div>`
    : '';
  box.innerHTML = `
    <div class="row"><label>Name</label><div style="flex:1;font-size:12px;">${libItem?.name || r.libId}</div></div>
    ${placeholderNotice}
    <div class="row"><label>X</label><input id="ix" type="number" step="0.1" value="${r.x.toFixed(2)}"></div>
    <div class="row"><label>Z</label><input id="iz" type="number" step="0.1" value="${r.z.toFixed(2)}"></div>
    <div class="row"><label>Y (height, +/-)</label><input id="iy" type="number" step="0.1" value="${(r.y || 0).toFixed(2)}"></div>
    <div class="row"><label>Rot°</label><input id="ir" type="number" step="5" value="${(r.rotY * 180 / Math.PI).toFixed(0)}"></div>
    <div class="row"><label>W</label><input id="iw" type="number" step="0.1" value="${r.w.toFixed(2)}"></div>
    <div class="row"><label>D</label><input id="id" type="number" step="0.1" value="${r.d.toFixed(2)}"></div>
    <div class="row"><label>H</label><input id="ih" type="number" step="0.1" value="${r.h.toFixed(2)}"></div>
    <label style="display:flex;align-items:center;gap:6px;font-size:11.5px;color:var(--dim);margin:4px 0 2px;">
      <input type="checkbox" id="iuniform" ${uniformScale ? 'checked' : ''}> Uniform scale (keep W/D/H proportions)
    </label>
    <button class="danger" id="btn-del-sel" style="width:100%;margin-top:8px;">🗑 Delete object</button>
  `;
  document.getElementById('iuniform').addEventListener('change', e => {
    uniformScale = e.target.checked;
    document.getElementById('btn-uniform').classList.toggle('active', uniformScale);
    flash(uniformScale ? 'Uniform scale ON — W/D/H stay proportional.' : 'Uniform scale OFF.');
  });
  const applyField = (changedId) => {
    snapshotBeforeChange();
    r.x = +document.getElementById('ix').value; r.z = +document.getElementById('iz').value;
    r.y = +document.getElementById('iy').value || 0;
    r.rotY = (+document.getElementById('ir').value) * Math.PI / 180;
    let nw = Math.max(0.05, +document.getElementById('iw').value), nd = Math.max(0.05, +document.getElementById('id').value), nh = Math.max(0.05, +document.getElementById('ih').value);
    if (uniformScale && (changedId === 'iw' || changedId === 'id' || changedId === 'ih')) {
      const ratio = changedId === 'iw' ? nw / r.w : changedId === 'id' ? nd / r.d : nh / r.h;
      nw = +(r.w * ratio).toFixed(3); nd = +(r.d * ratio).toFixed(3); nh = +(r.h * ratio).toFixed(3);
    }
    r.w = nw; r.d = nd; r.h = nh;
    const libItem = library.find(l => l.id === r.libId);
    scene.remove(r.mesh); r.mesh = meshFor(libItem, r.w, r.d, r.h);
    r.mesh.position.set(r.x, r.y, r.z); r.mesh.rotation.y = r.rotY; r.mesh.visible = r.floor === floor;
    scene.add(r.mesh); gizmo.attach(r.mesh);
    renderObjList(); updateInspector();
  };
  ['ix', 'iz', 'iy', 'ir', 'iw', 'id', 'ih'].forEach(id => document.getElementById(id).addEventListener('change', () => applyField(id)));
  document.getElementById('btn-del-sel').onclick = deleteSelected;
}
function updateInspectorLive() { // during live drag, just reflect position/rotation without rebuilding mesh
  if (!selected) return;
  const ix = document.getElementById('ix'), iz = document.getElementById('iz'), iy = document.getElementById('iy'), ir = document.getElementById('ir');
  if (ix) ix.value = selected.mesh.position.x.toFixed(2);
  if (iz) iz.value = selected.mesh.position.z.toFixed(2);
  if (iy) iy.value = selected.mesh.position.y.toFixed(2);
  if (ir) ir.value = (selected.mesh.rotation.y * 180 / Math.PI).toFixed(0);
}
function deleteSelected() {
  if (!selected) return;
  snapshotBeforeChange();
  scene.remove(selected.mesh);
  placed = placed.filter(p => p !== selected);
  gizmo.detach(); selected = null;
  renderObjList(); updateInspector();
  flash('Object deleted.');
}

// ------------------------------------------------------------ object list (bottom bar)
function renderObjList() {
  const box = document.getElementById('objlist');
  const onThis = placed.filter(p => p.floor === floor);
  box.innerHTML = `<div style="font-size:11px;color:var(--dim);padding:4px 8px;">${onThis.length} object${onThis.length === 1 ? '' : 's'} on this floor (${placed.length} total)</div>`;
  for (const p of onThis) {
    const el = document.createElement('div');
    el.className = 'objrow' + (selected === p ? ' sel' : '');
    const libItem = library.find(l => l.id === p.libId);
    const nm = libItem?.name || p.libId;
    const isPlaceholder = !!(p.mesh?.userData?.isGlbPlaceholder);
    const placeholderTag = isPlaceholder ? `<span title="Model file not loaded this session — drop ${libItem?.file || ''} back onto the library to restore it" style="color:#cdb0ff;">⧉</span>` : '';
    el.innerHTML = `<span>${libItem?.icon || '🧩'}</span><span class="nm">${nm}${placeholderTag}</span><span class="del">✕</span>`;
    el.onclick = e => { if (e.target.classList.contains('del')) { select(p); deleteSelected(); } else select(p); };
    box.appendChild(el);
  }
}

// ------------------------------------------------------------ floor switch
document.getElementById('fl0').onclick = () => setFloor(0);
document.getElementById('fl1').onclick = () => setFloor(1);
function setFloor(fl) {
  floor = fl;
  document.getElementById('fl0').classList.toggle('active', fl === 0);
  document.getElementById('fl1').classList.toggle('active', fl === 1);
  rebuildFloorRef();
  for (const p of placed) p.mesh.visible = p.floor === floor;
  if (selected && selected.floor !== floor) select(null);
  if (playerRef) playerRef.position.y = 0; // player ref is a loose scale tool, not tied to one floor's data — just follow the viewed floor's ground
  renderObjList();
  if (window.__layoutRedraw) window.__layoutRedraw();
}

// ------------------------------------------------------------ tool switch (move/rotate/scale)
function setMode(mode) {
  gizmo.setMode(mode);
  document.querySelectorAll('#toolbar .toolbtn').forEach(b => b.classList.remove('active'));
  const btnId = mode === 'translate' ? 'tool-select' : mode === 'rotate' ? 'tool-rotate' : 'tool-scale';
  document.getElementById(btnId).classList.add('active');
}
document.getElementById('tool-select').onclick = () => setMode('translate');
document.getElementById('tool-rotate').onclick = () => setMode('rotate');
document.getElementById('tool-scale').onclick = () => setMode('scale');
document.getElementById('btn-grid').onclick = e => { snapOn = !snapOn; e.target.classList.toggle('active', snapOn); flash(snapOn ? 'Grid snap ON' : 'Grid snap OFF'); };
document.getElementById('btn-uniform').onclick = e => { uniformScale = !uniformScale; e.target.classList.toggle('active', uniformScale); flash(uniformScale ? 'Uniform scale ON — any scale handle resizes W/D/H together.' : 'Uniform scale OFF.'); updateInspector(); };
document.getElementById('btn-undo').onclick = undo;
document.getElementById('btn-playerref').onclick = e => { togglePlayerRef(!playerRefOn); e.target.classList.toggle('active', playerRefOn); flash(playerRefOn ? 'Player reference figure shown — click it to drag it around for a scale check.' : 'Player reference hidden.'); };

let fpvOn = false, fpvSavedCam = null;
function setFpv(on) {
  if (on && (!playerRefOn || !playerRef)) { flash('Turn on the Player reference figure first (P) so there’s a spot to preview from.', true); return; }
  fpvOn = on;
  document.getElementById('btn-fpv').classList.toggle('active', on);
  orbit.enabled = !on;
  document.getElementById('crumbs').textContent = on ? 'Eye-height preview · standing where the player figure is · press Eye view again to return to orbit' : 'Perspective view · drag empty space to orbit';
  if (on) {
    fpvSavedCam = { pos: camera.position.clone(), target: orbit.target.clone() };
    const p = playerRef.position;
    camera.position.set(p.x, PLAYER_EYE, p.z);
    camera.lookAt(p.x, PLAYER_EYE, p.z - 1);
  } else if (fpvSavedCam) {
    camera.position.copy(fpvSavedCam.pos); orbit.target.copy(fpvSavedCam.target); orbit.update();
  }
}
document.getElementById('btn-fpv').onclick = () => setFpv(!fpvOn);

// simple mouse-look while in eye-height preview (orbit controls are disabled during fpv)
let fpvYaw = 0, fpvPitch = 0, fpvLook = false;
renderer.domElement.addEventListener('pointerdown', e => { if (fpvOn) fpvLook = true; });
window.addEventListener('pointerup', () => { fpvLook = false; });
window.addEventListener('pointermove', e => {
  if (!fpvOn || !fpvLook) return;
  fpvYaw -= e.movementX * 0.0035; fpvPitch = Math.max(-1.3, Math.min(1.3, fpvPitch - e.movementY * 0.0035));
  const p = playerRef.position;
  const dir = new T.Vector3(Math.sin(fpvYaw) * Math.cos(fpvPitch), Math.sin(fpvPitch), Math.cos(fpvYaw) * Math.cos(fpvPitch));
  camera.lookAt(p.x + dir.x, PLAYER_EYE + dir.y, p.z + dir.z);
});

window.addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return;
  if (e.key === 'v' || e.key === 'V') setMode('translate');
  if (e.key === 'r' || e.key === 'R') setMode('rotate');
  if (e.key === 's' || e.key === 'S') setMode('scale');
  if (e.key === 'g' || e.key === 'G') document.getElementById('btn-grid').click();
  if (e.key === 'u' || e.key === 'U') document.getElementById('btn-uniform').click();
  if (e.key === 'p' || e.key === 'P') document.getElementById('btn-playerref').click();
  if (e.key === 'f' || e.key === 'F') document.getElementById('btn-fpv').click();
  if (e.key === 'Delete' || e.key === 'Backspace') { if (selected) deleteSelected(); }
  if (e.key === 'Escape') { toolIdx = -1; renderLibrary(); select(null); }
  if ((e.ctrlKey || e.metaKey) && e.key === 'z') { e.preventDefault(); undo(); }
});

// ------------------------------------------------------------ export
function flash(msg, isErr) {
  const el = document.getElementById('statusmsg');
  el.textContent = msg; el.style.borderColor = isErr ? '#e08a8a' : 'var(--accent)'; el.style.color = isErr ? '#e08a8a' : 'var(--accent)';
  el.classList.add('show'); clearTimeout(flash._t); flash._t = setTimeout(() => el.classList.remove('show'), 3200);
}
document.getElementById('btn-export').onclick = () => {
  const propLines = placed.map(p => {
    const libItem = library.find(l => l.id === p.libId);
    const yPart = (p.y && Math.abs(p.y) > 0.001) ? `, y: ${+p.y.toFixed(3)}` : '';
    const base = `{ x: ${+p.x.toFixed(2)}, z: ${+p.z.toFixed(2)}${yPart}, w: ${+p.w.toFixed(2)}, d: ${+p.d.toFixed(2)}, h: ${+p.h.toFixed(2)}, floor: ${p.floor}`;
    const rot = Math.abs(p.rotY) > 0.001 ? `, rotY: ${+p.rotY.toFixed(3)}` : '';
    if (libItem && libItem.kind === 'glb') return `  ${base}, model: '${libItem.file}'${rot} },`;
    return `  { k: '${libItem ? libItem.k : 'crate'}'${base.slice(1)}${rot} },`;
  });
  const mapLines = (arr) => arr.map(row => `  '${row.join('')}',`).join('\n');
  const roomLines = (fl) => grid.rooms[fl].map(r => `    { name: ${JSON.stringify(r.name)}, x0: ${r.x0}, y0: ${r.y0}, x1: ${r.x1}, y1: ${r.y1} },`).join('\n');
  const out = `// Paste into shared/map.js — replaces MAP, MAP2, and (new) ROOMS, plus appends to PROPS.
// 'W' is a new tile char this editor can paint: a window — solid for collision/LOS, same as '#',
// but shared/map.js's solid() has already been updated to treat it that way. If you're pasting this
// into a copy of shared/map.js that predates that change, add:  if (c === 'W') return true;  inside solid().
//
// ROOMS replaces the old hand-coded locName() geometry rules with a flat, editable list — swap in
// the generic lookup version of locName() below (or merge the idea into your own).

export const MAP = [
${mapLines(grid.maps[0])}
];

export const MAP2 = [
${mapLines(grid.maps[1])}
];

export const ROOMS = [
  [ // floor 0 (ground)
${roomLines(0)}
  ],
  [ // floor 1 (upstairs)
${roomLines(1)}
  ],
];

// Generic replacement for the old hand-coded locName(): looks up which ROOMS rectangle a point falls
// in, and falls back to a plain hallway label if nothing covers that cell.
export function locName(x, z, fl = 0) {
  const cx = cellOf(x), cy = cellOf(z);
  for (const r of ROOMS[fl] || []) if (cx >= r.x0 && cx <= r.x1 && cy >= r.y0 && cy <= r.y1) return r.name;
  return fl ? 'Upstairs Hallway' : 'Hallway';
}

// Append these to (or replace) the PROPS array:
export const PROPS_EXPORT = [
${propLines.join('\n')}
];
`;
  const win = window.open('', '_blank', 'width=820,height=700');
  if (win) { win.document.title = 'Map + PROPS export'; const ta = win.document.createElement('textarea'); ta.id = 'exportbox'; ta.style.cssText = 'width:100%;height:100%;background:#0c0b0b;color:#9ad08a;font-family:monospace;font-size:12px;border:none;'; ta.value = out; win.document.body.style.margin = '0'; win.document.body.appendChild(ta); ta.select(); }
  else { navigator.clipboard?.writeText(out); flash('Popup blocked — copied export to clipboard instead.'); }
  flash(`Exported ${grid.w}×${grid.h} map, ${grid.rooms[0].length + grid.rooms[1].length} rooms, ${placed.length} furniture object${placed.length === 1 ? '' : 's'}.`);

  // Also download a round-trippable JSON snapshot (same data the code export above uses), so the
  // whole session — grid, rooms AND furniture, including any custom .glb library items by name —
  // can be reloaded later with the Import button. Custom .glb binary data itself isn't embedded
  // (browsers can't serialize a File blob to small JSON), only a note of which filenames were used,
  // so after importing you'll be asked to re-drop any custom .glb files to restore their models.
  try {
    const snapshot = buildSessionSnapshot();
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `hollow-manor-map-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
    document.body.appendChild(a); a.click(); a.remove();
  } catch (err) {
    console.error('JSON export failed:', err);
  }
};

// ------------------------------------------------------------ import / session snapshot (shared by JSON export, localStorage autosave and the Import button)
function buildSessionSnapshot() {
  return {
    version: 1,
    savedAt: new Date().toISOString(),
    grid: { w: grid.w, h: grid.h, maps: grid.maps, rooms: grid.rooms },
    floor,
    library: library.map(l => ({ id: l.id, kind: l.kind, k: l.k, name: l.name, icon: l.icon, file: l.file, defaultSize: l.defaultSize })),
    placed: placed.map(p => ({ uid: p.uid, libId: p.libId, floor: p.floor, x: p.x, y: p.y || 0, z: p.z, rotY: p.rotY, w: p.w, d: p.d, h: p.h })),
  };
}
function applySessionSnapshot(snap, { isRestore = false } = {}) {
  if (!snap || !snap.grid || !Array.isArray(snap.grid.maps)) { flash('That file doesn\u2019t look like a Hollow Manor map export.', true); return false; }
  // wipe current scene objects
  for (const p of placed) scene.remove(p.mesh);
  placed = [];
  history.length = 0;
  select(null);

  grid.w = snap.grid.w; grid.h = snap.grid.h; grid.maps = snap.grid.maps; grid.rooms = snap.grid.rooms || [[], []];
  W = curW(); H = curH();

  // restore library entries we can (builtins always work; glb entries need their file re-dropped —
  // we keep a placeholder entry so PROPS referencing them don't just vanish, and warn the user).
  let missingGlb = [];
  if (Array.isArray(snap.library)) {
    for (const l of snap.library) {
      if (library.find(existing => existing.id === l.id)) continue; // already present (e.g. builtins)
      if (l.kind === 'glb') {
        library.push({ id: l.id, kind: 'glb', name: l.name, icon: l.icon || '🧱', file: l.file, url: null, defaultSize: l.defaultSize || { w: 1, d: 1, h: 1 } });
        missingGlb.push(l.file || l.name);
      } else if (l.kind === 'builtin') {
        library.push({ id: l.id, kind: 'builtin', k: l.k, name: l.name, icon: l.icon, defaultSize: l.defaultSize });
      }
    }
  }
  renderLibrary();

  floor = (snap.floor === 1) ? 1 : 0;
  document.getElementById('fl0').classList.toggle('active', floor === 0);
  document.getElementById('fl1').classList.toggle('active', floor === 1);
  rebuildFloorRef();

  let uidMax = 0;
  for (const p of Array.isArray(snap.placed) ? snap.placed : []) {
    if (!library.find(l => l.id === p.libId)) continue; // skip rows whose library item is truly gone
    addPlaced(p.libId, p.floor, p.x, p.z, p.rotY, p.w, p.d, p.h, p.uid, false, p.y || 0);
    if (p.uid > uidMax) uidMax = p.uid;
  }
  uidSeq = Math.max(uidSeq, uidMax + 1);

  renderObjList();
  if (window.__layoutRedraw) window.__layoutRedraw();
  if (!isRestore) {
    flash(missingGlb.length
      ? `Imported ${placed.length} object${placed.length === 1 ? '' : 's'}. Re-drop these .glb files to restore their models: ${missingGlb.join(', ')}`
      : `Imported ${grid.w}×${grid.h} map with ${placed.length} object${placed.length === 1 ? '' : 's'}.`,
      missingGlb.length > 0);
  }
  return true;
}

const importInput = document.getElementById('import-file-input');
document.getElementById('btn-import').onclick = () => importInput.click();
importInput.addEventListener('change', () => {
  const file = importInput.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result);
      applySessionSnapshot(data);
    } catch (err) {
      flash('Could not read that file as JSON: ' + (err?.message || 'parse error'), true);
    }
    importInput.value = '';
  };
  reader.onerror = () => { flash('Could not read the selected file.', true); importInput.value = ''; };
  reader.readAsText(file);
});

// ------------------------------------------------------------ main loop
if (window.__EDITOR_DEBUG) { window.__scene = scene; window.__camera = camera; window.__getPlayerRef = () => playerRef; }
function loop() {
  requestAnimationFrame(loop);
  applyWasdMovement();
  if (fpvOn && playerRef) camera.position.set(playerRef.position.x, PLAYER_EYE, playerRef.position.z);
  else orbit.update();
  renderer.render(scene, camera);
}
loop();
renderObjList();

// ------------------------------------------------------------ localStorage autosave/restore
// Keeps the whole session (grid, rooms, placed furniture, and builtin library state) across page
// reloads/crashes. Custom .glb files can't be stored this way (no persistent blob storage here),
// so a glb library entry survives as a placeholder — the editor warns and asks you to re-drop the
// file, same as a JSON import of a save that used custom models elsewhere.
const AUTOSAVE_KEY = 'hollowManorEditor.autosave.v1';
const indicator = document.getElementById('autosave-indicator');
function showAutosaveStatus(text) { if (indicator) { indicator.textContent = text; } }
function autosave() {
  try {
    const snap = buildSessionSnapshot();
    localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(snap));
    showAutosaveStatus('Saved locally ' + new Date().toLocaleTimeString());
  } catch (err) {
    // likely quota exceeded (e.g. a huge grid/object count) — don't spam errors, just tell the user once
    console.error('Autosave failed:', err);
    showAutosaveStatus('Autosave failed (storage full?)');
  }
}
let autosaveTimer = null;
function scheduleAutosave() {
  clearTimeout(autosaveTimer);
  autosaveTimer = setTimeout(autosave, 800); // debounce so rapid edits don't thrash localStorage
}
window.__scheduleEditorAutosave = scheduleAutosave;
// Patch the few mutation points that change saved state, so nothing has to remember to call this itself.
// (addPlaced/select/snapshotBeforeChange/applySessionSnapshot already cover placement, editing, undo,
// import, resize and layout painting — we just also hook the ones below for completeness.)
const _origSnapshotBeforeChange = snapshotBeforeChange;
snapshotBeforeChange = function (...args) { const r = _origSnapshotBeforeChange.apply(this, args); scheduleAutosave(); return r; };
const _origRenderObjList = renderObjList;
renderObjList = function (...args) { const r = _origRenderObjList.apply(this, args); scheduleAutosave(); return r; };
window.addEventListener('beforeunload', () => { try { autosave(); } catch (e) {} });

function tryRestoreAutosave() {
  let raw;
  try { raw = localStorage.getItem(AUTOSAVE_KEY); } catch (err) { return; } // localStorage unavailable (e.g. privacy mode) — just skip
  if (!raw) return;
  let snap;
  try { snap = JSON.parse(raw); } catch (err) { return; }
  if (!snap || !snap.grid) return;
  const when = snap.savedAt ? new Date(snap.savedAt).toLocaleString() : 'a previous session';
  if (!confirm(`Restore your autosaved map from ${when}? (Cancel discards it and starts from the built-in house.)`)) {
    showAutosaveStatus('Autosave available but not restored');
    return;
  }
  applySessionSnapshot(snap, { isRestore: true });
  flash('Restored your autosaved session.');
  showAutosaveStatus('Restored from local save');
}
tryRestoreAutosave();
autosave(); // bank an initial save immediately so there's always something to recover

// A manual escape hatch — clears the autosave without affecting the current in-memory session.
window.__clearEditorAutosave = () => { try { localStorage.removeItem(AUTOSAVE_KEY); showAutosaveStatus('Local save cleared'); flash('Cleared autosaved editor data.'); } catch (e) {} };

// ============================================================ LAYOUT MODE (2D wall/door/window/room painter)
// A separate top-down canvas, independent of the 3D viewport/camera. Paints directly into the same
// `grid` object the 3D Furniture view reads from, so switching modes always reflects the latest edits.
(function () {
  const cv = document.getElementById('layoutcanvas');
  const ctx = cv.getContext('2d');
  let layFloor = 0; // mirrors the top `floor` var via setFloor's hook, but kept local for clarity
  let cell = 22; // on-screen pixels per grid cell, adjustable by zoom
  let panX = 40, panY = 40;
  let curTool = 'wall';
  let painting = false, paintVal = null; // paintVal: the character being painted this drag (for toggling)
  let roomDragStart = null;
  let selectedRoom = null; // {fl, idx}
  const layHistory = [];

  function snapshotLayout() {
    layHistory.push(JSON.stringify({ w: grid.w, h: grid.h, maps: grid.maps, rooms: grid.rooms }));
    if (layHistory.length > 60) layHistory.shift();
    if (window.__scheduleEditorAutosave) window.__scheduleEditorAutosave();
  }
  function undoLayout() {
    if (!layHistory.length) { flash('Nothing to undo in the layout.'); return; }
    const snap = JSON.parse(layHistory.pop());
    grid.w = snap.w; grid.h = snap.h; grid.maps = snap.maps; grid.rooms = snap.rooms;
    W = curW(); H = curH();
    redraw(); rebuildFloorRef(); renderRoomList();
  }

  function resize() {
    const r = document.getElementById('centerwrap').getBoundingClientRect();
    cv.width = r.width; cv.height = r.height;
    redraw();
  }
  window.addEventListener('resize', resize);

  function cellToScreen(cx, cy) { return [panX + cx * cell, panY + cy * cell]; }
  function screenToCell(sx, sy) { return [Math.floor((sx - panX) / cell), Math.floor((sy - panY) / cell)]; }

  function redraw() {
    ctx.fillStyle = '#0a0909'; ctx.fillRect(0, 0, cv.width, cv.height);
    const w = grid.w, h = grid.h;
    // tiles
    for (let cy = 0; cy < h; cy++) for (let cx = 0; cx < w; cx++) {
      const ch = grid.maps[layFloor][cy][cx];
      const [sx, sy] = cellToScreen(cx, cy);
      if (sx + cell < 0 || sy + cell < 0 || sx > cv.width || sy > cv.height) continue;
      let color = '#2a2420'; // floor default
      if (ch === '#') color = '#6a5a4a';
      else if (ch === 'D') color = '#8a6a42';
      else if (ch === 'W') color = '#6a9ab0';
      else if (ch === 'U' || ch === 'S') color = '#baa05a';
      else if (ch === 'L' || ch === 'E') color = '#9a7a4a';
      ctx.fillStyle = color;
      ctx.fillRect(sx, sy, cell, cell);
      ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 1; ctx.strokeRect(sx + .5, sy + .5, cell - 1, cell - 1);
    }
    // room rectangles overlay
    for (let i = 0; i < grid.rooms[layFloor].length; i++) {
      const r = grid.rooms[layFloor][i];
      const [sx, sy] = cellToScreen(r.x0, r.y0);
      const [ex, ey] = cellToScreen(r.x1 + 1, r.y1 + 1);
      const isSel = selectedRoom && selectedRoom.fl === layFloor && selectedRoom.idx === i;
      ctx.strokeStyle = isSel ? '#e8c26a' : 'rgba(232,194,106,.55)';
      ctx.lineWidth = isSel ? 2.5 : 1.5;
      ctx.strokeRect(sx + 2, sy + 2, ex - sx - 4, ey - sy - 4);
      if (cell >= 14) {
        ctx.fillStyle = isSel ? '#e8c26a' : 'rgba(232,194,106,.85)';
        ctx.font = `${Math.max(10, cell * 0.42)}px Georgia`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(r.name, (sx + ex) / 2, (sy + ey) / 2);
      }
    }
    // in-progress room drag rectangle
    if (roomDragStart && curTool === 'room') {
      const [sx, sy] = cellToScreen(Math.min(roomDragStart.x0, roomDragStart.x1), Math.min(roomDragStart.y0, roomDragStart.y1));
      const [ex, ey] = cellToScreen(Math.max(roomDragStart.x0, roomDragStart.x1) + 1, Math.max(roomDragStart.y0, roomDragStart.y1) + 1);
      ctx.strokeStyle = '#ff9a3b'; ctx.lineWidth = 2; ctx.setLineDash([5, 4]);
      ctx.strokeRect(sx, sy, ex - sx, ey - sy); ctx.setLineDash([]);
    }
    // stairwell marker (both floors use the same X/Z column in shared/map.js's STAIRS constant)
    const stx = M.cellOf(M.STAIRS.x), stz = M.cellOf(M.STAIRS.z);
    const [ssx, ssy] = cellToScreen(stx, stz);
    ctx.strokeStyle = '#ff5a5a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(ssx + cell / 2, ssy + cell / 2, cell * 0.55, 0, 7); ctx.stroke();
  }

  // Paints the cell under the cursor. The FIRST cell touched in a drag decides what the whole drag does:
  // if that cell is already the tool's target character, the drag ERASES (back to floor) instead of
  // painting, so one tool handles both "add" and "remove" without switching — the character actually
  // applied for this drag is cached in `paintVal` so every subsequent cell in the same drag matches it.
  function paintAt(cx, cy) {
    if (cx < 0 || cy < 0 || cx >= grid.w || cy >= grid.h || curTool === 'room') return;
    const cur = grid.maps[layFloor][cy][cx];
    if (paintVal === null) {
      const target = { wall: '#', door: 'D', window: 'W', stairs: 'U' }[curTool];
      paintVal = (curTool === 'floor') ? '.' : (cur === target ? '.' : target);
    }
    if (cur === paintVal) return; // nothing to do — skip the (costly) 3D rebuild
    grid.maps[layFloor][cy][cx] = paintVal;
    redraw(); rebuildFloorRef();
    if (window.__scheduleEditorAutosave) window.__scheduleEditorAutosave();
  }

  function roomAtCell(cx, cy) {
    for (let i = grid.rooms[layFloor].length - 1; i >= 0; i--) {
      const r = grid.rooms[layFloor][i];
      if (cx >= r.x0 && cx <= r.x1 && cy >= r.y0 && cy <= r.y1) return i;
    }
    return -1;
  }

  cv.addEventListener('contextmenu', e => e.preventDefault());
  let panStart = null, spaceDown = false;
  window.addEventListener('keydown', e => { if (e.code === 'Space') spaceDown = true; });
  window.addEventListener('keyup', e => { if (e.code === 'Space') spaceDown = false; });

  cv.addEventListener('pointerdown', e => {
    if (!document.body.classList.contains('mode-layout')) return;
    const rect = cv.getBoundingClientRect(); const sx = e.clientX - rect.left, sy = e.clientY - rect.top;
    if (e.button === 2 || spaceDown) { panStart = { x: e.clientX, y: e.clientY, panX, panY }; return; }
    const [cx, cy] = screenToCell(sx, sy);
    if (curTool === 'room') {
      const existingIdx = roomAtCell(cx, cy);
      if (existingIdx >= 0) { selectedRoom = { fl: layFloor, idx: existingIdx }; renderRoomInspector(); redraw(); return; }
      roomDragStart = { x0: cx, y0: cy, x1: cx, y1: cy };
      return;
    }
    snapshotLayout();
    paintVal = null;
    painting = true;
    paintAt(cx, cy);
  });
  window.addEventListener('pointermove', e => {
    if (panStart) { panX = panStart.panX + (e.clientX - panStart.x); panY = panStart.panY + (e.clientY - panStart.y); redraw(); return; }
    if (!document.body.classList.contains('mode-layout')) return;
    const rect = cv.getBoundingClientRect(); const sx = e.clientX - rect.left, sy = e.clientY - rect.top;
    const [cx, cy] = screenToCell(sx, sy);
    if (roomDragStart) { roomDragStart.x1 = cx; roomDragStart.y1 = cy; redraw(); return; }
    if (painting) paintAt(cx, cy);
  });
  window.addEventListener('pointerup', e => {
    panStart = null;
    if (roomDragStart) {
      const r = { x0: Math.min(roomDragStart.x0, roomDragStart.x1), y0: Math.min(roomDragStart.y0, roomDragStart.y1), x1: Math.max(roomDragStart.x0, roomDragStart.x1), y1: Math.max(roomDragStart.y0, roomDragStart.y1) };
      roomDragStart = null;
      if (r.x1 > r.x0 || r.y1 > r.y0 || true) { // allow single-cell rooms too
        snapshotLayout();
        const name = prompt('Name this room:', 'New Room');
        if (name && name.trim()) { grid.rooms[layFloor].push({ name: name.trim(), ...r }); rebuildFloorRef(); renderRoomList(); }
        else layHistory.pop(); // user cancelled — drop the snapshot we just took, nothing changed
      }
      redraw();
      return;
    }
    painting = false; paintVal = null;
  });
  cv.addEventListener('wheel', e => {
    e.preventDefault();
    const rect = cv.getBoundingClientRect(); const sx = e.clientX - rect.left, sy = e.clientY - rect.top;
    const [cx, cy] = screenToCell(sx, sy);
    cell = Math.max(6, Math.min(48, cell - e.deltaY * 0.02));
    const [nsx, nsy] = cellToScreen(cx, cy);
    panX += sx - nsx; panY += sy - nsy;
    redraw();
  }, { passive: false });

  function renderRoomList() {
    const box = document.getElementById('roomlist');
    box.innerHTML = '';
    grid.rooms[layFloor].forEach((r, i) => {
      const el = document.createElement('div');
      el.className = 'roomrow' + (selectedRoom && selectedRoom.idx === i && selectedRoom.fl === layFloor ? ' sel' : '');
      el.innerHTML = `<span class="nm">${r.name}</span><span class="del">✕</span>`;
      el.onclick = (ev) => {
        if (ev.target.classList.contains('del')) {
          snapshotLayout();
          grid.rooms[layFloor].splice(i, 1);
          if (selectedRoom && selectedRoom.idx === i) selectedRoom = null;
          rebuildFloorRef(); renderRoomList(); redraw();
        } else { selectedRoom = { fl: layFloor, idx: i }; renderRoomInspector(); redraw(); }
      };
      box.appendChild(el);
    });
  }
  function renderRoomInspector() {
    const box = document.getElementById('room-inspector');
    if (!selectedRoom || selectedRoom.fl !== layFloor) { box.innerHTML = '<div style="color:var(--dim);font-size:12px;padding:10px 0;">No room selected.<br>Use the Room tool to drag out a rectangle, or click an existing room below.</div>'; return; }
    const r = grid.rooms[layFloor][selectedRoom.idx];
    if (!r) { box.innerHTML = ''; return; }
    box.innerHTML = `
      <div class="row"><label>Name</label><input id="room-name" type="text" value="${r.name.replace(/"/g, '&quot;')}"></div>
      <div class="row"><label>X0</label><input id="room-x0" type="number" value="${r.x0}"></div>
      <div class="row"><label>Y0</label><input id="room-y0" type="number" value="${r.y0}"></div>
      <div class="row"><label>X1</label><input id="room-x1" type="number" value="${r.x1}"></div>
      <div class="row"><label>Y1</label><input id="room-y1" type="number" value="${r.y1}"></div>
      <button class="danger" id="room-del" style="width:100%;margin-top:8px;">🗑 Delete room</button>
    `;
    const apply = () => {
      r.name = document.getElementById('room-name').value || r.name;
      r.x0 = +document.getElementById('room-x0').value; r.y0 = +document.getElementById('room-y0').value;
      r.x1 = +document.getElementById('room-x1').value; r.y1 = +document.getElementById('room-y1').value;
      rebuildFloorRef(); renderRoomList(); redraw();
    };
    ['room-name', 'room-x0', 'room-y0', 'room-x1', 'room-y1'].forEach(id => document.getElementById(id).addEventListener('change', () => { snapshotLayout(); apply(); }));
    document.getElementById('room-del').onclick = () => {
      snapshotLayout();
      grid.rooms[layFloor].splice(selectedRoom.idx, 1); selectedRoom = null;
      rebuildFloorRef(); renderRoomList(); redraw(); renderRoomInspector();
    };
  }

  // tool palette
  document.querySelectorAll('.laytool').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.laytool').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      curTool = btn.dataset.tool;
      selectedRoom = null; renderRoomInspector(); redraw();
      document.getElementById('layout-status').textContent = toolHint(curTool);
    });
  });
  function toolHint(t) {
    return {
      wall: 'Wall tool: click or drag to paint walls. Click an existing wall to erase it back to floor.',
      floor: 'Floor tool: click or drag to clear tiles to open floor.',
      door: 'Door tool: click or drag onto wall cells to turn them into doorways.',
      window: 'Window tool: click or drag onto wall cells to turn them into windows (still solid, just see-through).',
      stairs: 'Stairs tool: paint a "U" cell on BOTH floors at the matching X/Z — the red circle shows the live STAIRS position from shared/map.js. The game flips floors when a player stands in that circle.',
      room: 'Room tool: drag a rectangle over any area, then name it when prompted. Click an existing room to rename/resize/delete it.',
    }[t] || '';
  }

  // mode + floor switching glue
  function enterLayoutMode() {
    document.body.classList.add('mode-layout');
    document.getElementById('mode-layout').classList.add('active');
    document.getElementById('mode-furn').classList.remove('active');
    layFloor = floor;
    resize(); renderRoomList(); renderRoomInspector();
    document.getElementById('layout-status').textContent = toolHint(curTool);
  }
  function enterFurnMode() {
    document.body.classList.remove('mode-layout');
    document.getElementById('mode-furn').classList.add('active');
    document.getElementById('mode-layout').classList.remove('active');
  }
  document.getElementById('mode-layout').onclick = enterLayoutMode;
  document.getElementById('mode-furn').onclick = enterFurnMode;
  window.__layoutRedraw = () => { layFloor = floor; resize(); renderRoomList(); renderRoomInspector(); };

  window.addEventListener('keydown', e => {
    if (e.target.tagName === 'INPUT' || !document.body.classList.contains('mode-layout')) return;
    const map = { '1': 'wall', '2': 'floor', '3': 'door', '4': 'window', '5': 'stairs', '6': 'room' };
    if (map[e.key]) document.querySelector(`.laytool[data-tool="${map[e.key]}"]`).click();
    if ((e.ctrlKey || e.metaKey) && e.key === 'z') { e.preventDefault(); undoLayout(); }
  });
  document.getElementById('btn-undo').addEventListener('click', () => { if (document.body.classList.contains('mode-layout')) undoLayout(); });

  // grid resize
  document.getElementById('btn-resize').onclick = () => {
    const nw = parseInt(prompt('New grid width (cells):', grid.w), 10);
    const nh = parseInt(prompt('New grid height (cells):', grid.h), 10);
    if (!nw || !nh || nw < 3 || nh < 3) { flash('Enter valid width/height (3 or more).', true); return; }
    snapshotLayout();
    for (let fl = 0; fl < 2; fl++) {
      const newMap = [];
      for (let y = 0; y < nh; y++) {
        const row = [];
        for (let x = 0; x < nw; x++) row.push((grid.maps[fl][y] && grid.maps[fl][y][x]) || '#');
        newMap.push(row);
      }
      grid.maps[fl] = newMap;
      grid.rooms[fl] = grid.rooms[fl].filter(r => r.x0 < nw && r.y0 < nh).map(r => ({ ...r, x1: Math.min(r.x1, nw - 1), y1: Math.min(r.y1, nh - 1) }));
    }
    grid.w = nw; grid.h = nh; W = curW(); H = curH();
    rebuildFloorRef(); resize(); renderRoomList(); renderRoomInspector();
    flash(`Grid resized to ${nw}×${nh}.`);
  };

  resize();
})();
