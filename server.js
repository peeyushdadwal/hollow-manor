// HOLLOW MANOR - authoritative multiplayer server (HTTP static + WebSocket).
// Run: npm install && node server.js   ->  http://localhost:3000
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer } from 'ws';
import * as M from './shared/map.js';
import { DEFAULTS, sanitize } from './shared/settings.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3000;
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json' };

const server = http.createServer((req, res) => {
  let url = decodeURIComponent((req.url || '/').split('?')[0]);
  if (url === '/') url = '/index.html';
  let file = url.startsWith('/shared/') ? path.join(ROOT, url) : path.join(ROOT, 'public', url);
  if (!file.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
});
const wss = new WebSocketServer({ server });

// Survivor colours (character select is gone — everyone plays the same polished model, picking a colour instead).
const COLORS = ['#e8c26a', '#6ab7e8', '#e86a8f', '#7be88a', '#c28af0', '#f0955a', '#f0e6d0', '#8ad0c8'];
const MAX_PLAYERS = 6;
const rooms = new Map();
if (process.env.HM_TEST) globalThis.__rooms = rooms; // test hook only
let nextId = 1;
const rnd = (a, b) => a + Math.random() * (b - a);
const send = (ws, o) => { if (ws.readyState === 1) ws.send(JSON.stringify(o)); };
const bcast = (room, o) => { const s = JSON.stringify(o); for (const p of room.players.values()) if (p.ws.readyState === 1) p.ws.send(s); };
const ev = (room, k, d = {}) => bcast(room, { t: 'ev', k, ...d });
const code = () => { let c; do { c = Math.random().toString(36).slice(2, 6).toUpperCase(); } while (rooms.has(c)); return c; };

function lobbyInfo(room) {
  return { t: 'lobby', code: room.code, host: room.host, state: room.state,
    settings: room.settings,
    players: [...room.players.values()].map(p => ({ id: p.id, name: p.name, color: p.color })) };
}

// ---------------------------------------------------------------- game setup
const SCARE_MULT = { off: Infinity, low: 1.8, normal: 1, high: .5 };
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pick = a => a[Math.floor(Math.random() * a.length)];
// Objective positions for this run. Fuses + key land in different rooms; the crank only ever spawns in the cellar.
// The Warded Charm (upstairs bonus) lands in one of the upper-floor wings when the second floor is enabled.
function makeObjs(random, upstairs) {
  const objs = {}; for (const o of M.OBJECTS) { if (o.id === 'charm' && !upstairs) continue; objs[o.id] = { ...o }; }
  if (random) {
    const roomPool = shuffle(Object.keys(M.SPOTS).filter(k => k !== 'cellar'));
    ['fuse1', 'fuse2', 'fuse3', 'key'].forEach((id, i) => { const s = pick(M.SPOTS[roomPool[i]]); objs[id].x = s[0]; objs[id].z = s[1]; });
    const c = pick(M.SPOTS.cellar); objs.crank.x = c[0]; objs.crank.z = c[1];
    if (objs.charm) { const up = pick(Object.values(M.SPOTS_UP).flat()); objs.charm.x = up[0]; objs.charm.z = up[1]; }
  }
  return objs;
}
function newGame(room) {
  const cfg = { ...room.settings }, hs = cfg.headStart, up = cfg.upstairs;
  const g = room.game = {
    time: 0, taken: new Set(), dark: 0, nextScare: rnd(25, 45) * (SCARE_MULT[cfg.scares] || 1), cfg, objs: makeObjs(cfg.randomize, up), tipT: 35,
    team: { fuses: 0, key: false, crank: false, power: false, cellar: false, gate: false, alarm: 0, charm: false },
    monsters: [
      cfg.monVesper && mk('vesper', 10, 2, hs * .64), cfg.monChild && mk('child', 19, 10, hs), cfg.monGrimm && mk('grimm', 12, 14, 0),
      (up && cfg.monWatcher) && mk('watcher', 6, 9, hs * .8, 1),
    ].filter(Boolean),
  };
  let i = 0;
  for (const p of room.players.values()) {
    p.x = M.center(2 + i % 6); p.z = M.center(7); p.yaw = -Math.PI / 2; p.pitch = 0; p.floor = 0;
    p.state = 'alive'; p.fl = 1; p.crouch = 0; p.mv = 0; p.sp = 0; p.use = null; p.invuln = 3; p.hintT = 0; i++;
  }
  return g;
}
function mk(type, cx, cy, grace, floor = 0) {
  return { type, floor, x: M.center(cx), z: M.center(cy), yaw: 0, mode: 'patrol', path: [], pathT: 0, tx: 0, tz: 0, stun: grace,
    lost: 0, frozen: false, moving: false, cd: rnd(4, 8), charge: 0, soundT: rnd(3, 8), seen: false, seenT: 0, repelled: 0 };
}
const stOf = g => ({ cellar: g.team.cellar, gate: g.team.gate });

// ---------------------------------------------------------------- monsters
function setTarget(m, x, z, st) {
  m.tx = x; m.tz = z;
  const a = M.findPath(M.cellOf(m.x), M.cellOf(m.z), M.cellOf(x), M.cellOf(z), st, m.floor);
  m.path = a;
}
function follow(m, speed, dt, st, finalX, finalZ) {
  m.moving = false;
  const nxt = m.path[0];
  let tx, tz;
  if (nxt) { tx = M.center(nxt[0]); tz = M.center(nxt[1]); }
  else if (finalX !== undefined && Math.hypot(finalX - m.x, finalZ - m.z) > 0.4) { tx = finalX; tz = finalZ; }
  else return false;
  const dx = tx - m.x, dz = tz - m.z, d = Math.hypot(dx, dz);
  if (d < 0.25) { if (nxt) m.path.shift(); return true; }
  const s = Math.min(speed * dt, d);
  m.x += dx / d * s; m.z += dz / d * s; m.moving = true;
  const want = Math.atan2(-dx, -dz); // forward = (-sin yaw, -cos yaw)
  let dy = want - m.yaw; while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI;
  m.yaw += dy * Math.min(1, dt * 8);
  return true;
}
function patrol(m, speed, dt, st) {
  if (!m.path.length) {
    for (let k = 0; k < 6 && !m.path.length; k++) {
      const pool = m.floor ? M.walkCells2 : M.walkCells;
      const c = pool[Math.floor(Math.random() * pool.length)];
      if (!m.floor && c[1] >= 14 && m.type !== 'grimm' && !st.cellar) continue; // others never enter a sealed cellar
      if (m.type === 'grimm' && !st.cellar && c[1] < 14) continue;  // Grimm stays below until released
      m.path = M.findPath(M.cellOf(m.x), M.cellOf(m.z), c[0], c[1], st, m.floor);
    }
  }
  follow(m, speed, dt, st);
}
function updateMonster(room, m, dt) {
  const g = room.game, st = stOf(g), T = g.team;
  const alive = [...room.players.values()].filter(p => p.state === 'alive' && p.floor === m.floor);
  m.soundT -= dt;
  if (m.stun > 0) { m.stun -= dt; m.moving = false; m.frozen = false; return; }
  const C = g.cfg, boost = (T.power ? 1.12 : 1) * (T.alarm > 0 ? 1.25 : 1) * C.monsterSpeed;
  m.pathT -= dt;
  m.repelled = Math.max(0, m.repelled - dt);
  let near = null, nd = 1e9;
  for (const p of alive) { const d = Math.hypot(p.x - m.x, p.z - m.z); if (d < nd) { nd = d; near = p; } }

  if (m.type === 'vesper') { // Mother Vesper: sees light, hears footsteps. WEAKNESS: crouch + flashlight off = she cannot see you.
    let seen = null, sd = 1e9, heard = null, hd = 1e9, hidden = false;
    const fwx = -Math.sin(m.yaw), fwz = -Math.cos(m.yaw);
    for (const p of alive) {
      const d = Math.hypot(p.x - m.x, p.z - m.z);
      // how far away can she notice this player?
      let range = p.fl ? 24 : p.crouch ? 3 : 9;                 // light on / hiding in the dark / standing in the dark
      if (!p.fl && p.crouch && !p.mv) range = 1.8;              // perfectly still & crouched = almost invisible
      if (p.sp) range = Math.max(range, 12);                    // a sprinting silhouette is easy to spot
      range *= C.sight;
      // 160 degree vision cone, but she always senses anything very close
      const inCone = d < 3 || (d > .01 && ((p.x - m.x) * fwx + (p.z - m.z) * fwz) / d > .17 || m.mode === 'chase');
      const los = d < range && inCone && M.hasLOS(m.x, m.z, p.x, p.z, st, m.floor);
      if (los && d < sd) { sd = d; seen = p; }
      if (d < p.noise * C.hearing && d < hd) { hd = d; heard = p; }
    }
    if (m.mode === 'chase' && !seen) hidden = alive.some(p => !p.fl && p.crouch);
    if (seen) { if (m.mode !== 'chase') { m.mode = 'chase'; ev(room, 'sound', { s: 'screech', x: m.x, z: m.z }); } m.lost = 0; m.pathT <= 0 && (setTarget(m, seen.x, seen.z, st), m.pathT = 0.4); }
    else if (m.mode === 'chase') { m.lost += dt * (hidden ? 2.5 : 1); if (m.lost > 4.5) { m.mode = 'patrol'; m.path = []; } }
    else if (heard) { m.mode = 'investigate'; if (m.pathT <= 0) { setTarget(m, heard.x, heard.z, st); m.pathT = 0.6; } }
    else if (m.mode === 'investigate' && !m.path.length) m.mode = 'patrol';
    const sp = (m.mode === 'chase' ? 3.6 : m.mode === 'investigate' ? 2.7 : 1.9) * boost;
    if (m.mode === 'patrol') patrol(m, sp, dt, st); else follow(m, sp, dt, st, m.tx, m.tz);
    if (m.soundT <= 0) { m.soundT = rnd(9, 16); ev(room, 'sound', { s: 'hum', x: m.x, z: m.z }); }
  }

  else if (m.type === 'child') { // The Hollow Child: only moves when nobody is looking at it.
    let observed = false;
    for (const p of alive) {
      const dx = m.x - p.x, dz = m.z - p.z, d = Math.hypot(dx, dz);
      if (d > 45 || d < 0.01) continue;
      const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
      if ((dx * fx + dz * fz) / d > 0.5 && M.hasLOS(p.x, p.z, m.x, m.z, st, m.floor)) { observed = true; break; }
    }
    m.frozen = observed;
    const hunting = near && (nd < 30 * C.sight || T.power || T.alarm > 0 || g.time > 150);
    if (observed) m.moving = false;
    else if (hunting) {
      m.mode = 'chase';
      if (m.pathT <= 0) { setTarget(m, near.x, near.z, st); m.pathT = 0.35; }
      follow(m, 4.5 * boost, dt, st, near.x, near.z);
    } else { m.mode = 'patrol'; patrol(m, 1.6, dt, st); }
    if (m.soundT <= 0) { m.soundT = rnd(9, 14); ev(room, 'sound', { s: 'musicbox', x: m.x, z: m.z }); }
  }

  else if (m.type === 'watcher') { // The Watcher: upstairs-bound stalker. WEAKNESS: a flashlight beam pointed straight at it burns/repels it.
    const wardMult = T.charm ? 0.55 : 1; // the Warded Charm shrinks its detection range for the rest of the run
    // is any nearby player shining their flashlight directly at the Watcher?
    let lit = false, seenBy = null, sd = 1e9;
    for (const p of alive) {
      const d = Math.hypot(p.x - m.x, p.z - m.z);
      if (d < sd && M.hasLOS(p.x, p.z, m.x, m.z, st, m.floor) && d < 32 * C.sight) { sd = d; seenBy = p; }
      if (!p.fl || d > 14) continue;
      const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
      // dot(forward, direction-to-monster): close to +1 means the beam is aimed straight at it
      if (d > 0.01 && M.hasLOS(p.x, p.z, m.x, m.z, st, m.floor) && (fx * (m.x - p.x) + fz * (m.z - p.z)) / d > 0.93) lit = true;
    }
    if (lit) {
      m.repelled = 1.4; m.mode = 'flee';
      if (m.pathT <= 0) {
        const src = seenBy || near;
        let ax = m.x, az = m.z;
        if (src) { const dx = m.x - src.x, dz = m.z - src.z, dd = Math.hypot(dx, dz) || 1; ax = m.x + dx / dd * 10; az = m.z + dz / dd * 10; }
        const pool = m.floor ? M.walkCells2 : M.walkCells;
        let best = pool[0], bd = 1e9;
        for (const c of pool) { const cx = M.center(c[0]), cz = M.center(c[1]), d = Math.hypot(cx - ax, cz - az); if (d < bd) { bd = d; best = c; } }
        setTarget(m, M.center(best[0]), M.center(best[1]), st); m.pathT = 0.5;
      }
    }
    if (m.repelled > 0) { follow(m, 5.2 * boost, dt, st, m.tx, m.tz); m.frozen = false; }
    else if (near && nd < 26 * C.sight * wardMult && M.hasLOS(near.x, near.z, m.x, m.z, st, m.floor)) {
      m.mode = 'chase'; if (m.pathT <= 0) { setTarget(m, near.x, near.z, st); m.pathT = 0.3; } follow(m, 3.9 * boost, dt, st, near.x, near.z);
    } else if (near && nd < 20 * C.hearing * wardMult && near.noise > 3) {
      m.mode = 'investigate'; if (m.pathT <= 0) { setTarget(m, near.x, near.z, st); m.pathT = 0.5; } follow(m, 2.6 * boost, dt, st, near.x, near.z);
    } else { m.mode = 'patrol'; patrol(m, 1.7, dt, st); }
    if (m.soundT <= 0) { m.soundT = rnd(8, 13); ev(room, 'sound', { s: 'hiss', x: m.x, z: m.z }); }
  }

  else { // Warden Grimm: relentless, charges when he has line of sight.
    m.cd -= dt;
    if (!T.cellar) { m.mode = 'patrol'; patrol(m, 1.7, dt, st); }
    else if (near && nd < 45 * C.sight) {
      m.mode = 'chase';
      const los = M.hasLOS(m.x, m.z, near.x, near.z, st, m.floor);
      if (los && nd < 11 && m.cd <= 0 && m.charge <= 0) { m.charge = 2.2; m.cd = 9; ev(room, 'sound', { s: 'roar', x: m.x, z: m.z }); }
      if (m.charge > 0) m.charge -= dt;
      if (m.pathT <= 0) { setTarget(m, near.x, near.z, st); m.pathT = 0.4; }
      follow(m, (m.charge > 0 ? 5.2 : 3.2) * boost, dt, st, near.x, near.z);
    } else { m.mode = 'patrol'; patrol(m, 2.1 * boost, dt, st); }
    if (m.soundT <= 0) { m.soundT = rnd(7, 12); ev(room, 'sound', { s: T.cellar ? 'growl' : 'thump', x: m.x, z: m.z }); }
  }

  // catch (the Watcher never catches while repelled/fleeing)
  if (!m.frozen && !(m.type === 'watcher' && m.repelled > 0)) for (const p of alive) {
    if (p.invuln > 0) continue;
    if (Math.hypot(p.x - m.x, p.z - m.z) < 1.3) {
      p.state = 'down'; p.use = null;
      ev(room, 'caught', { pid: p.id, m: m.type, x: m.x, z: m.z });
      m.stun = C.stunAfterCatch; m.mode = 'patrol'; m.path = []; m.charge = 0;
      relocate(room, m); // the monster melts back into the dark so teammates can revive
      break;
    }
  }
}
function relocate(room, m) {
  const g = room.game, st = stOf(g), alive = [...room.players.values()].filter(p => p.state === 'alive' && p.floor === m.floor);
  const pool = m.floor ? M.walkCells2 : M.walkCells;
  for (let i = 0; i < 60; i++) {
    const c = pool[Math.floor(Math.random() * pool.length)];
    if (M.solid(c[0], c[1], st, m.floor)) continue;
    if (m.type === 'grimm' && !g.team.cellar && c[1] < 14) continue;
    if (m.type !== 'grimm' && !m.floor && c[1] >= 14 && !g.team.cellar) continue;
    const x = M.center(c[0]), z = M.center(c[1]);
    if (alive.every(p => Math.hypot(p.x - x, p.z - z) > (i < 40 ? 28 : 14))) { m.x = x; m.z = z; return; }
  }
}

// ---------------------------------------------------------------- interactions
const hint = (p, s) => { const now = Date.now(); if (now - p.hintT > 2200) { p.hintT = now; send(p.ws, { t: 'msg', s }); } };
function handleUse(room, p, id) {
  const g = room.game; if (!g || room.state !== 'play' || p.state !== 'alive') return;
  const T = g.team; let need = 1;
  if (typeof id !== 'string') return;
  if (id.startsWith('revive:')) {
    const tp = room.players.get(+id.slice(7));
    if (!tp || tp.state !== 'down' || tp.floor !== p.floor || Math.hypot(tp.x - p.x, tp.z - p.z) > 3.4) return; need = g.cfg.reviveTime;
  } else {
    const o = g.objs[id]; if (!o || (o.floor || 0) !== p.floor || Math.hypot(o.x - p.x, o.z - p.z) > 3.8) return; need = o.need;
    if ((o.type === 'fuse' || o.type === 'key' || o.type === 'crank' || o.type === 'charm') && g.taken.has(id)) return;
    if (o.type === 'fusebox') { if (T.power) return; if (T.fuses < 3) return hint(p, `The fuse box needs 3 fuses (${T.fuses}/3).`); }
    if (o.type === 'cellar') { if (T.cellar) return; if (!T.key) return hint(p, 'Locked. Something down there is breathing... find a key.'); }
    if (o.type === 'gate') {
      if (T.gate) return;
      if (!T.power) return hint(p, 'The gate motor is dead. Restore the power first.');
      if (!T.crank) return hint(p, 'The gate is jammed. You need the crank from the cellar.');
    }
  }
  const now = Date.now();
  if (!p.use || p.use.id !== id) p.use = { id, t: 0, last: now - 50 };
  p.use.t += Math.min(0.25, (now - p.use.last) / 1000); p.use.last = now;
  if (id === 'gate' && !T.alarm && p.use.t > 0.3) { T.alarm = 45; ev(room, 'alarm'); }
  if (p.use.t < need) return;
  p.use = null;
  if (id.startsWith('revive:')) {
    const tp = room.players.get(+id.slice(7)); tp.state = 'alive'; tp.invuln = 4; ev(room, 'revived', { pid: tp.id, by: p.id }); return;
  }
  const o = g.objs[id];
  if (o.type === 'fuse') { g.taken.add(id); T.fuses++; ev(room, 'pickup', { id, pid: p.id, what: 'fuse', n: T.fuses }); }
  else if (o.type === 'key') { g.taken.add(id); T.key = true; ev(room, 'pickup', { id, pid: p.id, what: 'key' }); }
  else if (o.type === 'crank') { g.taken.add(id); T.crank = true; ev(room, 'pickup', { id, pid: p.id, what: 'crank' }); }
  else if (o.type === 'charm') { g.taken.add(id); T.charm = true; ev(room, 'pickup', { id, pid: p.id, what: 'charm' }); }
  else if (o.type === 'fusebox') { T.power = true; ev(room, 'power'); }
  else if (o.type === 'cellar') { T.cellar = true; ev(room, 'cellar'); }
  else if (o.type === 'gate') { T.gate = true; ev(room, 'gate'); }
}

// Periodic objective hints (settings: tips = alerts | both).
function tips(room, dt) {
  const g = room.game, C = g.cfg; if (C.tips !== 'alerts' && C.tips !== 'both') return;
  g.tipT -= dt; if (g.tipT > 0) return; g.tipT = C.tips === 'both' ? 50 : 70;
  const T = g.team, loc = id => M.locName(g.objs[id].x, g.objs[id].z, g.objs[id].floor || 0); let s;
  if (!T.power) { const left = ['fuse1', 'fuse2', 'fuse3'].filter(id => !g.taken.has(id)); s = left.length ? `Tip: a fuse is lying in the ${loc(pick(left))}.` : 'Tip: take the fuses to the fuse box in the Foyer.'; }
  else if (!T.cellar) s = !T.key ? `Tip: the brass key is in the ${loc('key')}.` : 'Tip: the cellar door is at the south end of the house.';
  else if (!T.crank) s = `Tip: the gate crank is somewhere in the ${loc('crank')}.`;
  else if (g.objs.charm && !T.charm) s = `Tip: a warded charm is said to calm The Watcher, upstairs in the ${loc('charm')}.`;
  else s = 'Tip: the gate is at the east end of the Great Hall.';
  bcast(room, { t: 'msg', s });
}

// ---------------------------------------------------------------- shared monster sightings (multiplayer: if ANYONE spots a monster, briefly reveal it to everyone)
function updateSightings(room, dt) {
  const g = room.game, st = stOf(g), alive = [...room.players.values()].filter(p => p.state === 'alive');
  for (const m of g.monsters) {
    let spotted = false;
    for (const p of alive) {
      if (p.floor !== m.floor) continue;
      const d = Math.hypot(p.x - m.x, p.z - m.z);
      if (d < 26 && M.hasLOS(p.x, p.z, m.x, m.z, st, m.floor)) { spotted = true; break; }
    }
    if (spotted) { m.seen = true; m.seenT = 0.6; } // 0.6s grace so it doesn't flicker as players glance away
    else { m.seenT = Math.max(0, m.seenT - dt); if (m.seenT <= 0) m.seen = false; }
  }
}

// ---------------------------------------------------------------- stairs (floor toggle)
// Mirrors the client's walk-up-the-U-stairs logic in game.js: the authoritative floor flips once a
// player's position crosses the stairway's midpoint (stairProgress().frac >= 0.5), not on touching a
// same-spot trigger circle. Keeping server and client on the same stairProgress() math means the
// player isn't corrected/snapped mid-climb by the next snapshot.
function updateStairs(room) {
  const g = room.game; if (!g.cfg.upstairs) return;
  for (const p of room.players.values()) {
    if (p.state !== 'alive') continue;
    const prog = M.stairProgress(p.x - M.STAIRS.x, p.z - M.STAIRS.z);
    if (prog) {
      const nf = prog.frac >= 0.5 ? 1 : 0;
      if (nf !== p.floor && nf !== p.lastStairFloor) { p.floor = nf; p.lastStairFloor = nf; }
      else if (nf === p.floor) p.lastStairFloor = nf;
    } else p.lastStairFloor = -1;
  }
}

// ---------------------------------------------------------------- main loop
function tick(room, dt) {
  const g = room.game; if (!g || room.state !== 'play') return;
  g.time += dt; g.team.alarm = Math.max(0, g.team.alarm - dt); g.dark = Math.max(0, g.dark - dt);
  const now = Date.now();
  for (const p of room.players.values()) {
    p.invuln = Math.max(0, p.invuln - dt);
    p.noise = p.mv ? (p.sp ? 17 : p.crouch ? 2.5 : 7.5) : 0.5;
    if (p.use && now - p.use.last > 350) p.use = null;
    if (p.state === 'alive' && g.team.gate && p.floor === 0 && p.x > 97) { p.state = 'escaped'; p.use = null; ev(room, 'escaped', { pid: p.id }); }
  }
  updateStairs(room);
  for (const m of g.monsters) updateMonster(room, m, dt);
  updateSightings(room, dt);

  g.nextScare -= dt; tips(room, dt);
  if (g.nextScare <= 0 && g.cfg.scares !== 'off') {
    g.nextScare = rnd(28, 55) * (SCARE_MULT[g.cfg.scares] || 1);
    const alive = [...room.players.values()].filter(p => p.state === 'alive');
    const kind = ['face', 'face', 'dark', 'bang', 'whisper', 'eyes', 'shadow', 'static'][Math.floor(Math.random() * 8)];
    const types = g.monsters.map(m => m.type); const mt = types.length ? types[Math.floor(Math.random() * types.length)] : 'vesper';
    if (kind === 'dark') g.dark = 5;
    const tgt = alive.length ? alive[Math.floor(Math.random() * alive.length)] : null;
    ev(room, 'scare', { kind, m: mt, x: tgt ? tgt.x + rnd(-6, 6) : 0, z: tgt ? tgt.z + rnd(-6, 6) : 0 });
  }

  const ps = [...room.players.values()];
  if (!ps.some(p => p.state === 'alive')) {
    room.state = 'over';
    const win = ps.some(p => p.state === 'escaped');
    bcast(room, { t: 'over', win, results: ps.map(p => ({ id: p.id, name: p.name, state: p.state })) });
    return;
  }
  const T = g.team, rv = {};
  for (const p of ps) if (p.use && p.use.id.startsWith('revive:')) rv[+p.use.id.slice(7)] = [Math.min(1, p.use.t / g.cfg.reviveTime), p.id];
  bcast(room, {
    t: 'snap', n: g.time,
    p: ps.map(p => [p.id, +p.x.toFixed(2), +p.z.toFixed(2), +p.yaw.toFixed(2), +p.pitch.toFixed(2),
      p.state === 'alive' ? 0 : p.state === 'down' ? 1 : 2, (p.fl ? 1 : 0) | (p.crouch ? 2 : 0) | (p.mv ? 4 : 0) | (p.sp ? 8 : 0),
      p.use ? +Math.min(1, p.use.t / (p.use.id.startsWith('revive') ? g.cfg.reviveTime : g.objs[p.use.id].need)).toFixed(2) : (rv[p.id] ? +rv[p.id][0].toFixed(2) : 0), rv[p.id] ? rv[p.id][1] : 0, p.floor]),
    m: g.monsters.map(m => [m.type, +m.x.toFixed(2), +m.z.toFixed(2), +m.yaw.toFixed(2), m.mode === 'chase' ? 2 : m.mode === 'investigate' ? 1 : 0, m.frozen ? 1 : 0, m.moving ? 1 : 0, m.stun > 0 ? 1 : 0, m.floor, m.seen ? 1 : 0, m.repelled > 0 ? 1 : 0]),
    tm: { f: T.fuses, k: +T.key, c: +T.crank, pw: +T.power, ce: +T.cellar, ga: +T.gate, al: +(T.alarm > 0), ch: +T.charm },
    tk: [...g.taken], dk: +(g.dark > 0),
  });
}
setInterval(() => { for (const r of rooms.values()) tick(r, 0.05); }, 50);

// ---------------------------------------------------------------- connections
wss.on('connection', ws => {
  const me = { id: nextId++, ws, room: null, name: 'Player', color: COLORS[0], x: 0, z: 0, yaw: 0, pitch: 0, floor: 0, lastStairFloor: -1, state: 'alive', fl: 1, crouch: 0, mv: 0, sp: 0, use: null, noise: 0, hintT: 0, invuln: 0 };
  ws.on('message', raw => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (m.t === 'join') {
      if (me.room) return;
      const want = String(m.room || '').trim().toUpperCase().slice(0, 6);
      let room = want && rooms.get(want);
      if (want && !room) return send(ws, { t: 'err', s: `Room ${want} does not exist.` });
      if (!room) { room = { code: code(), players: new Map(), host: me.id, state: 'lobby', game: null, settings: { ...DEFAULTS } }; rooms.set(room.code, room); }
      if (room.players.size >= MAX_PLAYERS) return send(ws, { t: 'err', s: 'Room is full.' });
      if (room.state === 'play') return send(ws, { t: 'err', s: 'That game is already in progress.' });
      me.name = String(m.name || 'Player').replace(/[<>&]/g, '').slice(0, 14) || 'Player';
      const taken = new Set([...room.players.values()].map(p => p.color));
      me.color = (m.color && COLORS.includes(m.color) && !taken.has(m.color)) ? m.color : (COLORS.find(c => !taken.has(c)) || COLORS[[...room.players.values()].length % COLORS.length]);
      me.room = room; room.players.set(me.id, me);
      if (room.state === 'over') room.state = 'lobby';
      send(ws, { t: 'you', id: me.id });
      bcast(room, lobbyInfo(room));
    } else if (!me.room) return;
    else if (m.t === 'start') {
      const room = me.room; if (room.host !== me.id || room.state === 'play') return;
      newGame(room); room.state = 'play';
      const objs = {}; for (const o of Object.values(room.game.objs)) objs[o.id] = [o.x, o.z];
      bcast(room, { ...lobbyInfo(room), t: 'start', objs });
    } else if (m.t === 'settings') {
      const room = me.room; if (room.host !== me.id || room.state === 'play') return;
      room.settings = sanitize(m.s, room.settings); bcast(room, lobbyInfo(room));
    } else if (m.t === 'color') {
      if (me.room.state === 'play') return;
      const taken = new Set([...me.room.players.values()].filter(p => p !== me).map(p => p.color));
      if (COLORS.includes(m.c) && !taken.has(m.c)) me.color = m.c;
      bcast(me.room, lobbyInfo(me.room));
    } else if (m.t === 'again') {
      const room = me.room; if (room.host !== me.id || room.state !== 'over') return;
      room.state = 'lobby'; bcast(room, lobbyInfo(room));
    } else if (m.t === 's') {
      if (me.state === 'alive' || me.state === 'down') {
        if (me.state === 'alive' && me.room.state === 'play') {
          if (Number.isFinite(m.x) && Number.isFinite(m.z)) { me.x = m.x; me.z = m.z; }
        }
        me.yaw = +m.yaw || 0; me.pitch = +m.pitch || 0; me.fl = m.fl ? 1 : 0; me.crouch = m.c ? 1 : 0; me.mv = m.mv ? 1 : 0; me.sp = m.sp ? 1 : 0;
      }
    } else if (m.t === 'use') handleUse(me.room, me, m.id);
    else if (m.t === 'chat') bcast(me.room, { t: 'chat', from: me.name, s: String(m.s || '').replace(/[<>&]/g, '').slice(0, 80) });
  });
  ws.on('close', () => {
    const room = me.room; if (!room) return;
    room.players.delete(me.id);
    if (!room.players.size) { rooms.delete(room.code); return; }
    if (room.host === me.id) room.host = room.players.keys().next().value;
    bcast(room, lobbyInfo(room));
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`\n  HOLLOW MANOR is running.\n  Open  http://localhost:${PORT}\n  Friends on your Wi-Fi: http://<your-LAN-IP>:${PORT}\n`);
});
