// Procedural textures, props, the 3 monsters and jump-scare faces. Uses global THREE (r128).
const T = window.THREE;
const R = (a, b) => a + Math.random() * (b - a);
function cv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function tex(c, rx = 1, ry = 1, srgb = true) {
  const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8;
  if (srgb) t.encoding = T.sRGBEncoding; return t;
}
function speckle(ctx, w, h, n, a) { for (let i = 0; i < n; i++) { ctx.fillStyle = `rgba(${Math.random() < .5 ? '0,0,0' : '255,240,220'},${Math.random() * a})`; ctx.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2); } }
function stains(ctx, w, h, n) {
  for (let i = 0; i < n; i++) {
    const x = Math.random() * w, y = Math.random() * h, r = R(30, 120), g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(10,5,0,${R(.12, .35)})`); g.addColorStop(1, 'rgba(10,5,0,0)'); ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
}
export function woodTexture() {
  const c = cv(512, 512), x = c.getContext('2d'), pw = 64;
  for (let i = 0; i < 8; i++) {
    x.fillStyle = `hsl(${R(20, 30)},${R(28, 42)}%,${R(14, 24)}%)`; x.fillRect(i * pw, 0, pw, 512);
    for (let k = 0; k < 70; k++) {
      x.strokeStyle = `rgba(0,0,0,${R(.04, .16)})`; x.lineWidth = R(.5, 1.6); x.beginPath(); const gx = i * pw + R(2, pw - 2); x.moveTo(gx, 0);
      for (let y = 0; y <= 512; y += 64) x.lineTo(gx + R(-2, 2), y); x.stroke();
    }
    for (let k = 0; k < 2; k++) { const kx = i * pw + R(14, 50), ky = R(0, 512); x.strokeStyle = 'rgba(0,0,0,.35)'; for (let r = 2; r < 11; r += 3) { x.beginPath(); x.ellipse(kx, ky, r * .7, r * 1.6, 0, 0, 7); x.stroke(); } }
    x.fillStyle = 'rgba(0,0,0,.8)'; x.fillRect(i * pw, 0, 2, 512); x.fillRect(i * pw + pw - 1, 0, 1, 512);
    const sy = R(0, 512); x.fillStyle = 'rgba(0,0,0,.55)'; x.fillRect(i * pw, sy, pw, 2);
  }
  stains(x, 512, 512, 12); speckle(x, 512, 512, 4000, .25);
  return c;
}
export function wallTexture() {
  const c = cv(512, 512), x = c.getContext('2d'); x.fillStyle = '#2d3a2f'; x.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 512; i += 32) { x.fillStyle = i % 64 ? 'rgba(255,255,255,.03)' : 'rgba(0,0,0,.08)'; x.fillRect(i, 0, 32, 330); }
  x.strokeStyle = 'rgba(180,200,150,.13)'; x.lineWidth = 1.5;
  for (let gy = 10; gy < 330; gy += 56) for (let gx = 16; gx < 512; gx += 64) {
    x.beginPath(); x.moveTo(gx, gy - 18); x.quadraticCurveTo(gx + 14, gy, gx, gy + 18); x.quadraticCurveTo(gx - 14, gy, gx, gy - 18); x.stroke();
    x.beginPath(); x.arc(gx, gy, 4, 0, 7); x.stroke(); x.beginPath(); x.moveTo(gx + 32, gy + 28); x.lineTo(gx + 32, gy + 10); x.stroke();
  }
  x.fillStyle = '#2a1c14'; x.fillRect(0, 330, 512, 182); // wainscot
  for (let i = 0; i < 4; i++) { const px = 8 + i * 128; x.strokeStyle = 'rgba(0,0,0,.6)'; x.lineWidth = 4; x.strokeRect(px, 352, 112, 140); x.strokeStyle = 'rgba(255,220,170,.08)'; x.lineWidth = 2; x.strokeRect(px + 8, 360, 96, 124); }
  x.fillStyle = '#3a281c'; x.fillRect(0, 322, 512, 12); x.fillStyle = 'rgba(0,0,0,.6)'; x.fillRect(0, 334, 512, 4);
  x.fillStyle = '#2a1a12'; x.fillRect(0, 0, 512, 22); x.fillStyle = 'rgba(0,0,0,.5)'; x.fillRect(0, 22, 512, 4);
  stains(x, 512, 512, 18);
  for (let i = 0; i < 9; i++) { const dx = R(0, 512); x.fillStyle = 'rgba(60,6,6,.28)'; x.fillRect(dx, R(0, 150), R(2, 5), R(30, 150)); } // drips
  for (let i = 0; i < 6; i++) { x.fillStyle = `rgba(190,185,160,${R(.05, .12)})`; x.beginPath(); const px = R(0, 480), py = R(30, 300); x.moveTo(px, py); x.lineTo(px + R(10, 40), py + R(-10, 30)); x.lineTo(px + R(0, 20), py + R(20, 50)); x.fill(); } // peeling
  speckle(x, 512, 512, 6000, .22);
  return c;
}
export function concreteTexture() {
  const c = cv(512, 512), x = c.getContext('2d'); x.fillStyle = '#3a3b3b'; x.fillRect(0, 0, 512, 512);
  speckle(x, 512, 512, 14000, .4); stains(x, 512, 512, 20);
  x.strokeStyle = 'rgba(0,0,0,.55)'; x.lineWidth = 1.5;
  for (let i = 0; i < 9; i++) { x.beginPath(); let px = R(0, 512), py = R(0, 512); x.moveTo(px, py); for (let k = 0; k < 8; k++) { px += R(-30, 30); py += R(5, 40); x.lineTo(px, py); } x.stroke(); }
  x.strokeStyle = 'rgba(0,0,0,.45)'; x.lineWidth = 2; for (let i = 0; i <= 512; i += 128) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 512); x.stroke(); x.beginPath(); x.moveTo(0, i); x.lineTo(512, i); x.stroke(); }
  return c;
}
export function ceilingTexture() {
  const c = cv(256, 256), x = c.getContext('2d'); x.fillStyle = '#1c1612'; x.fillRect(0, 0, 256, 256);
  speckle(x, 256, 256, 3000, .3); stains(x, 256, 256, 8); x.fillStyle = 'rgba(0,0,0,.5)'; x.fillRect(0, 0, 256, 6); x.fillRect(0, 0, 6, 256);
  return c;
}
export function decalTexture(word) {
  const c = cv(512, 256), x = c.getContext('2d'); x.clearRect(0, 0, 512, 256);
  x.font = 'bold 96px Georgia'; x.textAlign = 'center'; x.fillStyle = 'rgba(95,8,8,.9)'; x.shadowColor = 'rgba(60,0,0,.9)'; x.shadowBlur = 6; x.fillText(word, 256, 130);
  for (let i = 0; i < 18; i++) { const dx = R(20, 490); x.fillRect(dx, 110, R(2, 4), R(20, 110)); }
  return c;
}
export function handprintTexture() {
  const c = cv(128, 128), x = c.getContext('2d'); x.fillStyle = 'rgba(100,6,6,.85)';
  x.beginPath(); x.ellipse(64, 80, 24, 28, 0, 0, 7); x.fill();
  for (let i = 0; i < 5; i++) { const a = -0.9 + i * 0.45; x.save(); x.translate(64, 70); x.rotate(a); x.fillRect(-4, -62, 8, 46); x.restore(); }
  for (let i = 0; i < 6; i++) x.fillRect(R(30, 100), 100, 3, R(10, 28));
  return c;
}
export function forestTexture() {
  const c = cv(512, 256), x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#16233f'); g.addColorStop(.6, '#4a6a9a'); g.addColorStop(1, '#8aa6c8'); x.fillStyle = g; x.fillRect(0, 0, 512, 256);
  x.fillStyle = '#e8f0ff'; x.beginPath(); x.arc(380, 60, 24, 0, 7); x.fill();
  x.fillStyle = '#050a10';
  for (let i = 0; i < 26; i++) { const px = i * 21 + R(-8, 8), h = R(70, 190); x.beginPath(); x.moveTo(px - 24, 256); x.lineTo(px, 256 - h); x.lineTo(px + 24, 256); x.fill(); }
  x.fillRect(0, 232, 512, 24); return c;
}
export function glowTexture(inner = '255,255,255', outer = '255,255,255') {
  const c = cv(128, 128), x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, `rgba(${inner},1)`); g.addColorStop(.25, `rgba(${outer},.45)`); g.addColorStop(1, `rgba(${outer},0)`); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return c;
}
export function nameSprite(name, color) {
  const c = cv(256, 64), x = c.getContext('2d'); x.font = 'bold 34px Georgia'; x.textAlign = 'center'; x.fillStyle = 'rgba(0,0,0,.55)'; x.fillRect(0, 8, 256, 48);
  x.fillStyle = color; x.fillText(name, 128, 44);
  const s = new T.Sprite(new T.SpriteMaterial({ map: tex(c, 1, 1), transparent: true, depthWrite: false, fog: false })); s.scale.set(1.6, 0.4, 1); return s;
}
export { tex };

// ------------------------------------------------------------------ materials/helpers
const std = (color, o = {}) => new T.MeshStandardMaterial({ color, roughness: .85, metalness: 0, ...o });
function box(w, h, d, m, x = 0, y = 0, z = 0, cast = true) { const b = new T.Mesh(new T.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = cast; b.receiveShadow = true; return b; }
function cyl(rt, rb, h, m, seg = 14) { const b = new T.Mesh(new T.CylinderGeometry(rt, rb, h, seg), m); b.castShadow = true; b.receiveShadow = true; return b; }
function sph(r, m, sx = 1, sy = 1, sz = 1) { const b = new T.Mesh(new T.SphereGeometry(r, 20, 16), m); b.scale.set(sx, sy, sz); b.castShadow = true; return b; }
export function glowSprite(color, size, tx) { const s = new T.Sprite(new T.SpriteMaterial({ map: tx, color, blending: T.AdditiveBlending, transparent: true, depthWrite: false, fog: false })); s.scale.set(size, size, 1); return s; }

// ------------------------------------------------------------------ furniture
// Custom furniture exported from the editor as a .glb (see editor.js's "model:" export field).
// Files are expected at /models/<filename>, served statically by server.js. Loaded async since GLTF
// parsing can't be synchronous — buildProp() below returns the group immediately (so world.add(...)
// has something to attach right away) and this just fills it in once the model is ready.
let _gltfLoader = null;
function gltfLoader() { if (!_gltfLoader) _gltfLoader = new T.GLTFLoader(); return _gltfLoader; }
function loadGlbInto(group, file, w, d, h) {
  if (!T.GLTFLoader) { console.error('GLTFLoader not loaded — check index.html includes /vendor/GLTFLoader.js'); return; }
  gltfLoader().load(`/models/${file}`, gltf => {
    const model = gltf.scene;
    const box = new T.Box3().setFromObject(model);
    const size = box.getSize(new T.Vector3()), center = box.getCenter(new T.Vector3());
    // same normalize-to-footprint logic the editor preview uses, so in-game size/placement matches what was placed
    model.position.x -= center.x; model.position.z -= center.z; model.position.y -= box.min.y;
    const sx = size.x > 0.001 ? w / size.x : 1, sz = size.z > 0.001 ? d / size.z : 1, sy = size.y > 0.001 ? h / size.y : 1;
    model.scale.set(sx, sy, sz);
    model.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } });
    group.add(model);
  }, undefined, err => {
    console.error(`Could not load /models/${file}:`, err?.message || err);
    // fall back to a plain crate-ish box so the slot isn't invisible if the file is missing/corrupt
    group.add(box(w, h, d, std(0x5a4128, { roughness: .9 }), 0, h / 2, 0));
  });
}
export function buildProp(p, woodMap) {
  const g = new T.Group(); g.position.set(p.x, p.y || 0, p.z); g.rotation.y = p.rotY || 0;
  const wood = std(0x4a3222, { map: woodMap, roughness: .7 }), dark = std(0x1f1511), cloth = std(0x5a2a2e, { roughness: 1 }), pale = std(0x8d8577, { roughness: 1 });
  const { w, d, h } = p;
  if (p.model) { loadGlbInto(g, p.model, w, d, h); return g; } // custom model prop — skip the procedural switch below entirely
  switch (p.k) {
    case 'bed': g.add(box(w, .35, d, wood, 0, .3, 0), box(w - .15, .28, d - .2, pale, 0, .6, 0), box(w - .3, .12, .8, std(0xb8b0a0), 0, .78, -d / 2 + .6), box(w, 1.1, .15, wood, 0, .75, -d / 2)); break;
    case 'wardrobe': g.add(box(w, h, d, wood, 0, h / 2, 0), box(.05, h - .3, .04, dark, 0, h / 2, d / 2 + .02), box(.12, .12, .06, std(0x8a7a3a, { metalness: .8, roughness: .3 }), -.25, h / 2, d / 2 + .05), box(.12, .12, .06, std(0x8a7a3a, { metalness: .8, roughness: .3 }), .25, h / 2, d / 2 + .05)); break;
    case 'stand': g.add(box(w, h, d, wood, 0, h / 2, 0), cyl(.05, .05, .2, pale, 8)); g.children[1].position.y = h + .1; break;
    case 'shelf': {
      g.add(box(w, h, d, wood, 0, h / 2, 0)); const bm = [0x6a1a1a, 0x1a3a5a, 0x3a5a2a, 0x5a4a1a, 0x2a2a2a, 0x4a1a4a].map(c => std(c, { roughness: 1 }));
      for (let r = 0; r < 4; r++) { g.add(box(w - .1, .05, d + .02, dark, 0, .4 + r * .65, .01)); let bx = -w / 2 + .2; while (bx < w / 2 - .3) { const bw = R(.08, .22), bh = R(.3, .55); g.add(box(bw, bh, d * .7, bm[Math.floor(R(0, 6))], bx, .45 + r * .65 + bh / 2, d * .12, false)); bx += bw + .01; } } break;
    }
    case 'table': g.add(box(w, .1, d, wood, 0, h, 0)); for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(box(.12, h, .12, wood, sx * (w / 2 - .15), h / 2, sz * (d / 2 - .15))); g.add(box(w * .5, .02, d * .6, std(0x6a1a1a, { roughness: 1 }), 0, h + .06, 0)); break;
    case 'sofa': g.add(box(w, .45, d, cloth, 0, .3, 0), box(.35, .7, d, cloth, -w / 2 + .17, .6, 0), box(w, .25, .25, wood, 0, .1, 0)); g.add(box(.3, .3, d - .3, cloth, w / 2 - .15, .65, 0)); break;
    case 'piano': g.add(box(w, 1, d, std(0x0e0e10, { roughness: .3, metalness: .2 }), 0, .9, 0), box(.5, .08, d - .3, std(0xdcd8cc), -w / 2 - .22, .98, 0), box(w, .08, d, std(0x0a0a0c), 0, 1.45, 0)); for (const sz of [-1, 1]) g.add(box(.12, .5, .12, dark, 0, .25, sz * (d / 2 - .2))); break;
    case 'crib': g.add(box(w, .08, d, wood, 0, .5, 0)); for (let i = 0; i < 10; i++) { g.add(box(.04, .7, .04, wood, -w / 2 + .05 + i * (w - .1) / 9, .9, d / 2 - .03), box(.04, .7, .04, wood, -w / 2 + .05 + i * (w - .1) / 9, .9, -d / 2 + .03)); } g.add(box(w, .06, .06, wood, 0, 1.25, d / 2 - .03), box(w, .06, .06, wood, 0, 1.25, -d / 2 + .03), box(.06, 1, d, wood, -w / 2 + .03, .8, 0), box(.06, 1, d, wood, w / 2 - .03, .8, 0)); break;
    case 'chest': g.add(box(w, h * .7, d, wood, 0, h * .35, 0), box(.2, .2, .06, std(0x8a7a3a, { metalness: .8 }), 0, h * .6, d / 2 + .02)); break;
    case 'tub': g.add(box(w, h, d, std(0xbdbab0, { roughness: .35 }), 0, h / 2, 0), box(w - .3, .05, d - .3, std(0x14110f, { roughness: .2 }), 0, h + .001, 0)); break;
    case 'clock': g.add(box(w, h, d, wood, 0, h / 2, 0), cyl(.32, .32, .06, std(0xd8d0b8, { emissive: 0x1a1810 }), 20)); { const f = g.children[1]; f.rotation.x = Math.PI / 2; f.position.set(0, 2.3, d / 2 + .02); } g.add(box(.04, .45, .02, dark, 0, 1.2, d / 2 + .03)); break;
    case 'console': g.add(box(w, .08, d, wood, 0, h, 0)); for (const sx of [-1, 1]) g.add(box(.1, h, d - .1, wood, sx * (w / 2 - .1), h / 2, 0)); break;
    case 'crate': g.add(box(w, h, d, std(0x5a4128, { map: woodMap, roughness: .9 }), 0, h / 2, 0)); break;
    case 'barrel': g.add(cyl(.55, .5, h, std(0x4a3320, { map: woodMap }), 14)); g.children[0].position.y = h / 2; for (const y of [.2, h - .2]) { const r = new T.Mesh(new T.TorusGeometry(.55, .03, 6, 16), std(0x222222, { metalness: .7 })); r.rotation.x = Math.PI / 2; r.position.y = y; g.add(r); } break;
    default: g.add(box(w, h, d, wood, 0, h / 2, 0));
  }
  return g;
}

// ------------------------------------------------------------------ player avatar
// One polished survivor model (character select removed). Players only pick a colour for their jacket.
export const COLORS = ['#e8c26a', '#6ab7e8', '#e86a8f', '#7be88a', '#c28af0', '#f0955a', '#f0e6d0', '#8ad0c8'];
const COLOR_NAMES = { '#e8c26a': 'Amber', '#6ab7e8': 'Sky', '#e86a8f': 'Rose', '#7be88a': 'Moss', '#c28af0': 'Violet', '#f0955a': 'Rust', '#f0e6d0': 'Bone', '#8ad0c8': 'Teal' };
export const colorName = c => COLOR_NAMES[c] || 'Survivor';
// A flashlight beam cone whose brightness fades from the lens to nothing (additive blending => the far end vanishes).
function fadeCone(r, len) {
  const g = new T.ConeGeometry(r, len, 18, 1, true); g.translate(0, -len / 2, 0);
  const pos = g.attributes.position, col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) { const k = pos.getY(i) > -0.01 ? 1 : 0; col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = k; }
  g.setAttribute('color', new T.BufferAttribute(col, 3)); return g;
}
function addFlashlight(arm, y, glowTx) {
  const fl = new T.Group(); fl.position.set(0, y, 0); fl.add(cyl(.032, .04, .26, std(0x555a60, { metalness: .8, roughness: .35 }), 8));
  const lens = cyl(.05, .04, .05, std(0xfff0c0, { emissive: 0xffe9b8, emissiveIntensity: 1 }), 8); lens.position.y = -.15; fl.add(lens); arm.add(fl);
  const beam = new T.Mesh(fadeCone(1.0, 9), new T.MeshBasicMaterial({ color: 0xffe9b8, vertexColors: true, transparent: true, opacity: .2, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide })); beam.position.y = -.17; fl.add(beam);
  const lamp = glowSprite(0xffe9b8, .4, glowTx); lamp.position.y = -.2; lamp.material.opacity = .55; fl.add(lamp);
  return { beam, lamp };
}
// Jointed legs (thigh+knee) so crouching bends realistically instead of squashing. Simple hooded-jacket silhouette,
// no backpack, no oversized props — built to read clearly in the dark and to carry any jacket colour well.
export function buildAvatar(info, glowTx) {
  const col = new T.Color(info.color || '#e8c26a');
  const jacket = std(col, { roughness: .8 }), jacketDk = std(col.clone().multiplyScalar(.6), { roughness: .9 });
  const pants = std(0x332d28, { roughness: .95 }), boots = std(0x18140f, { roughness: .7 });
  const skin = std(0xd8bfa6, { roughness: .7 }), hairM = std(0x2a211c, { roughness: 1 });
  const g = new T.Group(), rig = new T.Group(); g.add(rig);
  const ring = new T.Mesh(new T.RingGeometry(.5, .6, 24), new T.MeshBasicMaterial({ color: 0xb11414, side: T.DoubleSide, transparent: true, opacity: 0 })); ring.rotation.x = -Math.PI / 2; ring.position.y = .05; g.add(ring);
  const upper = new T.Group(); rig.add(upper);
  const mkLeg = s => { const h = new T.Group(); h.position.set(s * .13, .9, 0); h.add(box(.18, .46, .2, pants, 0, -.23, 0)); const k = new T.Group(); k.position.y = -.46; k.add(box(.165, .44, .19, pants, 0, -.22, 0), box(.2, .1, .3, boots, 0, -.43, .05)); h.add(k); rig.add(h); return [h, k]; };
  const [hipL, kneeL] = mkLeg(-1), [hipR, kneeR] = mkLeg(1);
  upper.position.y = .9; // everything above the hips pivots here (torso lean when crouching)
  const tw = .46;
  upper.add(box(tw, .6, .28, jacket, 0, .34, 0));             // torso / jacket body
  upper.add(box(tw + .03, .14, .3, jacketDk, 0, .03, 0));      // jacket hem, slightly darker
  upper.add(box(.06, .62, .045, jacketDk, -tw / 2 + .04, .34, .145), box(.06, .62, .045, jacketDk, tw / 2 - .04, .34, .145)); // zipper trim lines
  upper.add(box(.08, .06, .05, std(0xc8b878, { metalness: .7, roughness: .4 }), 0, .62, .15)); // collar clasp
  const mkArm = s => { const a = new T.Group(); a.position.set(s * .29, .6, 0); a.add(box(.135, .56, .135, jacket, 0, -.27, 0)); const cuff = box(.145, .08, .145, jacketDk, 0, -.52, 0); a.add(cuff); const hand = sph(.065, skin); hand.position.y = -.6; a.add(hand); upper.add(a); return a; };
  const armL = mkArm(-1), armR = mkArm(1);
  const fl = addFlashlight(armR, -.64, glowTx);
  const head = new T.Group(); head.position.set(0, .66, 0); upper.add(head);
  const hm = sph(.145, skin, 1, 1.1, 1.05); hm.position.y = .15; head.add(hm);
  for (const s of [-1, 1]) { const e = sph(.022, std(0x050505), 1, 1.3, .6); e.position.set(s * .058, .16, .15); head.add(e); }
  const brow = box(.17, .02, .02, std(0x1a140f), 0, .22, .155); head.add(brow);
  // short, neutral hair (same for every player so only the jacket colour reads as identity)
  const crown = new T.Mesh(new T.SphereGeometry(.153, 14, 10, 0, Math.PI * 2, 0, Math.PI * .56), hairM); crown.scale.set(1, 1.05, 1.08); crown.position.set(0, .18, -.01); crown.castShadow = true; head.add(crown);
  head.add(box(.15, .09, .08, hairM, 0, .08, -.135)); // short nape
  return { g, rig, upper, torso: upper, hipL, hipR, kneeL, kneeR, armL, armR, head, beam: fl.beam, lamp: fl.lamp, ring, kind: 1 };
}

// ------------------------------------------------------------------ pickups
export function buildPickup(type, glowTx) {
  const g = new T.Group();
  if (type === 'fuse') {
    const glass = new T.Mesh(new T.CylinderGeometry(.09, .09, .5, 12), new T.MeshStandardMaterial({ color: 0xffd36a, emissive: 0xffa010, emissiveIntensity: 1.2, transparent: true, opacity: .85 }));
    glass.rotation.z = Math.PI / 2; g.add(glass);
    for (const s of [-1, 1]) { const c = cyl(.11, .11, .1, std(0xb08a3a, { metalness: .9, roughness: .3 })); c.rotation.z = Math.PI / 2; c.position.x = s * .28; g.add(c); }
    g.add(glowSprite(0xffb030, 1.6, glowTx));
  } else if (type === 'key') {
    const m = std(0xc8a24a, { metalness: .9, roughness: .3, emissive: 0x3a2a08 });
    const ring = new T.Mesh(new T.TorusGeometry(.14, .03, 8, 18), m); ring.position.x = -.28; g.add(ring);
    g.add(box(.5, .05, .05, m, 0, 0, 0)); g.add(box(.05, .15, .05, m, .2, -.08, 0)); g.add(box(.05, .1, .05, m, .3, -.06, 0)); g.add(glowSprite(0xffd060, 1.4, glowTx));
  } else if (type === 'charm') { // the Warded Charm: a small carved talisman on a cord, said to calm The Watcher
    const wood = std(0x6a4a28, { roughness: .8 }), silver = std(0xc8ccd0, { metalness: .85, roughness: .3, emissive: 0x151a1e });
    const disc = new T.Mesh(new T.CylinderGeometry(.16, .16, .035, 16), wood); disc.rotation.x = Math.PI / 2; g.add(disc);
    const rune = new T.Mesh(new T.TorusGeometry(.09, .012, 6, 14, Math.PI * 1.5), silver); rune.rotation.x = Math.PI / 2; rune.position.z = .02; g.add(rune);
    const ring = new T.Mesh(new T.TorusGeometry(.05, .012, 6, 12), silver); ring.position.y = .2; g.add(ring);
    g.add(glowSprite(0xd8ffe0, 1.4, glowTx));
  } else {
    const m = std(0x8a8d92, { metalness: .9, roughness: .35, emissive: 0x101010 });
    g.add(box(.7, .07, .07, m, 0, 0, 0), box(.07, .35, .07, m, .33, -.17, 0), box(.22, .1, .1, std(0x3a2a1a), -.3, 0, 0)); g.add(glowSprite(0x9ab8ff, 1.5, glowTx));
  }
  return g;
}

// ------------------------------------------------------------------ monsters
// Each returns a Group with userData.anim(t, moving, frozen) and userData.height.
export function buildMonster(type, glowTx) {
  const g = new T.Group(), body = new T.Group(); g.add(body);
  const eyeGlow = (c, sz) => glowSprite(c, sz, glowTx);
  if (type === 'vesper') {
    const skin = std(0xd8d0c0, { roughness: .6 }), dress = std(0x1a1218, { roughness: 1 }), hair = std(0xb8b8b4, { roughness: 1 });
    const skirt = cyl(.3, .85, 1.35, dress, 18); skirt.position.y = .68; body.add(skirt);
    const torso = cyl(.26, .32, .8, dress, 12); torso.position.y = 1.55; body.add(torso);
    const sh = new T.Group(); sh.position.set(0, 1.9, 0); body.add(sh);
    const head = sph(.2, skin, .85, 1.15, .95); head.position.set(0, .18, .08); sh.add(head);
    for (const s of [-1, 1]) { const eye = sph(.045, std(0x000000), 1, 1.3, .6); eye.position.set(s * .075, .2, .24); sh.add(eye); const gl = eyeGlow(0xfff2b0, .22); gl.position.set(s * .075, .2, .27); sh.add(gl); }
    const mouth = box(.14, .045, .03, std(0x120406), 0, .06, .26, false); sh.add(mouth);
    for (let i = 0; i < 6; i++) sh.add(box(.016, .03, .02, std(0xe8e4d0), -.055 + i * .022, .075, .27, false));
    const nose = new T.Mesh(new T.ConeGeometry(.03, .14, 6), skin); nose.position.set(0, .14, .27); nose.rotation.x = Math.PI / 2 + .3; sh.add(nose);
    for (let i = 0; i < 46; i++) { const a = R(-2.4, 2.4), l = R(.5, 1.3), s = box(.012, l, .012, hair, Math.sin(a) * .22, .3 - l / 2 + R(-.1, .05), -Math.cos(a) * .18 - .02, false); s.rotation.z = R(-.15, .15); sh.add(s); }
    const mkArm = (s) => { const a = new T.Group(); a.position.set(s * .33, 1.85, .05); const u = cyl(.045, .035, .75, skin, 8); u.position.y = -.37; a.add(u); const hand = sph(.06, skin); hand.position.y = -.78; a.add(hand); for (let i = 0; i < 4; i++) { const c = new T.Mesh(new T.ConeGeometry(.012, .2, 5), std(0x2a2018)); c.position.set(-.04 + i * .027, -.92, .02); c.rotation.x = Math.PI; a.add(c); } body.add(a); return a; };
    const armL = mkArm(-1), armR = mkArm(1);
    const cane = new T.Group(); cane.position.set(0, -.78, 0); cane.add(cyl(.02, .02, 1.5, std(0x2a1a10), 6)); const hook = new T.Mesh(new T.TorusGeometry(.12, .02, 6, 12, Math.PI * 1.3), std(0x2a1a10)); hook.position.y = .76; cane.children[0].position.y = -.2; hook.position.y = .55; cane.add(hook); armR.add(cane);
    body.rotation.x = .28; body.position.z = -.1;
    g.userData.anim = (t, mv) => { const k = mv ? Math.sin(t * 6) : 0; body.position.y = mv ? Math.abs(k) * .05 : Math.sin(t * 1.5) * .01; body.rotation.z = k * .05; armL.rotation.x = -.5 - k * .5; armR.rotation.x = -.3 + k * .3; sh.rotation.y = Math.sin(t * .8) * .25; sh.rotation.z = Math.sin(t * 1.1) * .08; };
    g.userData.height = 2.1;
  } else if (type === 'child') {
    const porcelain = std(0xf0ece4, { roughness: .18, metalness: .05 }), gown = std(0xc8c0b0, { roughness: 1 });
    const gw = new T.Mesh(new T.ConeGeometry(.42, .95, 14, 1, true), gown); gw.material.side = T.DoubleSide; gw.position.y = .5; gw.castShadow = true; body.add(gw);
    const torso = cyl(.16, .24, .4, gown, 10); torso.position.y = .85; body.add(torso);
    const sh = new T.Group(); sh.position.set(0, 1.15, 0); body.add(sh);
    const head = sph(.22, porcelain, 1, 1.05, 1); head.position.y = .2; sh.add(head);
    for (const s of [-1, 1]) { const e = sph(.065, std(0x000000), 1, 1.4, .5); e.position.set(s * .09, .22, .19); sh.add(e); const gl = eyeGlow(0x9fd0ff, .2); gl.position.set(s * .09, .22, .22); sh.add(gl); const tear = box(.012, .16, .01, std(0x050505), s * .09, .07, .205, false); sh.add(tear); const cheek = sph(.04, std(0xb05050), 1, .6, .3); cheek.position.set(s * .13, .12, .185); sh.add(cheek); }
    const sm = new T.Mesh(new T.TorusGeometry(.1, .008, 6, 20, Math.PI), std(0x100404)); sm.rotation.z = Math.PI; sm.position.set(0, .12, .205); sh.add(sm);
    for (let i = 0; i < 7; i++) sh.add(box(.006, .03, .006, std(0x100404), -.09 + i * .03, .105 - Math.abs(-.09 + i * .03) * .4, .21, false));
    for (const s of [-1, 1]) { const pt = box(.05, .4, .05, std(0x201208), s * .24, .05, -.02); pt.rotation.z = s * .25; sh.add(pt); const bow = sph(.05, std(0x8a1a1a)); bow.position.set(s * .2, .3, 0); sh.add(bow); }
    const mkArm = s => { const a = new T.Group(); a.position.set(s * .2, 1.0, 0); const u = cyl(.025, .02, .6, porcelain, 8); u.position.y = -.3; a.add(u); body.add(a); return a; };
    const armL = mkArm(-1), armR = mkArm(1);
    const bear = sph(.1, std(0x5a3a22, { roughness: 1 })); bear.position.set(0, -.6, .04); armL.add(bear);
    g.userData.anim = (t, mv, fz) => { if (fz) { armL.rotation.x = -1.4; armR.rotation.x = -1.4; sh.rotation.z = .35; sh.rotation.y = 0; body.position.y = 0; return; } const k = mv ? Math.sin(t * 14) : 0; body.position.y = mv ? Math.abs(k) * .08 : 0; armL.rotation.x = -1.2 + k * .4; armR.rotation.x = -1.2 - k * .4; sh.rotation.z = Math.sin(t * 3) * .1; sh.rotation.y = Math.sin(t * 2) * .2; };
    g.userData.height = 1.5;
  } else if (type === 'watcher') { // The Watcher: gaunt attic-dweller. WEAKNESS: a flashlight beam square on it makes it recoil and flee.
    const hide = std(0x454038, { roughness: .95 }), bone = std(0xcac2a8, { roughness: .5, metalness: .05 });
    const legs = cyl(.12, .16, 1.5, hide, 10); legs.position.y = .75; body.add(legs);
    const torso = cyl(.2, .26, .95, hide, 10); torso.position.y = 1.65; body.add(torso);
    for (let i = 0; i < 4; i++) { const r = new T.Mesh(new T.TorusGeometry(.19, .015, 5, 12), bone); r.position.y = 1.3 + i * .18; r.scale.set(1, 1, .82); body.add(r); } // exposed ribs through the hide
    const sh = new T.Group(); sh.position.set(0, 2.18, 0); body.add(sh);
    const headM = std(0x9a9284, { roughness: .55 }); const head = sph(.2, headM, .82, 1.3, .9); head.position.y = .18; sh.add(head);
    const eyeGlowMat = (c, sz) => eyeGlow(c, sz);
    const eyeL = sph(.07, std(0x050402), 1, 1, .4); eyeL.position.set(-.08, .24, .2); sh.add(eyeL);
    const eyeR = sph(.07, std(0x050402), 1, 1, .4); eyeR.position.set(.08, .24, .2); sh.add(eyeR);
    const glowL = eyeGlowMat(0xd8ffe0, .34); glowL.position.set(-.08, .24, .24); sh.add(glowL);
    const glowR = eyeGlowMat(0xd8ffe0, .34); glowR.position.set(.08, .24, .24); sh.add(glowR);
    const jaw = box(.14, .22, .12, headM, 0, -.02, .16); sh.add(jaw);
    for (let i = 0; i < 44; i++) { const a = R(-2.6, 2.6), l = R(.3, .9), s = box(.01, l, .01, std(0x1c1814), Math.sin(a) * .2, .28 - l / 2 + R(-.05, .05), -Math.cos(a) * .16 - .02, false); s.rotation.z = R(-.2, .2); sh.add(s); } // wisps of hair
    const mkArm = s => { const a = new T.Group(); a.position.set(s * .28, 2.05, 0); const u = cyl(.04, .03, .95, hide, 8); u.position.y = -.47; a.add(u); const claw = new T.Group(); claw.position.y = -.95; for (let i = 0; i < 3; i++) { const c0 = new T.Mesh(new T.ConeGeometry(.018, .22, 5), bone); c0.position.set(-.05 + i * .05, -.1, .03); c0.rotation.x = Math.PI; claw.add(c0); } a.add(claw); body.add(a); return a; };
    const armL = mkArm(-1), armR = mkArm(1);
    g.userData.litGlow = [glowL, glowR];
    g.userData.anim = (t, mv, frozen, lit) => {
      if (lit) { // caught in a beam: recoils, shields its eyes, shrinks back
        sh.rotation.x = -.55; armL.rotation.x = -2.1; armR.rotation.x = -2.1; armL.rotation.z = .5; armR.rotation.z = -.5; body.position.y = Math.sin(t * 30) * .02;
        glowL.material.opacity = glowR.material.opacity = .15 + Math.random() * .1; return;
      }
      glowL.material.opacity = glowR.material.opacity = .75 + Math.sin(t * 4) * .2;
      const k = mv ? Math.sin(t * 5.5) : 0; body.position.y = mv ? Math.abs(k) * .06 : Math.sin(t * .9) * .02; body.rotation.z = k * .045;
      armL.rotation.x = -.3 - k * .4; armL.rotation.z = 0; armR.rotation.x = -.3 + k * .4; armR.rotation.z = 0;
      sh.rotation.x = 0; sh.rotation.y = Math.sin(t * .6) * .3; sh.rotation.z = Math.sin(t * .8) * .07;
      body.rotation.x = .12;
    };
    g.userData.height = 2.35;
  } else { // grimm
    const coat = std(0x1c1a16, { roughness: 1 }), sack = std(0xa89268, { roughness: 1 }), metal = std(0x55585c, { metalness: .8, roughness: .4 });
    const legs = box(.8, 1.1, .5, coat, 0, .55, 0); body.add(legs);
    const torso = box(1.2, 1.2, .7, coat, 0, 1.7, 0); body.add(torso);
    const belt = box(1.25, .12, .75, std(0x3a2414), 0, 1.15, 0); body.add(belt);
    for (const s of [-1, 1]) { const pad = sph(.34, std(0x2a2620), 1, .7, 1); pad.position.set(s * .75, 2.2, 0); body.add(pad); }
    for (let i = 0; i < 5; i++) { const r = new T.Mesh(new T.TorusGeometry(.14, .03, 6, 10), metal); r.position.set(-.5 + i * .26, 1.9 - Math.abs(i - 2) * .08, .38); r.rotation.y = i % 2 ? 0 : Math.PI / 2; body.add(r); }
    const sh = new T.Group(); sh.position.set(0, 2.35, .05); body.add(sh);
    const head = sph(.34, sack, 1, 1.1, 1); head.position.y = .3; sh.add(head);
    const eyeA = sph(.08, std(0x000000), 1, 1.2, .5); eyeA.position.set(-.13, .38, .3); sh.add(eyeA);
    const eyeB = sph(.07, std(0x000000), 1, 1.2, .5); eyeB.position.set(.13, .38, .3); sh.add(eyeB);
    const gl = eyeGlow(0xff7a10, .6); gl.position.set(-.13, .38, .36); sh.add(gl);
    for (let i = 0; i < 7; i++) { const st = box(.015, .09, .01, std(0x1a0e06), -.15 + i * .05, .12, .33, false); sh.add(st); }
    const thread = box(.34, .012, .01, std(0x1a0e06), 0, .12, .335, false); sh.add(thread);
    const xx1 = box(.17, .015, .01, std(0x1a0e06), .13, .38, .325, false); xx1.rotation.z = .8; const xx2 = xx1.clone(); xx2.rotation.z = -.8; sh.add(xx1, xx2);
    const rope = new T.Mesh(new T.TorusGeometry(.3, .035, 6, 16), std(0x6a5a3a)); rope.rotation.x = Math.PI / 2; rope.position.y = .02; sh.add(rope);
    const mkArm = s => { const a = new T.Group(); a.position.set(s * .8, 2.15, 0); const u = box(.28, 1.15, .28, coat, 0, -.55, 0); a.add(u); const f = sph(.2, std(0x7a6a58)); f.position.y = -1.2; a.add(f); body.add(a); return a; };
    const armL = mkArm(-1), armR = mkArm(1);
    const hammer = new T.Group(); hammer.position.set(0, -1.2, .2); hammer.add(cyl(.045, .045, 1.8, std(0x3a2a1a), 8)); const hh = box(.75, .45, .45, metal, 0, .75, 0); hammer.add(hh); hammer.children[0].position.y = .1; armR.add(hammer);
    g.userData.anim = (t, mv) => { const k = mv ? Math.sin(t * 4) : 0; body.position.y = mv ? Math.abs(k) * .08 : Math.sin(t) * .015; body.rotation.z = k * .04; armL.rotation.x = -k * .5; armR.rotation.x = -.5 + k * .3; sh.rotation.y = Math.sin(t * .7) * .3; sh.rotation.x = .12; };
    g.userData.height = 3;
  }
  return g;
}

// ------------------------------------------------------------------ jump-scare faces (2D canvas, pre-rendered)
export function renderFace(type, S = 900) {
  const c = cv(S, S), x = c.getContext('2d'), m = S / 2; x.fillStyle = '#000'; x.fillRect(0, 0, S, S);
  const rad = (x0, y0, r, stops) => { const g = x.createRadialGradient(x0, y0, 0, x0, y0, r); stops.forEach(([o, col]) => g.addColorStop(o, col)); return g; };
  if (type === 'vesper') {
    for (let i = 0; i < 160; i++) { x.strokeStyle = `rgba(${150 + R(0, 90)},${150 + R(0, 90)},${145 + R(0, 90)},${R(.15, .6)})`; x.lineWidth = R(1, 3); x.beginPath(); const sx = m + R(-190, 190); x.moveTo(sx, S * .08); x.bezierCurveTo(sx + R(-120, 120), S * .35, sx + R(-220, 220), S * .7, sx + R(-160, 160), S); x.stroke(); }
    x.fillStyle = rad(m, m, 330, [[0, '#e0d8c8'], [.7, '#a89c88'], [1, '#4a4034']]); x.beginPath(); x.ellipse(m, m + 20, 235, 320, 0, 0, 7); x.fill();
    x.strokeStyle = 'rgba(30,18,10,.5)'; x.lineWidth = 2; for (let i = 0; i < 22; i++) { x.beginPath(); const yy = 150 + i * 14; x.moveTo(m - 170 + R(0, 40), yy); x.bezierCurveTo(m - 80, yy + R(-8, 12), m + 80, yy + R(-8, 12), m + 170 - R(0, 40), yy); x.stroke(); }
    for (const s of [-1, 1]) { x.fillStyle = '#050202'; x.beginPath(); x.ellipse(m + s * 95, m - 40, 62, 48, s * .2, 0, 7); x.fill(); x.fillStyle = rad(m + s * 95, m - 40, 18, [[0, '#fff'], [1, 'rgba(255,255,200,0)']]); x.beginPath(); x.arc(m + s * 95, m - 40, 16, 0, 7); x.fill(); x.strokeStyle = '#1a0e08'; x.lineWidth = 9; x.beginPath(); x.moveTo(m + s * 40, m - 120); x.lineTo(m + s * 150, m - 90 - s * 15); x.stroke(); }
    x.fillStyle = '#1a0a08'; x.beginPath(); x.moveTo(m - 14, m + 20); x.lineTo(m + 14, m + 20); x.lineTo(m + 6, m + 90); x.lineTo(m - 6, m + 90); x.fill();
    x.fillStyle = '#080102'; x.beginPath(); x.moveTo(m - 150, m + 150); x.quadraticCurveTo(m, m + 330, m + 150, m + 150); x.quadraticCurveTo(m, m + 100, m - 150, m + 150); x.fill();
    x.fillStyle = '#e8e0c0'; for (let i = 0; i < 12; i++) { const px = m - 130 + i * 23, ph = R(30, 60); x.beginPath(); x.moveTo(px, m + 140 + Math.abs(i - 5.5) * 3); x.lineTo(px + 10, m + 140 + ph); x.lineTo(px + 20, m + 140 + Math.abs(i - 5.5) * 3); x.fill(); x.beginPath(); x.moveTo(px, m + 215 - Math.abs(i - 5.5) * 6); x.lineTo(px + 10, m + 215 - Math.abs(i - 5.5) * 6 - ph * .8); x.lineTo(px + 20, m + 215 - Math.abs(i - 5.5) * 6); x.fill(); }
  } else if (type === 'child') {
    x.fillStyle = rad(m, m, 360, [[0, '#fbf8f0'], [.8, '#d8d2c4'], [1, '#6a645a']]); x.beginPath(); x.ellipse(m, m, 300, 340, 0, 0, 7); x.fill();
    x.strokeStyle = 'rgba(20,16,14,.65)'; x.lineWidth = 2.5; for (let i = 0; i < 10; i++) { x.beginPath(); let px = m + R(-150, 150), py = R(120, 350); x.moveTo(px, py); for (let k = 0; k < 6; k++) { px += R(-30, 30); py += R(15, 50); x.lineTo(px, py); } x.stroke(); }
    x.fillStyle = 'rgba(170,60,60,.5)'; for (const s of [-1, 1]) { x.beginPath(); x.ellipse(m + s * 170, m + 90, 50, 30, 0, 0, 7); x.fill(); }
    for (const s of [-1, 1]) { x.fillStyle = '#000'; x.beginPath(); x.ellipse(m + s * 115, m - 40, 78, 110, s * .05, 0, 7); x.fill(); x.fillStyle = rad(m + s * 115, m - 20, 14, [[0, '#cfe8ff'], [1, 'rgba(150,200,255,0)']]); x.beginPath(); x.arc(m + s * 115, m - 20, 12, 0, 7); x.fill(); x.fillStyle = '#000'; x.fillRect(m + s * 115 - 6, m + 60, 12, 190 + R(0, 60)); x.fillRect(m + s * 115 + 14, m + 60, 5, 110); }
    x.strokeStyle = '#150404'; x.lineWidth = 8; x.beginPath(); x.moveTo(m - 210, m + 140); x.quadraticCurveTo(m, m + 380, m + 210, m + 140); x.stroke(); x.lineWidth = 5; for (let i = -9; i <= 9; i++) { const px = m + i * 22, py = m + 140 + (1 - Math.pow(i / 9.5, 2)) * 120 + 8; x.beginPath(); x.moveTo(px, py - 14); x.lineTo(px, py + 20); x.stroke(); }
  } else if (type === 'watcher') {
    x.fillStyle = rad(m, m, 360, [[0, '#4a463e'], [.7, '#2a2720'], [1, '#0a0906']]); x.beginPath(); x.ellipse(m, m, 300, 360, 0, 0, 7); x.fill();
    x.strokeStyle = 'rgba(10,8,5,.6)'; x.lineWidth = 2; for (let i = 0; i < 14; i++) { x.beginPath(); let px = m + R(-160, 160), py = R(100, 360); x.moveTo(px, py); for (let k = 0; k < 7; k++) { px += R(-25, 25); py += R(10, 40); x.lineTo(px, py); } x.stroke(); }
    // gaunt sunken cheeks
    x.fillStyle = 'rgba(0,0,0,.4)'; for (const s of [-1, 1]) { x.beginPath(); x.ellipse(m + s * 150, m + 60, 70, 110, s * .1, 0, 7); x.fill(); }
    // glowing hollow eyes (the thing this monster is known for)
    for (const s of [-1, 1]) {
      x.fillStyle = '#000'; x.beginPath(); x.ellipse(m + s * 90, m - 30, 58, 72, 0, 0, 7); x.fill();
      x.fillStyle = rad(m + s * 90, m - 30, 46, [[0, '#eaffe8'], [.35, '#9dffa0'], [1, 'rgba(60,255,80,0)']]); x.beginPath(); x.arc(m + s * 90, m - 30, 46, 0, 7); x.fill();
      x.fillStyle = '#fff'; x.beginPath(); x.arc(m + s * 90, m - 30, 10, 0, 7); x.fill();
    }
    x.fillStyle = '#0a0806'; x.beginPath(); x.moveTo(m - 70, m + 70); x.lineTo(m + 70, m + 70); x.lineTo(m + 30, m + 170); x.lineTo(m - 30, m + 170); x.fill();
    x.fillStyle = '#d8d0b8'; for (let i = 0; i < 9; i++) { const px = m - 60 + i * 15; x.beginPath(); x.moveTo(px, m + 75); x.lineTo(px + 7, m + 75 + R(30, 70)); x.lineTo(px + 14, m + 75); x.fill(); }
    // wisps of hair framing the face
    x.strokeStyle = 'rgba(15,12,8,.7)'; x.lineWidth = 3; for (let i = 0; i < 30; i++) { x.beginPath(); const sx0 = m + R(-230, 230); x.moveTo(sx0, m - 260); x.bezierCurveTo(sx0 + R(-50, 50), m - 100, sx0 + R(-80, 80), m + 60, sx0 + R(-40, 40), m + 200); x.stroke(); }
  } else {
    x.fillStyle = '#a28c62'; x.beginPath(); x.moveTo(m - 270, S); x.quadraticCurveTo(m - 330, m, m - 210, 90); x.quadraticCurveTo(m, 20, m + 210, 90); x.quadraticCurveTo(m + 330, m, m + 270, S); x.fill();
    for (let i = 0; i < 700; i++) { x.strokeStyle = `rgba(${R(40, 70)},${R(30, 50)},10,${R(.08, .3)})`; x.lineWidth = R(1, 2.2); x.beginPath(); const px = R(m - 320, m + 320), py = R(60, S); if (Math.random() < .5) { x.moveTo(px, py); x.lineTo(px + R(20, 70), py); } else { x.moveTo(px, py); x.lineTo(px, py + R(20, 70)); } x.stroke(); }
    x.fillStyle = rad(m, m, 340, [[0, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,.75)']]); x.fillRect(0, 0, S, S);
    x.fillStyle = '#000'; x.beginPath(); x.ellipse(m - 100, m - 70, 56, 70, 0, 0, 7); x.fill(); x.fillStyle = rad(m - 100, m - 60, 40, [[0, '#ffd070'], [.3, '#ff7a10'], [1, 'rgba(255,60,0,0)']]); x.beginPath(); x.arc(m - 100, m - 60, 40, 0, 7); x.fill();
    x.fillStyle = '#000'; x.beginPath(); x.ellipse(m + 105, m - 55, 46, 50, 0, 0, 7); x.fill(); x.strokeStyle = '#120a04'; x.lineWidth = 8; x.beginPath(); x.moveTo(m + 70, m - 85); x.lineTo(m + 140, m - 25); x.moveTo(m + 140, m - 85); x.lineTo(m + 70, m - 25); x.stroke();
    x.strokeStyle = '#120a04'; x.lineWidth = 7; x.beginPath(); x.moveTo(m - 170, m + 130); x.bezierCurveTo(m - 80, m + 170, m + 80, m + 90, m + 170, m + 140); x.stroke(); for (let i = 0; i < 12; i++) { const px = m - 160 + i * 28; x.beginPath(); x.moveTo(px, m + 105 + Math.sin(i) * 12); x.lineTo(px + 8, m + 190 + Math.sin(i) * 12); x.stroke(); }
    x.strokeStyle = '#6a5a3a'; x.lineWidth = 22; x.beginPath(); x.ellipse(m, S - 80, 250, 40, 0, 0, 7); x.stroke();
    x.fillStyle = 'rgba(80,0,0,.45)'; for (let i = 0; i < 9; i++) x.fillRect(R(m - 250, m + 250), R(120, 600), R(3, 10), R(40, 160));
  }
  return c;
}
