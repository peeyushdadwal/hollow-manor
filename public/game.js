import * as M from '/shared/map.js';
import { Sfx } from '/audio.js';
import * as G from '/models.js';
import * as CFG from '/shared/settings.js';

const T = window.THREE;
const $ = id => document.getElementById(id);
const LOW = /[?&]low/.test(location.search);
const sfx = new Sfx();
const MON = { vesper: 'Mother Vesper', child: 'The Hollow Child', grimm: 'Warden Grimm', watcher: 'The Watcher' };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const lerpAng = (a, b, t) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return a + d * t; };

// =========================================================== state
const S = {
  me: null, host: null, code: '', phase: 'menu', info: new Map(), players: new Map(), mons: {}, monRows: [],
  team: { f: 0, k: 0, c: 0, pw: 0, ce: 0, ga: 0, al: 0, ch: 0 }, taken: new Set(), dark: 0, lastTeam: '', locked: false,
  myColor: G.COLORS[0], cfg: { ...CFG.DEFAULTS }, objs: M.OBJECTS.map(o => ({ ...o })), spec: null, specOn: false, setOpen: false, floor: 0,
};
const V = { x: 0, z: 0, floor: 0 }; // the position we are currently viewing from (self or spectated player)
const EYE_STAND = 1.78; // was 1.65 — a little taller per request
const L = { x: 0, z: 0, yaw: 0, pitch: 0, vx: 0, vz: 0, stam: 100, stamT: 0, fl: 1, crouch: 0, eye: EYE_STAND, bob: 0, step: 0, state: 0, prog: 0, fear: 0, fresh: true, mv: 0, sp: 0, shake: 0, useT: 0, target: null, floor: 0, stairY: 0, onStairs: false, lastStairFloor: -1 };
const keys = {};

// =========================================================== networking
const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`);
const send = o => ws.readyState === 1 && ws.send(JSON.stringify(o));
ws.onopen = () => { $('btn-join').disabled = false; };
ws.onclose = () => { $('err').textContent = 'Disconnected from server.'; };
ws.onmessage = e => {
  const m = JSON.parse(e.data);
  if (m.t === 'you') S.me = m.id;
  else if (m.t === 'err') $('err').textContent = m.s;
  else if (m.t === 'lobby' || m.t === 'start') onLobby(m);
  else if (m.t === 'snap') onSnap(m);
  else if (m.t === 'ev') onEv(m);
  else if (m.t === 'msg') toast(m.s, 2600, '#e8c26a');
  else if (m.t === 'over') onOver(m);
};
function onLobby(m) {
  S.code = m.code; S.host = m.host; S.info.clear(); m.players.forEach(p => S.info.set(p.id, p));
  if (m.settings && (m.t === 'start' || !(S.setOpen && S.me === S.host))) S.cfg = { ...CFG.DEFAULTS, ...m.settings }; // don't clobber the host's unsent edits
  if (m.t === 'start') { S.objs = M.OBJECTS.map(o => m.objs && m.objs[o.id] ? { ...o, x: m.objs[o.id][0], z: m.objs[o.id][1] } : { ...o }); return startGame(); }
  if (m.state === 'lobby') {
    S.phase = 'lobby'; $('end').classList.add('hidden'); $('hud').classList.add('hidden'); $('click').classList.add('hidden');
    $('lobby').classList.remove('hidden'); $('p-join').classList.add('hidden'); $('p-wait').classList.remove('hidden');
    if (document.pointerLockElement) document.exitPointerLock();
    $('roomcode').textContent = m.code; history.replaceState(null, '', '#' + m.code);
    $('plist').innerHTML = m.players.map(p => `<li><span class="dot" style="color:${p.color};background:${p.color}"></span>${p.name}${p.id === m.host ? ' <small style="color:#8a8171">(host)</small>' : ''}</li>`).join('');
    const pw = $('p-wait'); if ($('charsel').parentNode !== pw) pw.insertBefore($('charsel'), pw.firstChild);
    const mine = S.info.get(S.me); if (mine) { S.myColor = mine.color; renderColorSel(); buildPreview(); }
    const host = S.me === m.host; $('btn-start').classList.toggle('hidden', !host);
    $('waitmsg').textContent = host ? 'You are the host. Start whenever everyone is in.' : 'Waiting for the host to start...';
    $('btn-settings').textContent = host ? 'Game settings' : 'View settings';
    $('setsum').textContent = `Difficulty: ${S.cfg.difficulty.toUpperCase()} · ${S.cfg.randomize ? 'randomised items' : 'fixed items'} · ${S.cfg.upstairs ? 'second floor on' : 'second floor off'} · tips: ${S.cfg.tips}`;
    if (S.setOpen && !host) renderSettings();
  }
}
$('btn-join').disabled = true;
$('btn-join').onclick = () => { sfx.init(); send({ t: 'join', name: $('name').value.trim() || 'Player' + Math.floor(Math.random() * 99), room: $('room').value.trim(), color: S.myColor }); };
$('btn-start').onclick = () => { sfx.init(); send({ t: 'start' }); };
$('btn-copy').onclick = () => { navigator.clipboard?.writeText(location.origin + '/#' + S.code); $('btn-copy').textContent = 'Copied!'; setTimeout(() => $('btn-copy').textContent = 'Copy invite link', 1500); };
$('btn-again').onclick = () => send({ t: 'again' });
if (location.hash.length > 1) $('room').value = location.hash.slice(1);

// =========================================================== colour select (+ rotating 3D preview)
// Character select is gone — one polished survivor model, customised only by colour.
try { const saved = localStorage.getItem('hm_color'); if (saved && G.COLORS.includes(saved)) S.myColor = saved; } catch (e) { }
const pv = { r: null, scene: null, cam: null, av: null };
function renderColorSel() {
  $('charbtns').innerHTML = G.COLORS.map(c => `<button class="swatch ${S.myColor === c ? 'on' : ''}" data-c="${c}" style="--sw:${c}" title="${G.colorName(c)}"></button>`).join('');
  $('charblurb').textContent = G.colorName(S.myColor);
}
function buildPreview() {
  if (!pv.r) {
    pv.r = new T.WebGLRenderer({ canvas: $('charprev'), antialias: true, alpha: true }); pv.r.setSize(220, 260, false);
    pv.scene = new T.Scene(); pv.cam = new T.PerspectiveCamera(32, 220 / 260, .1, 20); pv.cam.position.set(0, 1.05, 4.6); pv.cam.lookAt(0, .95, 0);
    pv.scene.add(new T.AmbientLight(0xffffff, .8)); const dl = new T.DirectionalLight(0xfff0d8, .9); dl.position.set(2, 3, 3); pv.scene.add(dl);
  }
  if (pv.av) pv.scene.remove(pv.av.g);
  pv.av = G.buildAvatar({ color: S.myColor, id: S.me || 1 }, glowTx); pv.av.beam.visible = pv.av.lamp.visible = false;
  pv.av.armR.rotation.x = -.25; pv.av.armL.rotation.x = .15; pv.scene.add(pv.av.g);
}
function setColor(c) {
  S.myColor = c; try { localStorage.setItem('hm_color', c); } catch (e) { } renderColorSel(); buildPreview();
  if (S.me != null && S.phase === 'lobby') send({ t: 'color', c });
}
$('charbtns').addEventListener('click', e => { const btn = e.target.closest('[data-c]'); if (btn) setColor(btn.dataset.c); });
let pvT = performance.now();
(function pvLoop(now) {
  requestAnimationFrame(pvLoop); const dt = Math.min(.05, (now - pvT) / 1000); pvT = now;
  if (!pv.av || S.phase === 'play' || $('lobby').classList.contains('hidden')) return;
  pv.av.g.rotation.y += dt * .9; pv.r.render(pv.scene, pv.cam);
})(performance.now());

// =========================================================== host settings screen
const PRESET_KEYS = Object.keys(CFG.PRESETS.hard);
let setPushT = 0;
function pushSettings() { clearTimeout(setPushT); setPushT = setTimeout(() => send({ t: 'settings', s: S.cfg }), 120); }
const fmtVal = (f, v) => f.type === 'num' ? (f.step < 1 ? (+v).toFixed(2).replace(/0$/, '') : (+v).toFixed(f.step % 1 ? 1 : 0)) + (f.unit || '') : '';
function renderSettings() {
  const host = S.me === S.host, c = S.cfg;
  $('settings').classList.toggle('ro', !host);
  $('setnote').textContent = host ? 'You are the host — changes apply to everyone when you start.' : 'Only the host can change these.';
  let h = `<div class="sg"><h3>DIFFICULTY</h3><div class="presets">${CFG.DIFFS.map(d => `<button data-d="${d}" class="${c.difficulty === d ? 'on' : ''}" ${host ? '' : 'disabled'}>${d}</button>`).join('')}</div>` +
    `<div class="tiny" style="text-align:center">${c.difficulty === 'custom' ? 'CUSTOM — tweaked from a preset' : 'Preset: ' + c.difficulty + (c.difficulty === 'hard' ? ' (original balance)' : '')}</div></div>`;
  let grp = '';
  for (const f of CFG.FIELDS) {
    if (f.g !== grp) { if (grp) h += '</div>'; grp = f.g; h += `<div class="sg"><h3>${grp.toUpperCase()}</h3>`; }
    const v = c[f.k], dis = host ? '' : 'disabled';
    if (f.type === 'bool') h += `<label class="sr t"><span>${f.label}</span><input type="checkbox" data-k="${f.k}" ${v ? 'checked' : ''} ${dis}></label>`;
    else if (f.type === 'enum') h += `<label class="sr t"><span>${f.label}</span><select data-k="${f.k}" ${dis}>${f.opts.map(o => `<option value="${o[0]}" ${o[0] === v ? 'selected' : ''}>${o[1]}</option>`).join('')}</select></label>`;
    else h += `<label class="sr"><span>${f.label}</span><input type="range" data-k="${f.k}" min="${f.min}" max="${f.max}" step="${f.step}" value="${v}" ${dis}><output>${fmtVal(f, v)}</output></label>`;
  }
  $('setbody').innerHTML = h + '</div>';
}
$('setbody').addEventListener('input', e => {
  if (S.me !== S.host) return; const k = e.target.dataset.k; if (!k) return;
  const f = CFG.FIELDS.find(x => x.k === k); if (!f) return;
  S.cfg[k] = f.type === 'bool' ? e.target.checked : f.type === 'num' ? +e.target.value : e.target.value;
  if (f.type === 'num') e.target.nextElementSibling.textContent = fmtVal(f, S.cfg[k]);
  if (PRESET_KEYS.includes(k) && S.cfg.difficulty !== 'custom') { S.cfg.difficulty = 'custom'; renderSettings(); }
  pushSettings();
});
$('setbody').addEventListener('click', e => {
  const d = e.target.dataset && e.target.dataset.d; if (!d || S.me !== S.host) return;
  Object.assign(S.cfg, CFG.PRESETS[d], { difficulty: d }); renderSettings(); pushSettings();
});
$('btn-settings').onclick = () => { S.setOpen = true; renderSettings(); $('settings').classList.remove('hidden'); };
$('btn-setdone').onclick = () => { S.setOpen = false; $('settings').classList.add('hidden'); };

// =========================================================== renderer / post FX
const canvas = $('view');
const renderer = new T.WebGLRenderer({ canvas, antialias: !LOW, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, LOW ? 1 : 1.5));
renderer.shadowMap.enabled = !LOW; renderer.shadowMap.type = T.PCFSoftShadowMap;
const scene = new T.Scene(); scene.background = new T.Color(0x020203); scene.fog = new T.FogExp2(0x030304, 0.05);
const camera = new T.PerspectiveCamera(74, 1, 0.05, 140); camera.rotation.order = 'YXZ'; scene.add(camera);
const RT = (w, h) => renderer.capabilities.isWebGL2 && !LOW ? new T.WebGLMultisampleRenderTarget(w, h, { format: T.RGBAFormat }) : new T.WebGLRenderTarget(w, h, { format: T.RGBAFormat });
let rt = RT(4, 4);
const fx = { time: { value: 0 }, fear: { value: 0 }, aber: { value: 0 }, flash: { value: 0 }, dark: { value: 0 }, tex: { value: null }, px: { value: new T.Vector2(1, 1) } };
const postScene = new T.Scene(), postCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
postScene.add(new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
  uniforms: { tDiffuse: fx.tex, time: fx.time, fear: fx.fear, aber: fx.aber, flash: fx.flash, px: fx.px },
  vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader: `uniform sampler2D tDiffuse;uniform float time,fear,aber,flash;uniform vec2 px;varying vec2 vUv;
  float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
  void main(){
    vec2 c=vUv-.5; float r=length(c);
    float ab=aber*.012+fear*.003+r*r*.004;
    vec3 col=vec3(texture2D(tDiffuse,vUv+c*ab).r,texture2D(tDiffuse,vUv).g,texture2D(tDiffuse,vUv-c*ab).b);
    vec3 bl=vec3(0.);
    for(int i=0;i<8;i++){float a=float(i)*.785398;vec2 o=vec2(cos(a),sin(a));
      bl+=max(texture2D(tDiffuse,vUv+o*px*5.).rgb-.55,0.)+max(texture2D(tDiffuse,vUv+o*px*12.).rgb-.55,0.);}
    col+=bl*.07;
    col=(col*(2.51*col+.03))/(col*(2.43*col+.59)+.14);
    float l=dot(col,vec3(.299,.587,.114)); col=mix(col,vec3(l)*vec3(1.,.82,.82),fear*.5);
    col*=1.-.7*smoothstep(.3,.85,r*(1.1+fear*.45));
    col=pow(max(col,0.),vec3(1./2.2));
    col+=(h(vUv*vec2(1920.,1080.)+time)-.5)*(.035+fear*.03);
    col*=.97+.03*sin(vUv.y*px.y*600.+time*8.);
    col=mix(col,vec3(1.,.04,.04)*(.45+.55*l),flash);
    gl_FragColor=vec4(col,1.);
  }`, depthTest: false, depthWrite: false,
})));
function resize() {
  const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  const pr = renderer.getPixelRatio(); rt.dispose(); rt = RT(Math.floor(w * pr), Math.floor(h * pr)); fx.tex.value = rt.texture; fx.px.value.set(1 / (w * pr), 1 / (h * pr));
  const sc = $('scare'); sc.width = w; sc.height = h;
}
addEventListener('resize', resize); resize();

// =========================================================== world
const glowTx = new T.CanvasTexture((() => G.glowTexture('255,255,255', '255,255,255'))());
const woodMap = G.tex(G.woodTexture(), 1, 1);
const floorMap = G.tex(G.woodTexture(), M.W, M.H);
const wallMap = G.tex(G.wallTexture(), 1, 1), concMap = G.tex(G.concreteTexture(), 1, 1), concFloor = G.tex(G.concreteTexture(), M.W, 2), ceilMap = G.tex(G.ceilingTexture(), M.W * 2, M.H * 2);
const world = new T.Group(); scene.add(world); // ground floor
const world2 = new T.Group(); world2.position.y = M.FLOOR_H; scene.add(world2); // upper floor (same XZ grid, offset up)
const lights = { amb: new T.AmbientLight(0x2a3250, 0.9), lamps: [], fl: null, bubble: null, remote: [] };
scene.add(lights.amb);
const dyn = { pick: new Map(), cellarDoor: null, gate: null, gateY: 0, led: null, ledMat: null, lampMeshes: [], stairs: null };

// Shared outside-view texture for every window (same look used on the front gate backdrop).
let _windowOutsideTex = null;
function windowOutsideTex() { if (!_windowOutsideTex) _windowOutsideTex = G.tex(G.forestTexture()); return _windowOutsideTex; }
// Builds one window: a glazed pane set into a short stub frame (so it isn't floor-to-ceiling glass),
// plus a layered outside backdrop for a sense of depth — a fogged-out far tree line and a closer,
// faintly fogged mist plane in front of it, instead of one flat image pressed against the glass.
function buildWindow(cx, cy, dx, dz, C, WH, wm) {
  const g = new T.Group(); g.position.set(M.center(cx), 0, M.center(cy));
  const faceAngle = Math.atan2(dx, dz); // which way the glass (and backdrop) should face, outward from the house
  // stub wall above and below the pane so it reads as a window opening, not a full glass wall
  const stub = new T.Mesh(new T.BoxGeometry(C, WH * .32, C), wm);
  stub.position.y = WH - WH * .16; stub.castShadow = stub.receiveShadow = true; g.add(stub.clone());
  const sill = stub.clone(); sill.position.y = WH * .16; g.add(sill);
  // glass pane, faintly tinted and reflective-looking via low roughness + slight blue
  const paneH = WH * .52;
  const pane = new T.Mesh(new T.PlaneGeometry(C * .86, paneH), new T.MeshPhysicalMaterial({
    color: 0x8fb0c8, roughness: .08, metalness: 0, transparent: true, opacity: .22, side: T.DoubleSide, depthWrite: false,
  }));
  pane.position.set(0, WH / 2, dz ? (dz > 0 ? C / 2 - .03 : -C / 2 + .03) : 0);
  if (dx) pane.position.x = dx > 0 ? C / 2 - .03 : -C / 2 + .03;
  pane.rotation.y = faceAngle; g.add(pane);
  // thin wooden mullion cross for a period-appropriate look
  const mull = new T.MeshStandardMaterial({ color: 0x2a1c12, roughness: .8 });
  const vBar = new T.Mesh(new T.BoxGeometry(.04, paneH, .04), mull); vBar.position.copy(pane.position); vBar.rotation.y = faceAngle; g.add(vBar);
  const hBar = new T.Mesh(new T.BoxGeometry(C * .82, .04, .04), mull); hBar.position.copy(pane.position); hBar.rotation.y = faceAngle; g.add(hBar);
  // outside backdrop: near mist plane (fog affects it, so it blends toward the fog colour with distance)
  // + a farther, fixed tree-line plane behind it for parallax depth as the player walks past.
  const outward = new T.Vector3(dx, 0, dz);
  const near = new T.Mesh(new T.PlaneGeometry(C * 1.3, paneH * 1.15), new T.MeshBasicMaterial({ color: 0x1a2436, transparent: true, opacity: .35, fog: true }));
  near.position.set(outward.x * 1.1, WH / 2, outward.z * 1.1); near.rotation.y = faceAngle; g.add(near);
  const far = new T.Mesh(new T.PlaneGeometry(C * 2.4, paneH * 2), new T.MeshBasicMaterial({ map: windowOutsideTex(), fog: true }));
  far.position.set(outward.x * 3.4, WH / 2, outward.z * 3.4); far.rotation.y = faceAngle; g.add(far);
  return g;
}
function buildFloorShell(grp, W, H, C, WH, floorTex, wallTex, ceilTex, hasCellar) {
  const floorMesh = new T.Mesh(new T.PlaneGeometry(W * C, H * C), new T.MeshStandardMaterial({ map: floorTex, bumpMap: floorTex, bumpScale: .6, roughness: .55, color: 0xbbaa99 }));
  floorMesh.rotation.x = -Math.PI / 2; floorMesh.position.set(W * C / 2, 0, H * C / 2); floorMesh.receiveShadow = true; grp.add(floorMesh);
  const ceil = new T.Mesh(new T.PlaneGeometry(W * C, H * C), new T.MeshStandardMaterial({ map: ceilTex, roughness: 1 }));
  ceil.rotation.x = Math.PI / 2; ceil.position.set(W * C / 2, WH, H * C / 2); grp.add(ceil);
  const wm = new T.MeshStandardMaterial({ map: wallTex, bumpMap: wallTex, bumpScale: .5, roughness: .9 }), cm = new T.MeshStandardMaterial({ map: concMap, bumpMap: concMap, bumpScale: 1, roughness: .95 });
  const wl = [], cl = [], lint = [], win = [], fl = grp === world ? 0 : 1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const ch = M.chAt(x, y, fl); if (ch === '#') ((hasCellar && y >= 13) ? cl : wl).push([x, y]); else if (ch === 'D') lint.push([x, y]); else if (ch === 'W') win.push([x, y]); }
  const geo = new T.BoxGeometry(C, WH, C), mtx = new T.Matrix4();
  for (const [list, mat] of [[wl, wm], [cl, cm]]) if (list.length) {
    const im = new T.InstancedMesh(geo, mat, list.length); list.forEach(([x, y], i) => { mtx.setPosition(M.center(x), WH / 2, M.center(y)); im.setMatrixAt(i, mtx); });
    im.castShadow = true; im.receiveShadow = true; grp.add(im);
  }
  const lg = new T.BoxGeometry(C, 1.1, C), li = new T.InstancedMesh(lg, wm, lint.length);
  lint.forEach(([x, y], i) => { mtx.setPosition(M.center(x), WH - .55, M.center(y)); li.setMatrixAt(i, mtx); }); li.castShadow = true; li.receiveShadow = true; grp.add(li);
  // windows: figure out which side faces open space (same neighbour-scan idea as the wall decals below) so the glass/backdrop face outward correctly
  for (const [x, y] of win) {
    let dx = 0, dz = 0;
    for (const [ddx, ddz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!M.solid(x + ddx, y + ddz, { cellar: true, gate: false }, fl)) { dx = ddx; dz = ddz; break; }
    if (!dx && !dz) dz = 1; // fully enclosed window (shouldn't normally happen) — just pick a facing so it still renders
    grp.add(buildWindow(x, y, dx, dz, C, WH, wm));
  }
  return wm;
}
function buildWorld() {
  const W = M.W, H = M.H, C = M.CELL, WH = M.WALL_H;
  const cel = new T.Mesh(new T.PlaneGeometry(W * C, 4 * C), new T.MeshStandardMaterial({ map: concFloor, bumpMap: concFloor, bumpScale: .8, roughness: .9 }));
  cel.rotation.x = -Math.PI / 2; cel.position.set(W * C / 2, .01, 14 * C + C); cel.receiveShadow = true; world.add(cel);
  const wm = buildFloorShell(world, W, H, C, WH, floorMap, wallMap, ceilMap, true);
  // E cell lintel + side
  const el = new T.Mesh(new T.BoxGeometry(C, 1.1, C), wm); el.position.set(M.center(24), WH - .55, M.center(7)); world.add(el);
  // furniture
  for (const p of M.PROPS) if (!p.floor) world.add(G.buildProp(p, woodMap));
  // upper floor shell + furniture (uses the same floor/wall textures so it still feels like the same house)
  buildFloorShell(world2, W, H, C, WH, floorMap, wallMap, ceilMap, false);
  for (const p of M.PROPS) if (p.floor === 1) world2.add(G.buildProp(p, woodMap));
  // staircase: a real U-shaped flight (up, 180° landing, up again) spanning the gap to the next floor,
  // built from the exact same geometry shared/map.js's stairProgress() uses, so the visible steps and
  // the player's walk-up-them height always agree. Replaces the old single straight/floating run.
  { const ST = M.STAIRS, halfW = ST.runW / 2, flightAX = -ST.gap / 2, flightBX = ST.gap / 2;
    const z0 = -ST.runLen / 2, z1 = z0 + ST.runLen, landZ = z1 + ST.landingLen, landingH = ST.runLen / M.STAIRS_SPAN * M.FLOOR_H;
    const stepMat = new T.MeshStandardMaterial({ map: woodMap, color: 0x5a4028, roughness: .8 });
    const railMat = new T.MeshStandardMaterial({ color: 0x2a1c12, roughness: .7 });
    const g = new T.Group(); g.position.set(ST.x, 0, ST.z);
    const nSteps = 14, stepD = ST.runLen / nSteps;
    // flight A: climbs from floor height 0 up to landingH as dz goes z0 -> z1
    for (let i = 0; i < nSteps; i++) {
      const stepY = (i + 1) / nSteps * landingH;
      const s = new T.Mesh(new T.BoxGeometry(ST.runW, stepY, stepD + .05), stepMat);
      s.position.set(flightAX, stepY / 2, z0 + stepD * (i + .5)); s.castShadow = s.receiveShadow = true; g.add(s);
    }
    // landing: a flat platform at landingH, spanning both flights + the gap between them
    const landing = new T.Mesh(new T.BoxGeometry(ST.gap + ST.runW, landingH, ST.landingLen), stepMat);
    landing.position.set(0, landingH / 2, z1 + ST.landingLen / 2); landing.castShadow = landing.receiveShadow = true; g.add(landing);
    // flight B: climbs from landingH up to FLOOR_H as dz goes z1(top of landing side) back down to z0 (mirrors flight A, offset to the other side of the gap)
    for (let i = 0; i < nSteps; i++) {
      const stepY = landingH + (i + 1) / nSteps * (M.FLOOR_H - landingH);
      const s = new T.Mesh(new T.BoxGeometry(ST.runW, stepY, stepD + .05), stepMat);
      s.position.set(flightBX, stepY / 2, z1 - stepD * (i + .5)); s.castShadow = s.receiveShadow = true; g.add(s);
    }
    // railings: outer edge of each flight + around the landing
    const railH = 0.95;
    for (const [rx, rz0, rz1] of [[flightAX - halfW, z0, z1], [flightBX + halfW, z0, z1]]) {
      const rail = new T.Mesh(new T.BoxGeometry(.07, railH, rz1 - rz0 + .3), railMat);
      rail.position.set(rx, (rx < 0 ? landingH : M.FLOOR_H) / 2 + railH / 2 - 0.1, (rz0 + rz1) / 2);
      rail.rotation.x = rx < 0 ? -Math.atan2(landingH, ST.runLen) : Math.atan2(M.FLOOR_H - landingH, ST.runLen);
      g.add(rail);
    }
    const landRail = new T.Mesh(new T.BoxGeometry(ST.gap + ST.runW + .3, railH, .07), railMat);
    landRail.position.set(0, landingH + railH / 2, landZ); g.add(landRail);
    dyn.stairs = g; world.add(g);
  }
  // fuse box
  { const g = new T.Group(); g.position.set(6, 1.5, 24.2); const m = new T.MeshStandardMaterial({ color: 0x555a5c, metalness: .7, roughness: .5 });
    g.add(new T.Mesh(new T.BoxGeometry(.9, 1.1, .25), m)); const door = new T.Mesh(new T.BoxGeometry(.8, 1, .05), new T.MeshStandardMaterial({ color: 0x3a3e40, metalness: .6, roughness: .6 })); door.position.z = .14; g.add(door);
    dyn.ledMat = new T.MeshBasicMaterial({ color: 0xff2200 }); const led = new T.Mesh(new T.SphereGeometry(.05, 8, 8), dyn.ledMat); led.position.set(.25, .35, .18); g.add(led);
    const gs = G.glowSprite(0xff2200, .6, glowTx); gs.position.set(.25, .35, .22); g.add(gs); dyn.ledGlow = gs; world.add(g); }
  // cellar door
  { const g = new T.Group(); g.position.set(38, 1.7, 54); const wd = new T.MeshStandardMaterial({ map: woodMap, color: 0x9a7a5a, roughness: .8 }), ir = new T.MeshStandardMaterial({ color: 0x2a2a2c, metalness: .8, roughness: .5 });
    g.add(new T.Mesh(new T.BoxGeometry(4, 3.4, .35), wd)); for (const y of [-1.1, 0, 1.1]) { const b = new T.Mesh(new T.BoxGeometry(4.02, .16, .4), ir); b.position.y = y; g.add(b); }
    const lock = new T.Mesh(new T.BoxGeometry(.4, .5, .2), new T.MeshStandardMaterial({ color: 0xb08a3a, metalness: .9, roughness: .3 })); lock.position.set(0, -.2, -.25); g.add(lock);
    g.children.forEach(c => { c.castShadow = true; c.receiveShadow = true; }); dyn.cellarDoor = g; world.add(g); }
  // gate (iron bars)
  { const g = new T.Group(); g.position.set(96.45, 0, 30); const ir = new T.MeshStandardMaterial({ color: 0x1c1d1f, metalness: .85, roughness: .45 });
    for (let i = 0; i < 15; i++) { const b = new T.Mesh(new T.CylinderGeometry(.05, .05, 3.5, 8), ir); b.position.set(0, 1.75, -1.9 + i * .27); b.castShadow = true; g.add(b); }
    for (const y of [.4, 1.8, 3.2]) { const b = new T.Mesh(new T.BoxGeometry(.12, .12, 4), ir); b.position.set(0, y, 0); g.add(b); }
    dyn.gate = g; world.add(g);
    const bd = new T.Mesh(new T.PlaneGeometry(6, 3.6), new T.MeshBasicMaterial({ map: G.tex(G.forestTexture()), fog: false })); bd.rotation.y = -Math.PI / 2; bd.position.set(99.8, 1.8, 30); world.add(bd);
    const ml = new T.PointLight(0x7a9aff, .7, 16, 2); ml.position.set(97.8, 2, 30); world.add(ml); }
  // lamps (powered on by the fuse box)
  [28, 50, 72].forEach(x => {
    const l = new T.PointLight(0xffc880, 0, 26, 1.6); l.position.set(x, 3, 28); world.add(l); lights.lamps.push(l);
    const b = new T.Mesh(new T.SphereGeometry(.18, 12, 12), new T.MeshBasicMaterial({ color: 0x332a1a })); b.position.copy(l.position); world.add(b); dyn.lampMeshes.push(b);
  });
  const cl2 = new T.PointLight(0xff8040, 0, 22, 1.6); cl2.position.set(50, 2.8, 58); world.add(cl2); lights.lamps.push(cl2); // cellar lamp (lit when unlocked)
  // wall decals
  const words = ["DON'T BLINK", 'HUSH', 'HE SLEEPS BELOW', 'SHE HEARS YOU', 'RUN', 'LEAVE', 'HELP US', 'LOOK AT IT', 'FOUR WAYS OUT'], cand = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (M.chAt(x, y) === '.') for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (M.chAt(x + dx, y + dz) === '#') cand.push([x, y, dx, dz]);
  cand.sort(() => Math.random() - .5);
  cand.slice(0, 34).forEach(([x, y, dx, dz], i) => {
    const word = i < 12, tx = G.tex(word ? G.decalTexture(words[i % words.length]) : G.handprintTexture());
    const pl = new T.Mesh(new T.PlaneGeometry(word ? 2.4 : .8, word ? 1.2 : .8), new T.MeshBasicMaterial({ map: tx, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    const off = (Math.random() - .5) * 2.6, hy = word ? 1.8 : 1 + Math.random() * 1.3;
    pl.position.set(M.center(x) + dx * (M.CELL / 2 - .03) + (dz ? off : 0), hy, M.center(y) + dz * (M.CELL / 2 - .03) + (dx ? off : 0)); pl.rotation.y = Math.atan2(-dx, -dz);
    pl.material.color.setScalar(.55); world.add(pl);
  });
  // pickups (each placed into the group matching its floor, so it rises/falls with the right storey)
  for (const o of M.OBJECTS) if (['fuse', 'key', 'crank', 'charm'].includes(o.type)) {
    const g = G.buildPickup(o.type, glowTx); g.position.set(o.x, .9, o.z); g.userData.base = .9;
    (o.floor === 1 ? world2 : world).add(g); dyn.pick.set(o.id, g);
  }
  // monsters (the Watcher lives in its own group since it roams the upper floor, not world/world2 — positioned each frame)
  for (const t of ['vesper', 'child', 'grimm', 'watcher']) {
    const g = G.buildMonster(t, glowTx); g.visible = false; scene.add(g);
    S.mons[t] = { g, x: 0, z: 0, yaw: 0, mode: 0, fz: 0, mv: 0, st: 0, step: 0, lx: 0, lz: 0, init: false, lastMode: 0, floor: 0, seen: false, lit: 0 };
  }
  // flashlight + bubble
  const fl = new T.SpotLight(0xfff0d0, 2.2, 38, .5, .55, 1.1); fl.castShadow = !LOW; fl.shadow.mapSize.set(1024, 1024); fl.shadow.bias = -.0006; fl.shadow.camera.near = .2; fl.shadow.camera.far = 40;
  scene.add(fl, fl.target); lights.fl = fl;
  lights.bubble = new T.PointLight(0x6a7ab0, .32, 7, 2); scene.add(lights.bubble);
  for (let i = 0; i < 3; i++) { const s = new T.SpotLight(0xffe8c0, 0, 14, .45, .8, 1.4); scene.add(s, s.target); lights.remote.push(s); }
  // dust motes
  const n = 260, pos = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) pos[i] = (Math.random() - .5) * 14;
  const dg = new T.BufferGeometry(); dg.setAttribute('position', new T.BufferAttribute(pos, 3));
  dyn.dust = new T.Points(dg, new T.PointsMaterial({ size: .09, map: glowTx, color: 0xb0b8d0, transparent: true, opacity: .28, depthWrite: false, sizeAttenuation: true, blending: T.AdditiveBlending })); dyn.dust.frustumCulled = false; scene.add(dyn.dust);
}
buildWorld();
const faces = {}; for (const t of ['vesper', 'child', 'grimm', 'watcher']) faces[t] = G.renderFace(t);

// remote avatars (see G.buildAvatar for the model)
function makeAvatar(info) {
  const av = G.buildAvatar(info, glowTx);
  av.lamp.material.opacity = .5;
  const nm = G.nameSprite(info.name, info.color); nm.position.y = 2.15; av.g.add(nm);
  scene.add(av.g);
  return { ...av, nm, x: 0, z: 0, yaw: 0, pitch: 0, st: 0, fl: 1, mv: 0, crouch: 0, walk: 0, step: 0, prog: 0, init: false, cr: 0 };
}

// =========================================================== snapshot handling
function onSnap(m) {
  for (const r of m.p) {
    const [id, x, z, yaw, pitch, st, fl, prog, by, floor] = r;
    if (id === S.me) {
      if (L.fresh) { L.x = x; L.z = z; L.yaw = yaw; L.floor = floor || 0; L.fresh = false; }
      if (st === 1 && L.state === 0) { L.pitch = -0.4; }
      L.state = st; L.prog = prog; L.by = by || 0; L.floor = floor || 0; continue;
    }
    let p = S.players.get(id); const info = S.info.get(id) || { name: 'Player', color: '#ccc' };
    if (!p) { p = makeAvatar(info); S.players.set(id, p); }
    if (!p.init) { p.x = x; p.z = z; p.init = true; }
    Object.assign(p, { tx: x, tz: z, tyaw: yaw, pitch, st, fl: fl & 1, mv: (fl >> 2) & 1, crouch: (fl >> 1) & 1, prog, floor: floor || 0 });
  }
  for (const id of [...S.players.keys()]) if (!m.p.some(r => r[0] === id)) { scene.remove(S.players.get(id).g); S.players.delete(id); if (S.spec === id) S.spec = null; }
  S.monRows = m.m;
  for (const r of m.m) {
    const [type, x, z, yaw, mode, fz, mv, stun, floor, seen, repelled] = r;
    const mo = S.mons[type]; if (!mo) continue;
    if (!mo.init) { mo.x = x; mo.z = z; mo.lx = x; mo.lz = z; mo.init = true; mo.g.visible = true; }
    mo.tx = x; mo.tz = z; mo.tyaw = yaw; mo.mode = mode; mo.fz = fz; mo.mv = mv; mo.stun = stun;
    mo.floor = floor || 0; mo.seen = !!seen; mo.litFlee = !!repelled;
  }
  const tm = m.tm, key = JSON.stringify(tm); S.team = tm; S.taken = new Set(m.tk); S.dark = m.dk;
  if (key !== S.lastTeam) { S.lastTeam = key; applyTeam(); }
}
function applyTeam() {
  const T_ = S.team;
  dyn.cellarDoor.visible = !T_.ce; dyn.gateTarget = T_.ga ? 3.8 : 0;
  dyn.ledMat.color.setHex(T_.pw ? 0x22ff66 : 0xff2200); dyn.ledGlow.material.color.setHex(T_.pw ? 0x22ff66 : 0xff2200);
  lights.amb.intensity = T_.pw ? 1.4 : .9;
  updateStageHud();
}
function startGame() {
  S.phase = 'play'; L.fresh = true; L.state = 0; L.stam = 100; L.vx = L.vz = 0; L.fl = 1; L.pitch = 0; L.floor = 0;
  for (const p of S.players.values()) scene.remove(p.g); S.players.clear();
  for (const t in S.mons) { S.mons[t].init = false; S.mons[t].g.visible = false; S.mons[t].seen = false; S.mons[t].litFlee = false; }
  S.team = { f: 0, k: 0, c: 0, pw: 0, ce: 0, ga: 0, al: 0, ch: 0 }; S.taken = new Set(); S.lastTeam = ''; dyn.gate.position.y = 0; dyn.gateTarget = 0; dyn.cellarDoor.visible = true;
  lights.lamps.forEach(l => l.intensity = 0); applyTeam();
  S.setOpen = false; $('settings').classList.add('hidden'); MM.seen.clear(); MM.mode = 0; $('revp').classList.add('hidden'); S.spec = null; S.specOn = false; $('spec').classList.add('hidden'); $('wp').innerHTML = ''; wpPool.length = 0; lastLoc = '';
  const unl = !S.cfg.sprintLimit; $('stam').style.display = unl ? 'none' : ''; lights.fl.distance = 38 * S.cfg.flashlight;
  for (const o of S.objs) { const pk = dyn.pick.get(o.id); if (pk) { pk.position.x = o.x; pk.position.z = o.z; pk.visible = true; } }
  $('lobby').classList.add('hidden'); $('end').classList.add('hidden'); $('hud').classList.remove('hidden'); $('down').classList.add('hidden');
  $('click').classList.remove('hidden'); sfx.init(); resize();
  setTimeout(() => toast('Find 3 fuses. Restore the power.', 4500), 1200);
}
function onOver(m) {
  S.phase = 'over'; if (document.pointerLockElement) document.exitPointerLock();
  setTimeout(() => {
    $('end').classList.remove('hidden', 'win', 'lose'); $('end').classList.add(m.win ? 'win' : 'lose'); $('click').classList.add('hidden');
    $('endt').textContent = m.win ? 'YOU ESCAPED' : 'THE HOUSE KEEPS YOU';
    $('endlist').innerHTML = m.results.map(r => `<li style="color:${r.state === 'escaped' ? '#7c7' : '#c55'}">${r.name} — ${r.state === 'escaped' ? 'escaped' : 'did not make it'}</li>`).join('');
    $('btn-again').classList.toggle('hidden', S.me !== S.host);
  }, m.win ? 600 : 1800);
}

// =========================================================== events (sounds, scares)
let scare = null, flashT = 0;
function jump(type, full, intensity = 1) { scare = { type, full, t: 0, dur: full ? 1.7 : 0.6, ox: (Math.random() - .5) * .5, oy: (Math.random() - .5) * .3, i: intensity }; L.shake = Math.max(L.shake, full ? 1 : .5 * intensity); }
const posOf = e => ({ x: e.x, y: 1.4, z: e.z });
const distTo = (x, z) => Math.hypot(x - L.x, z - L.z);
function onEv(e) {
  const nm = id => (S.info.get(id) || {}).name || 'Someone';
  switch (e.k) {
    case 'caught':
      if (e.pid === S.me) { jump(e.m, true); sfx.scream(1); flashT = 1; toast(`${MON[e.m]} got you!`, 3500, '#e33'); $('down').innerHTML = 'YOU ARE DOWN<small>Wait for a teammate to revive you...<br>[SPACE] spectate teammates</small>'; $('down').style.color = ''; $('down').classList.remove('hidden'); S.specOn = false; }
      else { // multiplayer jump scare: everyone sees/hears the monster lunge
        const d = distTo(e.x, e.z), v = clamp(1.2 - d / 40, .35, 1); jump(e.m, false, v); sfx.stinger(.5 * v); sfx.scream(.35 * v);
        toast(`${nm(e.pid)} was caught by ${MON[e.m]}!`, 3200, '#e55');
      } break;
    case 'scare':
      if (e.kind === 'face') { jump(e.m, false, 1.2); sfx.stinger(.8); sfx.whisper(null, 1.2); }
      else if (e.kind === 'dark') { sfx.flicker(); sfx.slam(posOf(e), .8); lightsOut = 5.5; }
      else if (e.kind === 'bang') { sfx.slam(posOf(e), 1); L.shake = Math.max(L.shake, .3); }
      else if (e.kind === 'eyes') { trigFx('eyes'); sfx.whisper(posOf(e), 1.2); }
      else if (e.kind === 'shadow') { trigFx('shadow'); sfx.stinger(.45); }
      else if (e.kind === 'static') { trigFx('static', e.m); sfx.stinger(.6); sfx.flicker(); }
      else sfx.whisper(posOf(e), 1.4);
      break;
    case 'sound': {
      const p = posOf(e), d = distTo(e.x, e.z), v = clamp(1.3 - d / 60, .3, 1);
      ({ hum: () => sfx.hum(p), musicbox: () => sfx.musicbox(p), roar: () => { sfx.roar(p, v); L.shake = Math.max(L.shake, v * .4); }, growl: () => sfx.growl(p, v), thump: () => sfx.thump(p, 1.2), screech: () => { sfx.screech(p, v); }, hiss: () => sfx.hiss(p, v) })[e.s]?.(); break;
    }
    case 'pickup': sfx.pickup(); toast(e.what === 'fuse' ? `${nm(e.pid)} found a fuse (${e.n}/3)` : e.what === 'key' ? `${nm(e.pid)} found the brass key` : e.what === 'charm' ? `${nm(e.pid)} found the Warded Charm — The Watcher senses it now.` : `${nm(e.pid)} took the gate crank! Get to the gate!`, 3000, e.what === 'charm' ? '#9dffa0' : '#e8c26a'); break;
    case 'power': sfx.chime(); sfx.flicker(); flashT = .3; toast('POWER RESTORED — the house stirs... they are faster now.', 4500, '#7be88a'); break;
    case 'cellar': sfx.creak(null, 2); sfx.growl(null, .8); sfx.slam(null, .6); toast('The cellar is open. Something below wakes up.', 4500, '#e86a6a'); break;
    case 'gate': sfx.chime(); toast('THE GATE IS OPEN — RUN!', 5000, '#7be88a'); break;
    case 'alarm': toast('THE ALARM! Everything is coming for the gate!', 5000, '#e33'); break;
    case 'escaped': toast(e.pid === S.me ? 'YOU ESCAPED!' : `${nm(e.pid)} escaped!`, 4000, '#7be88a'); if (e.pid === S.me) { $('down').innerHTML = 'YOU ESCAPED<small>Spectating your teammates...</small>'; $('down').classList.remove('hidden'); $('down').style.color = '#7c7'; S.specOn = true; } break;
    case 'revived': sfx.chime(); toast(`${nm(e.by)} revived ${nm(e.pid)}`, 2600, '#7be88a'); if (e.pid === S.me) { $('down').classList.add('hidden'); L.pitch = 0; S.specOn = false; } break;
  }
}
let lightsOut = 0;

// =========================================================== HUD
let toastTimer = 0;
function toast(s, ms = 3000, col = '#d9d2c3') { const t = $('toast'); t.textContent = s; t.style.color = col; t.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), ms); }
function updateStageHud() {
  const t = S.team, done = [t.pw, t.ce, t.c, t.ga], cur = done.findIndex(d => !d);
  const txt = [`Restore the power — find 3 fuses (${t.f}/3), fix the fuse box`, 'Find the brass key and unlock the cellar', 'Retrieve the gate crank from the cellar', 'Crank the gate open and ESCAPE'];
  const hasCharm = S.objs.some(o => o.type === 'charm');
  $('stage').innerHTML = `<div class="t">ESCAPE — 4 STAGES</div>` + txt.map((s, i) => `<div class="s ${done[i] ? 'done' : i === cur ? 'cur' : ''}">${i + 1}. ${s}</div>`).join('') +
    (hasCharm ? `<div class="s side ${t.ch ? 'done' : ''}">★ Optional — the Warded Charm is somewhere upstairs</div>` : '') +
    `<div class="inv">FUSES ${t.f}/3 · KEY ${t.k ? '✔' : '—'} · CRANK ${t.c ? '✔' : '—'}${hasCharm ? ' · CHARM ' + (t.ch ? '✔' : '—') : ''}</div>`;
}
function updatePlayersHud() {
  let h = `<div><span class="dot" style="color:#fff;background:#fff"></span>You ${L.state === 1 ? '<span class="dn">DOWN</span>' : L.state === 2 ? '<span class="es">ESCAPED</span>' : ''}</div>`;
  for (const [id, p] of S.players) { const i = S.info.get(id) || {}; h += `<div><span class="dot" style="color:${i.color};background:${i.color}"></span>${i.name || '?'} ${p.st === 1 ? '<span class="dn">DOWN</span>' : p.st === 2 ? '<span class="es">ESCAPED</span>' : ''}</div>`; }
  if ($('plr').dataset.h !== h) { $('plr').innerHTML = h; $('plr').dataset.h = h; }
}

// =========================================================== input
function specCycle(dir) {
  const ids = [...S.players].filter(([, p]) => p.st === 0).map(([id]) => id); if (!ids.length) { S.spec = null; return; }
  const i = ids.indexOf(S.spec); S.spec = ids[(i < 0 ? (dir > 0 ? 0 : ids.length - 1) : i + dir + ids.length) % ids.length];
}
addEventListener('keydown', e => {
  if (S.phase === 'play' && e.code === 'KeyM' && !e.repeat) MM.mode = (MM.mode + 1) % 3;
  if (S.phase === 'play' && L.state !== 0 && !e.repeat) {
    if (e.code === 'Space' && L.state === 1) { S.specOn = !S.specOn; if (S.specOn) specCycle(1); $('down').classList.toggle('hidden', S.specOn); }
    else if (S.specOn && (e.code === 'KeyD' || e.code === 'ArrowRight' || e.code === 'KeyE')) specCycle(1);
    else if (S.specOn && (e.code === 'KeyA' || e.code === 'ArrowLeft' || e.code === 'KeyQ')) specCycle(-1);
  }
  keys[e.code] = true; if (e.code === 'KeyF' && !e.repeat && S.phase === 'play' && L.state === 0) { L.fl ^= 1; sfx.click(); } if (['Space', 'Tab'].includes(e.code)) e.preventDefault(); });
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
$('click').onclick = () => { sfx.init(); canvas.requestPointerLock(); };
document.addEventListener('pointerlockchange', () => {
  S.locked = document.pointerLockElement === canvas;
  if (S.phase === 'play') $('click').classList.toggle('hidden', S.locked);
});
document.addEventListener('mousedown', e => { if (S.locked && S.specOn && L.state !== 0 && e.button === 0) specCycle(1); });
document.addEventListener('mousemove', e => { if (!S.locked || L.state === 2 || (L.state === 1 && S.specOn)) return; L.yaw -= e.movementX * .0022; L.pitch = clamp(L.pitch - e.movementY * .0022, L.state === 1 ? -1 : -1.45, 1.45); });

// =========================================================== per-frame logic
let sendT = 0, useSend = 0, specTarget = null, lastLoc = '', locTimer = 0;
const wpPool = [];
function updateLocal(dt) {
  const T_ = S.team, st = { cellar: !!T_.ce, gate: !!T_.ga };
  const alive = L.state === 0 && S.locked && !L.fresh;
  let fwd = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0), side = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
  L.crouch = alive && (keys.KeyC || keys.ControlLeft) ? 1 : 0;
  const len = Math.hypot(fwd, side) || 1; fwd /= len; side /= len;
  const unl = !S.cfg.sprintLimit, drain = 100 / S.cfg.sprintSecs;
  const wantSprint = alive && keys.ShiftLeft && fwd > 0 && !L.crouch && (unl || L.stam > 4);
  const speed = (L.crouch ? 1.7 : wantSprint ? 5.5 : 3.3) * S.cfg.playerSpeed;
  const fx_ = -Math.sin(L.yaw), fz_ = -Math.cos(L.yaw), rx = Math.cos(L.yaw), rz = -Math.sin(L.yaw);
  const tvx = alive ? (fx_ * fwd + rx * side) * speed : 0, tvz = alive ? (fz_ * fwd + rz * side) * speed : 0;
  L.vx = lerp(L.vx, tvx, Math.min(1, dt * 10)); L.vz = lerp(L.vz, tvz, Math.min(1, dt * 10));
  const sp = Math.hypot(L.vx, L.vz); L.mv = sp > .4 ? 1 : 0; L.sp = wantSprint && L.mv ? 1 : 0;
  if (L.sp && !unl) { L.stam = Math.max(0, L.stam - drain * dt); L.stamT = 1.2; } else { L.stamT -= dt; if (L.stamT < 0) L.stam = Math.min(100, L.stam + 16 * dt); }
  const p = M.resolve(L.x + L.vx * dt, L.z + L.vz * dt, .4, st, true, L.floor); L.x = p.x; L.z = p.z;
  // stairs: real U-shaped flight, walked continuously rather than teleported across a trigger circle.
  // stairProgress() gives 0 (bottom) .. 1 (top) from the player's position relative to the stairwell;
  // L.stairY blends smoothly from 0 to FLOOR_H as they walk it, so the camera actually climbs the steps.
  // The discrete L.floor flag (used for which floor's walls/collision/visibility apply, and for what we
  // tell the server) only flips once past the midpoint — same authoritative behaviour as before, just
  // driven by real walking progress instead of a same-spot proximity circle.
  if (S.cfg.upstairs) {
    const prog = M.stairProgress(L.x - M.STAIRS.x, L.z - M.STAIRS.z);
    if (prog) {
      L.onStairs = true;
      const wantFloor = prog.frac >= 0.5 ? 1 : 0;
      if (wantFloor !== L.floor && wantFloor !== L.lastStairFloor) { L.floor = wantFloor; L.lastStairFloor = wantFloor; }
      else if (wantFloor === L.floor) L.lastStairFloor = wantFloor;
      // stairY is relative to L.floor's own base height: below the midpoint it's how far up from floor 0's
      // level we are; above the midpoint it's how far still below floor 1's level we are (counted down from FLOOR_H)
      L.stairY = prog.frac * M.FLOOR_H - L.floor * M.FLOOR_H;
    } else {
      L.onStairs = false; L.lastStairFloor = -1; L.stairY = 0;
    }
  } else { L.onStairs = false; L.stairY = 0; }
  L.step += sp * dt; if (L.step > (L.sp ? 1.9 : L.crouch ? 1.3 : 1.7) * S.cfg.playerSpeed && L.mv) { L.step = 0; sfx.step(L.crouch ? .03 : L.sp ? .14 : .08); }
  L.bob += sp * dt * 1.9; L.eye = lerp(L.eye, L.state === 1 ? .35 : L.crouch ? 1.08 : EYE_STAND, Math.min(1, dt * 8));
  $('stam').firstElementChild.style.width = L.stam + '%'; $('stam').firstElementChild.style.background = L.stam < 22 ? '#a33' : '#c9a96a';

  // interaction target
  let best = null, bd = 99;
  if (L.state === 0) {
    for (const o of S.objs) {
      if ((o.floor || 0) !== L.floor) continue;
      if (['fuse', 'key', 'crank', 'charm'].includes(o.type) && S.taken.has(o.id)) continue; if ((o.type === 'fusebox' && T_.pw) || (o.type === 'cellar' && T_.ce) || (o.type === 'gate' && T_.ga)) continue;
      const d = Math.hypot(o.x - L.x, o.z - L.z); if (d > 3.4 || d >= bd) continue;
      let txt = '', ok = true;
      if (o.type === 'fuse') txt = `Hold E — take fuse (${T_.f}/3)`; else if (o.type === 'key') txt = 'Hold E — take the brass key'; else if (o.type === 'crank') txt = 'Hold E — take the gate crank'; else if (o.type === 'charm') txt = 'Hold E — take the Warded Charm';
      else if (o.type === 'fusebox') { ok = T_.f >= 3; txt = ok ? 'Hold E — repair the fuse box' : `Fuse box — needs 3 fuses (${T_.f}/3)`; }
      else if (o.type === 'cellar') { ok = !!T_.k; txt = ok ? 'Hold E — unlock the cellar door' : 'Locked cellar door — needs a key'; }
      else if (o.type === 'gate') { ok = T_.pw && T_.c; txt = !T_.pw ? 'Gate motor dead — restore power' : !T_.c ? 'Gate jammed — needs the crank' : 'Hold E — CRANK THE GATE OPEN (loud!)'; }
      bd = d; best = { id: o.id, txt, ok };
    }
    for (const [id, pl] of S.players) if (pl.st === 1 && (pl.floor || 0) === L.floor) { const d = Math.hypot(pl.x - L.x, pl.z - L.z); if (d < 3.2 && d < bd) { bd = d; best = { id: 'revive:' + id, txt: `Hold E — revive ${(S.info.get(id) || {}).name}`, ok: true }; } }
  }
  L.target = best; $('prompt').textContent = best && alive ? best.txt : '';
  const using = best && best.ok && alive && keys.KeyE;
  useSend -= dt; if (using && useSend <= 0) { send({ t: 'use', id: best.id }); useSend = .1; }
  const pb = $('prog'); const show = using && L.prog > 0; pb.classList.toggle('hidden', !show); if (show) pb.firstElementChild.style.width = (L.prog * 100) + '%';

  sendT -= dt; if (sendT <= 0 && S.phase === 'play' && !L.fresh) { sendT = .05; send({ t: 's', x: +L.x.toFixed(2), z: +L.z.toFixed(2), yaw: +L.yaw.toFixed(3), pitch: +L.pitch.toFixed(3), fl: L.fl, c: L.crouch, mv: L.mv, sp: L.sp }); }
}

function poseAvatar(p, dt) {
  const down = p.st === 1, mv = p.mv && !down, k = Math.min(1, dt * 10);
  p.g.visible = p.st !== 2; p.g.position.set(p.x, (p.floor || 0) * M.FLOOR_H, p.z); p.g.rotation.y = p.yaw + Math.PI;
  p.cr = lerp(p.cr, p.crouch && !down ? 1 : 0, Math.min(1, dt * 9)); const c = p.cr;
  p.walk += mv ? dt * (c > .5 ? 6 : 9) : 0;
  const sw = mv ? Math.sin(p.walk) * lerp(.8, .4, c) : 0, lean = p.kind === 0 ? 0 : c * .6;
  p.rig.rotation.x = lerp(p.rig.rotation.x, down ? -Math.PI / 2 : 0, k); p.rig.position.y = lerp(p.rig.position.y, down ? .17 : 0, k);
  if (p.kind === 0) p.rig.scale.y = lerp(1, .8, c); // the bean has no legs: it just hunkers down
  else { // humanoids: bend knees, drop the hips, lean the torso forward (no squashing)
    const hipY = lerp(.88, .58, c);
    for (const [hip, knee, sg] of [[p.hipL, p.kneeL, 1], [p.hipR, p.kneeR, -1]]) {
      const s = sw * sg; hip.position.y = hipY; hip.rotation.x = lerp(s, -1.25 + s * .3, c); knee.rotation.x = lerp(Math.max(0, s) * .9, 1.4, c);
    }
    p.upper.position.y = hipY; p.upper.rotation.x = lean;
  }
  p.armL.rotation.x = -sw * .8 - lean * .5;
  const lit = !!p.fl && !down, pt = clamp(p.pitch || 0, -1, 1);
  p.armR.rotation.x = lerp(p.armR.rotation.x, lit ? -Math.PI / 2 - pt * .9 - lean : sw * .8 - lean * .5, k);
  p.head.rotation.x = -clamp(p.pitch || 0, -.9, .9) * (down ? 0 : 1) - lean;
  p.beam.visible = p.lamp.visible = lit; p.nm.position.y = down ? .9 : lerp(2.15, 1.75, c);
  p.ring.material.opacity = down ? .5 + Math.sin(performance.now() / 200) * .3 : 0;
}
function updateRemote(dt) {
  const k = Math.min(1, dt * 12); let li = 0;
  const near = [...S.players.values()].sort((a, b) => Math.hypot(a.x - V.x, a.z - V.z) - Math.hypot(b.x - V.x, b.z - V.z));
  for (const p of near) {
    p.x = lerp(p.x, p.tx ?? p.x, k); p.z = lerp(p.z, p.tz ?? p.z, k); p.yaw = lerpAng(p.yaw, p.tyaw ?? p.yaw, k);
    poseAvatar(p, dt); const down = p.st === 1;
    if (p.mv && !down) { p.step += dt; if (p.step > (p.crouch ? .8 : .55)) { p.step = 0; sfx.step(p.crouch ? .04 : .1, { x: p.x, y: .1, z: p.z }); } }
    if (p.fl && !down && p.st === 0 && li < 3 && p !== specTarget && (p.floor || 0) === (V.floor || 0)) {
      const sl = lights.remote[li++], y = p.crouch ? .85 : 1.4, dx = -Math.sin(p.yaw), dz = -Math.cos(p.yaw), cp = Math.cos(p.pitch || 0);
      sl.position.set(p.x + dx * .3, y, p.z + dz * .3); sl.target.position.set(p.x + dx * 8 * cp, y + Math.sin(p.pitch || 0) * 8, p.z + dz * 8 * cp); sl.intensity = .6;
    }
  }
  for (; li < 3; li++) lights.remote[li].intensity = 0;
}

function updateMonsters(dt, t) {
  let nearest = 99, chaseNear = 0; const k = Math.min(1, dt * 10);
  for (const type in S.mons) {
    const m = S.mons[type]; if (!m.init) continue;
    m.x = lerp(m.x, m.tx, k); m.z = lerp(m.z, m.tz, k); m.yaw = lerpAng(m.yaw, m.tyaw, k);
    m.g.position.set(m.x, (m.floor || 0) * M.FLOOR_H, m.z); m.g.rotation.y = m.yaw + Math.PI;
    m.g.userData.anim(t, m.mv && !m.stun, m.fz, type === 'watcher' && m.litFlee);
    const sameFloor = (m.floor || 0) === (V.floor || 0);
    const d = Math.hypot(m.x - V.x, m.z - V.z); if (sameFloor) { nearest = Math.min(nearest, d); if (m.mode === 2 && d < 35) chaseNear = 1; }
    const moved = Math.hypot(m.x - m.lx, m.z - m.lz); m.lx = m.x; m.lz = m.z;
    if (m.mv && !m.stun && !m.fz && sameFloor) { m.step += moved; const gap = type === 'grimm' ? 2.2 : type === 'child' ? .9 : type === 'watcher' ? 1.1 : 1.4; if (m.step > gap) { m.step = 0; sfx.step(type === 'grimm' ? .55 : type === 'child' ? .12 : type === 'watcher' ? .18 : .22, { x: m.x, y: .1, z: m.z }, type === 'grimm'); } }
    m.lastMode = m.mode;
  }
  const f = clamp((24 - nearest) / 22, 0, 1) * (chaseNear ? 1.15 : 1); L.fear = lerp(L.fear, clamp(f, 0, 1), Math.min(1, dt * 3));
}

// location name (bottom centre), spectate bar
let locPend = '', locPendT = 0, specTxt = '';
function updateHudExtras(dt) {
  const el = $('loc');
  if (!S.cfg.locNames) { el.textContent = ''; lastLoc = ''; }
  else {
    const n = M.locName(V.x, V.z);
    if (n !== lastLoc) { if (n !== locPend) { locPend = n; locPendT = 0; } locPendT += dt; if (locPendT > .25 || !lastLoc) { lastLoc = n; el.textContent = n; el.classList.remove('show'); void el.offsetWidth; el.classList.add('show'); } }
    else locPend = n;
  }
  const sp = $('spec'), on = !!specTarget || (S.specOn && L.state !== 0);
  sp.classList.toggle('hidden', !on);
  if (on) {
    const nm = specTarget ? ((S.info.get(S.spec) || {}).name || '?') : '—';
    const txt = `SPECTATING <b>${nm}</b> &nbsp;·&nbsp; [A / D] or click: switch` + (L.state === 1 ? ' &nbsp;·&nbsp; [SPACE]: stop' : '');
    if (txt !== specTxt) { specTxt = txt; sp.innerHTML = txt; }
  }
  // revive progress for the player being revived
  const rv = $('revp'), beingRevived = L.state === 1 && L.prog > 0;
  rv.classList.toggle('hidden', !beingRevived);
  if (beingRevived) { rv.firstElementChild.textContent = `BEING REVIVED${L.by ? ' BY ' + ((S.info.get(L.by) || {}).name || '').toUpperCase() : ''}`; rv.lastElementChild.firstElementChild.style.width = (L.prog * 100) + '%'; }
  if (L.state === 2 && !$('down').classList.contains('hidden') && !L.escHide) { L.escHide = setTimeout(() => { $('down').classList.add('hidden'); L.escHide = 0; }, 3500); }
}
// what the team should be looking for right now (used by waypoint markers + minimap)
function objectiveList() {
  const t = S.team, out = [], get = id => S.objs.find(o => o.id === id), add = (o, label) => o && out.push({ o, label });
  if (!t.pw) { for (const o of S.objs) if (o.type === 'fuse' && !S.taken.has(o.id)) add(o, 'FUSE'); if (t.f >= 3) add(get('fusebox'), 'FUSE BOX'); }
  else if (!t.ce) add(t.k ? get('cellar') : get('key'), t.k ? 'CELLAR DOOR' : 'KEY');
  else if (!t.c) add(get('crank'), 'CRANK'); else if (!t.ga) add(get('gate'), 'GATE');
  return out;
}
// ---- minimap: north-up, fog of war ("explored") or whole house ("full"). M cycles small -> big -> hidden.
const MM = { mode: 0, seen: new Set(), t: 0, w: 0 };
const ROOM_LABELS = [[14, 12], [42, 12], [78, 12], [14, 44], [42, 44], [78, 44], [50, 28], [50, 60]];
function updateMinimap(dt) {
  const cv = $('mini'), kind = S.cfg.minimap;
  if (kind === 'off' || MM.mode === 2) { cv.classList.add('hidden'); return; }
  cv.classList.remove('hidden'); cv.classList.toggle('big', MM.mode === 1);
  const cs = MM.mode === 1 ? 22 : 8, W = M.W, H = M.H, w = W * cs, h = H * cs;
  if (MM.w !== w) { MM.w = w; cv.width = w; cv.height = h; cv.style.width = w + 'px'; cv.style.height = h + 'px'; }
  const st = { cellar: !!S.team.ce, gate: !!S.team.ga }, vf = V.floor || 0;
  const seenKey = MM.seen; // one shared "seen" set per floor, keyed so floor 2 cells never collide with floor 1 cells
  const cellKey = (cx, cy) => vf * W * H + cy * W + cx;
  MM.t -= dt; if (MM.t <= 0) { // reveal what the viewed player can see, on their current floor
    MM.t = .2; const pcx = M.cellOf(V.x), pcy = M.cellOf(V.z);
    for (let cy = pcy - 3; cy <= pcy + 3; cy++) for (let cx = pcx - 3; cx <= pcx + 3; cx++) {
      if (cx < 0 || cy < 0 || cx >= W || cy >= H || seenKey.has(cellKey(cx, cy))) continue;
      if ((cx === pcx && cy === pcy) || M.hasLOS(V.x, V.z, M.center(cx), M.center(cy), st, vf)) seenKey.add(cellKey(cx, cy));
    }
  }
  const x = cv.getContext('2d'), full = kind === 'full', vis = (cx, cy) => full || seenKey.has(cellKey(cx, cy));
  x.clearRect(0, 0, w, h); x.fillStyle = 'rgba(6,5,5,.78)'; x.fillRect(0, 0, w, h);
  for (let cy = 0; cy < H; cy++) for (let cx = 0; cx < W; cx++) {
    if (!vis(cx, cy)) continue; const ch = M.chAt(cx, cy, vf);
    x.fillStyle = ch === '#' ? '#2a211b' : ch === 'D' ? '#7a5632' : ch === 'L' ? (st.cellar ? '#6a4a22' : '#a07a1a') : ch === 'E' ? (st.gate ? '#2a7a3a' : '#8a2a2a') : ch === 'U' ? '#8a6a3a' : cy >= 14 ? '#343a40' : '#4a3f33';
    x.fillRect(cx * cs, cy * cs, cs, cs);
  }
  if (cs > 10) { x.font = '11px Georgia'; x.textAlign = 'center'; x.fillStyle = 'rgba(230,220,200,.75)'; for (const [lx, lz] of ROOM_LABELS) if (vis(M.cellOf(lx), M.cellOf(lz))) x.fillText(M.locName(lx, lz, vf).toUpperCase(), lx / M.CELL * cs, lz / M.CELL * cs); }
  const px = v => v / M.CELL * cs, r = Math.max(2.5, cs * .28), tNow = performance.now();
  for (const o of S.objs) if ((o.type === 'fusebox' || o.type === 'gate') && (o.floor || 0) === vf && vis(M.cellOf(o.x), M.cellOf(o.z))) { x.fillStyle = o.type === 'gate' ? '#e0605a' : '#9aa4aa'; x.fillRect(px(o.x) - r * .6, px(o.z) - r * .6, r * 1.2, r * 1.2); }
  if (S.cfg.tips === 'markers' || S.cfg.tips === 'both') for (const it of objectiveList()) {
    if ((it.o.floor || 0) !== vf) continue;
    x.save(); x.translate(px(it.o.x), px(it.o.z)); x.rotate(Math.PI / 4); x.fillStyle = '#e8c26a'; x.strokeStyle = '#000'; x.lineWidth = 1; x.fillRect(-r * .8, -r * .8, r * 1.6, r * 1.6); x.strokeRect(-r * .8, -r * .8, r * 1.6, r * 1.6); x.restore();
  }
  for (const [id, p] of S.players) {
    if (p.st === 2 || (p.floor || 0) !== vf) continue; const col = (S.info.get(id) || {}).color || '#ccc', X = px(p.x), Y = px(p.z);
    if (p.st === 1) { x.strokeStyle = '#ff4040'; x.lineWidth = 2; x.beginPath(); x.arc(X, Y, r * (1.4 + Math.sin(tNow / 180) * .4), 0, 7); x.stroke(); }
    x.fillStyle = p.st === 1 ? '#ff4040' : col; x.strokeStyle = '#000'; x.lineWidth = 1; x.beginPath(); x.arc(X, Y, r, 0, 7); x.fill(); x.stroke();
  }
  // shared monster sightings: if ANY teammate currently sees a monster, a faint pulsing mark shows on everyone's minimap (on the floor it's on)
  for (const type in S.mons) { const m = S.mons[type]; if (m.seen && (m.floor || 0) === vf) { const X = px(m.x), Y = px(m.z); x.strokeStyle = 'rgba(220,60,60,.85)'; x.lineWidth = 1.4; x.beginPath(); x.arc(X, Y, r * (1.1 + Math.sin(tNow / 140) * .5), 0, 7); x.stroke(); } }
  // you (or the player you spectate): an arrow showing where you face
  const yaw = specTarget ? specTarget.yaw : L.yaw, fx_ = -Math.sin(yaw), fz_ = -Math.cos(yaw), X = px(V.x), Y = px(V.z), ar = r * 1.5;
  x.fillStyle = '#fff'; x.strokeStyle = '#000'; x.lineWidth = 1.5; x.beginPath();
  x.moveTo(X + fx_ * ar, Y + fz_ * ar); x.lineTo(X - fx_ * ar * .6 - fz_ * ar * .7, Y - fz_ * ar * .6 + fx_ * ar * .7); x.lineTo(X - fx_ * ar * .6 + fz_ * ar * .7, Y - fz_ * ar * .6 - fx_ * ar * .7); x.closePath(); x.fill(); x.stroke();
  x.strokeStyle = 'rgba(120,40,40,.6)'; x.lineWidth = 1; x.strokeRect(.5, .5, w - 1, h - 1);
}
const _wv = new T.Vector3();
function updateWaypoints() {
  const list = [];
  if (!specTarget && L.state === 0 && !L.fresh) {
    for (const [id, p] of S.players) if (p.st === 1) list.push({ x: p.x, y: 1.1, z: p.z, cls: 'rev', label: `REVIVE ${(S.info.get(id) || {}).name || ''}` });
    if (S.cfg.tips === 'markers' || S.cfg.tips === 'both') for (const it of objectiveList()) list.push({ x: it.o.x, y: it.o.type === 'fusebox' ? 1.6 : 1.1, z: it.o.z, cls: 'obj', label: it.label });
    // a monster someone ELSE currently has eyes on briefly shows for everyone, so the team can react together even off-screen
    for (const type in S.mons) { const m = S.mons[type]; if (m.seen && (m.floor || 0) === (V.floor || 0)) list.push({ x: m.x, y: 1.5, z: m.z, cls: 'mon', label: `${MON[type] || type} SPOTTED` }); }
  }
  camera.updateMatrixWorld(true); const W = innerWidth, H = innerHeight; let n = 0;
  for (const it of list) {
    let el = wpPool[n]; if (!el) { el = document.createElement('div'); el.innerHTML = '<i></i><span></span>'; $('wp').appendChild(el); wpPool[n] = el; }
    n++; _wv.set(it.x, it.y, it.z).project(camera);
    let x = _wv.x, y = _wv.y; const behind = _wv.z > 1; if (behind) { x = -x; y = -y; }
    const m = Math.max(Math.abs(x), Math.abs(y), .001); if (behind || m > .9) { x *= .9 / m; y *= .9 / m; }
    el.style.display = ''; el.style.left = ((x * .5 + .5) * W) + 'px'; el.style.top = ((-y * .5 + .5) * H * .94 + H * .02) + 'px';
    const cls = 'wp ' + it.cls; if (el.className !== cls) el.className = cls;
    const txt = `${it.label} · ${Math.round(Math.hypot(it.x - L.x, it.z - L.z))}m`; if (el.lastChild.textContent !== txt) el.lastChild.textContent = txt;
  }
  for (; n < wpPool.length; n++) wpPool[n].style.display = 'none';
}

// extra visual jump-scares (client-side overlays, triggered by server 'scare' events)
let fxs = null; const nz = document.createElement('canvas'); nz.width = 192; nz.height = 108; const nzx = nz.getContext('2d'), nzd = nzx.createImageData(192, 108);
function trigFx(kind, m) {
  const monPool = Object.keys(S.mons);
  fxs = { kind, m: m || monPool[Math.floor(Math.random() * monPool.length)] || 'vesper', t: 0, dur: kind === 'eyes' ? 3 : kind === 'shadow' ? 1.4 : .8, side: Math.random() < .5 ? -1 : 1,
    pairs: Array.from({ length: 1 + Math.floor(Math.random() * 3) }, () => ({ x: .12 + Math.random() * .76, y: .3 + Math.random() * .35, s: .6 + Math.random() * .9, d: Math.random() * .7 })) };
  L.shake = Math.max(L.shake, .2);
}
function drawFx(x, W, H, dt) {
  if (!fxs) return; fxs.t += dt; const k = fxs.t / fxs.dur; if (k >= 1) { fxs = null; return; }
  if (fxs.kind === 'eyes') { // pairs of glowing eyes watching from the dark
    for (const e of fxs.pairs) {
      const lt = fxs.t - e.d; if (lt < 0) continue;
      const open = (Math.sin(lt * 9) > -.85 ? 1 : .1) * (lt > 1.8 ? Math.max(0, 1 - (lt - 1.8) / .12) : 1) * Math.min(1, lt * 3); if (open <= .02) continue;
      const r = Math.min(W, H) * .03 * e.s;
      for (const sx of [-1, 1]) {
        const cx = e.x * W + sx * r * 2.4, cy = e.y * H, g = x.createRadialGradient(cx, cy, 0, cx, cy, r * 2.6);
        g.addColorStop(0, `rgba(255,235,160,${.95 * open})`); g.addColorStop(.25, `rgba(255,90,20,${.7 * open})`); g.addColorStop(1, 'rgba(255,0,0,0)');
        x.fillStyle = g; x.beginPath(); x.arc(cx, cy, r * 2.6, 0, 7); x.fill(); x.fillStyle = `rgba(0,0,0,${.9 * open})`; x.fillRect(cx - r * .12, cy - r * .9, r * .24, r * 1.8);
      }
    }
  } else if (fxs.kind === 'shadow') { // a tall silhouette sprints across the edge of vision
    const px = (fxs.side > 0 ? k : 1 - k) * W * 1.3 - W * .15, base = H * 1.02, h = H * .85, w = h * .13, fade = Math.sin(Math.PI * Math.min(1, k * 1.05));
    x.save(); x.globalAlpha = .95 * fade; x.fillStyle = '#000'; x.strokeStyle = '#000'; x.lineCap = 'round';
    x.beginPath(); x.ellipse(px, base - h * .9, w * .5, w * .62, 0, 0, 7); x.fill();
    x.beginPath(); x.moveTo(px - w * .55, base - h * .8); x.lineTo(px + w * .55, base - h * .8); x.lineTo(px + w * .9, base); x.lineTo(px - w * .9, base); x.fill();
    x.lineWidth = w * .16; const sw = Math.sin(fxs.t * 18) * h * .06;
    for (const s of [-1, 1]) { x.beginPath(); x.moveTo(px + s * w * .5, base - h * .76); x.lineTo(px + s * w * 1.1, base - h * .4 + s * sw); x.lineTo(px + s * w * 1.2, base - h * .12 - s * sw); x.stroke(); }
    x.fillStyle = '#fff'; for (const s of [-1, 1]) { x.beginPath(); x.arc(px + s * w * .17, base - h * .91, w * .05, 0, 7); x.fill(); }
    x.restore();
  } else { // static burst with a flash of a face
    for (let i = 0; i < nzd.data.length; i += 4) { const v = Math.random() * 255; nzd.data[i] = nzd.data[i + 1] = nzd.data[i + 2] = v; nzd.data[i + 3] = 255; }
    nzx.putImageData(nzd, 0, 0); x.imageSmoothingEnabled = false; x.globalAlpha = .6 * (1 - k * .6); x.drawImage(nz, 0, 0, W, H);
    if (k > .15 && k < .6 && Math.random() < .75) { x.globalAlpha = .65; const sz = Math.min(W, H) * 1.1; x.drawImage(faces[fxs.m], W / 2 - sz / 2, H / 2 - sz / 2, sz, sz); }
    x.globalAlpha = 1; x.fillStyle = 'rgba(255,255,255,.22)'; for (let i = 0; i < 4; i++) x.fillRect(0, Math.random() * H, W, 2 + Math.random() * 9);
  }
}

function drawScare(dt) {
  const c = $('scare'), x = c.getContext('2d'), W = c.width, H = c.height; x.clearRect(0, 0, W, H); drawFx(x, W, H, dt);
  if (!scare) return; scare.t += dt; const k = scare.t / scare.dur; if (k >= 1) { scare = null; return; }
  const sh = scare.full ? 26 : 12;
  let a, sc;
  if (scare.full) { sc = .55 + .95 * Math.min(1, k * 5) + k * .25; a = k < .78 ? 1 : 1 - (k - .78) / .22; x.fillStyle = `rgba(0,0,0,${.96 * a})`; x.fillRect(0, 0, W, H); }
  else { sc = .45 + .5 * Math.min(1, k * 3); a = (k < .7 ? .85 : 1 - (k - .7) / .3) * .75 * Math.min(1, scare.i); }
  const sz = Math.min(W, H) * sc * 1.25, dx = (Math.random() - .5) * sh * (1 - k * .5), dy = (Math.random() - .5) * sh * (1 - k * .5);
  x.globalAlpha = a; x.drawImage(faces[scare.type], W / 2 - sz / 2 + dx + (scare.full ? 0 : scare.ox * W * .5), H / 2 - sz / 2 + dy + (scare.full ? 0 : scare.oy * H * .5), sz, sz); x.globalAlpha = 1;
  if (Math.random() < .1) { x.globalCompositeOperation = 'difference'; x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.globalCompositeOperation = 'source-over'; }
  if (scare.t < .12) { x.fillStyle = 'rgba(255,0,0,.45)'; x.fillRect(0, 0, W, H); }
}

let tPrev = performance.now(), tAcc = 0, fps = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(.05, (now - tPrev) / 1000); tPrev = now; tAcc += dt;
  if (S.phase !== 'play' && S.phase !== 'over') return;
  const t = now / 1000;
  // spectating: a downed / escaped player can watch a living teammate
  specTarget = null;
  if (S.phase === 'play' && L.state !== 0 && S.specOn) {
    let sp = S.players.get(S.spec); if (!sp || sp.st !== 0) { specCycle(1); sp = S.players.get(S.spec); }
    if (sp && sp.st === 0) specTarget = sp;
  }
  if (L.state === 0 && S.specOn) S.specOn = false;
  V.x = specTarget ? specTarget.x : L.x; V.z = specTarget ? specTarget.z : L.z; V.floor = specTarget ? (specTarget.floor || 0) : (L.floor || 0);
  if (S.phase === 'play') { updateLocal(dt); updateRemote(dt); updateMonsters(dt, t); updatePlayersHud(); }
  else { updateRemote(dt); updateMonsters(dt, t); }
  if (specTarget) specTarget.g.visible = false;
  // camera
  const sk = L.shake; L.shake = Math.max(0, L.shake - dt * 1.4);
  if (specTarget) {
    const sp = specTarget; L.specEye = lerp(L.specEye || EYE_STAND, sp.crouch ? 1.08 : EYE_STAND, Math.min(1, dt * 8)); L.specBob = (L.specBob || 0) + (sp.mv ? dt * 6 : 0);
    camera.position.set(sp.x, (sp.floor || 0) * M.FLOOR_H + L.specEye + Math.sin(L.specBob * 2) * .03 * (sp.mv ? 1 : 0), sp.z);
    camera.rotation.set((sp.pitch || 0) + (Math.random() - .5) * sk * .08, sp.yaw + (Math.random() - .5) * sk * .08, (Math.random() - .5) * sk * .05);
  } else {
    const bob = Math.sin(L.bob * 2) * .035 * (L.mv ? 1 : 0);
    camera.position.set(L.x, (L.floor || 0) * M.FLOOR_H + (L.onStairs ? L.stairY : 0) + L.eye + bob, L.z); camera.rotation.set(L.pitch + (Math.random() - .5) * sk * .08, L.yaw + (Math.random() - .5) * sk * .08, Math.sin(L.bob) * .006 + (L.state === 1 ? Math.sin(t) * .05 : 0) + (Math.random() - .5) * sk * .05);
  }
  if (S.phase === 'play') { updateHudExtras(dt); updateWaypoints(); updateMinimap(dt); }
  // flashlight
  lightsOut = Math.max(0, lightsOut - dt); S.dark = S.dark || lightsOut > 0;
  const dir = new T.Vector3(); camera.getWorldDirection(dir);
  const fl = lights.fl; fl.position.copy(camera.position); fl.target.position.copy(camera.position).addScaledVector(dir, 10);
  const FLM = S.cfg.flashlight; let inten = (specTarget ? specTarget.fl : (L.fl && L.state !== 2)) ? 2.2 * FLM : 0;
  if (lightsOut > 0) inten *= Math.random() < .35 ? .6 : (Math.random() < .5 ? 0 : .1);
  else if (L.fear > .55) inten *= .65 + Math.random() * .35 * (1.3 - L.fear);
  fl.intensity = inten; lights.bubble.position.copy(camera.position); lights.bubble.intensity = lightsOut > 0 ? 0 : .32;
  lights.amb.intensity = (S.team.pw ? 1.4 : .9) * (lightsOut > 0 ? .2 : 1);
  const lamp = S.team.pw ? 1 : 0; lights.lamps.forEach((l, i) => { const on = i < 3 ? lamp : S.team.ce ? 1 : 0; l.intensity = on * (lightsOut > 0 ? 0 : (.9 + Math.sin(t * 13 + i * 3) * .08 * (Math.random() < .03 ? 5 : 1))); });
  dyn.lampMeshes.forEach(b => b.material.color.setHex(lamp ? 0xffd890 : 0x2a2418));
  // dynamic world bits
  for (const [id, g] of dyn.pick) { g.visible = !S.taken.has(id); g.position.y = g.userData.base + Math.sin(t * 2 + g.position.x) * .08; g.rotation.y = t; }
  if (dyn.gate) { dyn.gate.position.y = lerp(dyn.gate.position.y, dyn.gateTarget || 0, dt * 1.5); }
  // dust follows player
  dyn.dust.position.set(Math.round(L.x / 14) * 14, 1.6 + (L.floor || 0) * M.FLOOR_H, Math.round(L.z / 14) * 14); dyn.dust.rotation.y = t * .01;
  // audio
  sfx.listener(camera.position.x, camera.position.y, camera.position.z, L.yaw); if (S.phase === 'play') sfx.heartbeat(dt, L.fear); if (S.team.al && sfx.ctx) sfx.alarm(sfx.ctx.currentTime);
  // fx uniforms
  flashT = Math.max(0, flashT - dt * 2.2); fx.time.value = t % 100; fx.fear.value = clamp(L.fear + (L.state === 1 ? .4 : 0) + (S.team.al ? .15 + Math.sin(t * 6) * .1 : 0), 0, 1);
  fx.aber.value = Math.max(L.shake * .8, scare ? 1 : 0, L.fear > .7 && Math.random() < .08 ? 1 : 0); fx.flash.value = Math.min(.7, flashT * .6);
  renderer.setRenderTarget(rt); renderer.render(scene, camera); renderer.setRenderTarget(null); renderer.render(postScene, postCam);
  drawScare(dt);
}
renderColorSel(); buildPreview();
requestAnimationFrame(frame);
window.__g = { S, L, M, scene, camera, send, sfx, jump, startGame };
