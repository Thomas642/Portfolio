// Moteur commun des scènes 3D des études de cas : nœuds étiquetés, liaisons, paquets animés,
// états (actif, terminé, coupé…), décors propres à chaque scène, sélection au toucher,
// adaptation au thème, rendu à la demande et suspendu hors écran.
import {
  WebGLRenderer, Scene, PerspectiveCamera, HemisphereLight, DirectionalLight, Group, Mesh, BoxGeometry,
  CylinderGeometry, SphereGeometry, PlaneGeometry, TorusGeometry, RingGeometry, MeshStandardMaterial, MeshBasicMaterial,
  ShadowMaterial, CanvasTexture, SRGBColorSpace, Sprite, SpriteMaterial, Raycaster, Vector2, Vector3, Box3, PCFShadowMap,
  EdgesGeometry, LineSegments, LineBasicMaterial, Quaternion, InstancedMesh, Object3D, Color, DoubleSide,
} from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

const PALETTE = {
  light: { node: 0xf4f7f7, core: 0x0b6e8a, text: "#152120", sub: "#4b5b5a", card: "rgba(255,255,255,0.94)", cardLine: "#b4c1c0",
    link: 0x8a9a9c, linkOn: 0x0b6e8a, active: 0x1f9d57, done: 0x0b6e8a, warn: 0xd98a1c, off: 0xb8c0c1, cut: 0xc0392b, floor: 0.18, group: 0x0b6e8a,
    screen: 0x16262a, ledOff: 0x6d7a7c },
  dark: { node: 0x34444a, core: 0x2c8fae, text: "#e6eeee", sub: "#a9b9b8", card: "rgba(22,32,35,0.94)", cardLine: "#3b4d51",
    link: 0x5e7177, linkOn: 0x5db7d2, active: 0x39d07a, done: 0x5db7d2, warn: 0xe2a84b, off: 0x4a5659, cut: 0xff6b5b, floor: 0.5, group: 0x5db7d2,
    screen: 0x0a1214, ledOff: 0x3a4649 },
};

function isDark() {
  const t = document.documentElement.dataset.theme;
  return t ? t === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

const ease = (x) => 1 - Math.pow(1 - x, 3);
const easeBack = (x) => 1 + 2.2 * Math.pow(x - 1, 3) + 1.2 * Math.pow(x - 1, 2);

// Géométries partagées : une seule copie en mémoire, quel que soit le nombre d'objets.
const GEO = {
  packet: new SphereGeometry(0.075, 12, 10),
  trail: new SphereGeometry(0.05, 8, 6),
  head: new SphereGeometry(0.17, 16, 12),
  spark: new SphereGeometry(0.04, 6, 4),
  ring: new RingGeometry(0.14, 0.18, 40).rotateX(-Math.PI / 2),
  led: new BoxGeometry(0.05, 0.035, 0.012),
  lamp: new SphereGeometry(0.065, 12, 8),
};

export function createScene(host, opts = {}) {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
  // 1,5 suffit à la netteté sur écran haute densité et réduit nettement le nombre de pixels à calculer par rapport à 2.
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap;
  renderer.shadowMap.autoUpdate = false; // les objets ne bougent presque pas : l'ombre n'est recalculée que si besoin
  let shadowDirty = true;
  const canvas = renderer.domElement; canvas.className = "scene3d-canvas"; canvas.setAttribute("aria-hidden", "true");
  host.prepend(canvas);

  const scene = new Scene();
  const camera = new PerspectiveCamera(32, 1, 0.1, 200);
  scene.add(new HemisphereLight(0xeef5f6, 0x1a2023, 1.7));
  const sun = new DirectionalLight(0xffffff, 2.2); sun.position.set(6, 12, 8); sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, far: 60 });
  scene.add(sun);
  const floor = new Mesh(new PlaneGeometry(60, 60), new ShadowMaterial({ opacity: 0.18 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const world = new Group(); scene.add(world);

  let P = PALETTE[isDark() ? "dark" : "light"];
  const nodes = new Map(); const links = new Map(); const packets = new Set(); const labels = [];
  const fading = new Set(); // couleurs en transition douce
  const anims = new Set();  // animations des décors : renvoient true tant qu'elles ont besoin d'images
  const themed = [];        // décors dont la couleur suit le thème

  // ----- Étiquettes (sprites toujours face à la caméra) -----
  function makeLabel(title, sub, width = 1.7) {
    const c = document.createElement("canvas"); c.width = 512; c.height = sub ? 150 : 96;
    const tex = new CanvasTexture(c); tex.colorSpace = SRGBColorSpace;
    const spr = new Sprite(new SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    spr.renderOrder = 10;
    const draw = () => {
      const g = c.getContext("2d"); g.clearRect(0, 0, c.width, c.height);
      g.fillStyle = P.card; g.strokeStyle = P.cardLine; g.lineWidth = 3; roundRect(g, 4, 4, c.width - 8, c.height - 8, 18); g.fill(); g.stroke();
      g.textAlign = "center"; g.textBaseline = "middle";
      g.fillStyle = P.text; g.font = '600 46px "IBM Plex Sans", system-ui, sans-serif';
      g.fillText(title, c.width / 2, sub ? 54 : c.height / 2, c.width - 30);
      if (sub) { g.fillStyle = P.sub; g.font = '400 32px "IBM Plex Mono", ui-monospace, monospace'; g.fillText(sub, c.width / 2, 108, c.width - 30); }
      tex.needsUpdate = true;
    };
    draw(); labels.push(draw);
    width *= opts.labelScale ?? 1.25; spr.scale.set(width, width * c.height / c.width, 1);
    spr.userData.redraw = (t, s) => { if (t === title && s === sub) return; title = t; sub = s; draw(); start(); };
    return spr;
  }

  // ----- Nœuds -----
  function node(id, o) {
    const [w, h, d] = o.size || [1, 0.5, 1];
    const mat = new MeshStandardMaterial({ color: o.core ? P.core : P.node, roughness: 0.55, metalness: 0.15 });
    let m, top = h;
    if (o.shape === "person") { // silhouette : buste et tête, même matière (les deux changent de couleur ensemble)
      m = new Mesh(new CylinderGeometry(0.2, 0.28, 0.55, 18), mat); const head = new Mesh(GEO.head, mat);
      head.position.y = 0.47; head.castShadow = true; m.add(head); top = 0.55 + 0.38;
      m.position.set(o.pos[0], 0.275, o.pos[2]);
    } else {
      m = new Mesh(new BoxGeometry(w, h, d), mat); m.position.set(o.pos[0], (o.pos[1] ?? 0) + h / 2, o.pos[2]);
    }
    m.castShadow = m.receiveShadow = true;
    m.userData = { id, info: o.info, core: !!o.core, state: "idle" };
    world.add(m);
    let label = null;
    const base = m.position.y - (o.shape === "person" ? 0.275 : h / 2);
    if (o.label) { label = makeLabel(o.label, o.sub, o.labelWidth); label.position.set(m.position.x, base + top + 0.38 + (o.labelLift || 0), m.position.z); world.add(label); }
    const n = { id, mesh: m, label, o, w, h: o.shape === "person" ? 0.55 : h, d, center: () => m.position.clone() };
    nodes.set(id, n); return n;
  }
  const stateColor = (n, s) => ({ idle: n.o.core ? P.core : P.node, active: P.active, ok: P.active, done: P.done, warn: P.warn, off: P.off, cut: P.cut }[s]);
  function setNode(id, state, instant) {
    const n = nodes.get(id); if (!n) return; n.mesh.userData.state = state;
    const c = stateColor(n, state); const mat = n.mesh.material;
    n.tc = new Color(c); n.te = new Color(state === "active" ? c : 0x000000); mat.emissiveIntensity = 0.35;
    if (instant) { mat.color.copy(n.tc); mat.emissive.copy(n.te); fading.delete(n); } else { fading.add(n); start(); }
  }
  function relabel(id, title, sub) { nodes.get(id)?.label?.userData.redraw(title, sub); }

  // Groupe (zone en pointillés : DMZ, VPS…)
  function zone(o) {
    const [w, h, d] = o.size; const geo = new EdgesGeometry(new BoxGeometry(w, h, d));
    const l = new LineSegments(geo, new LineBasicMaterial({ color: P.group, transparent: true, opacity: 0.7 }));
    l.position.set(o.pos[0], (o.pos[1] ?? 0) + h / 2, o.pos[2]); world.add(l); l.userData.zone = true;
    if (o.label) { const s = makeLabel(o.label, o.sub, o.labelWidth || 2); s.position.set(o.pos[0] + (o.labelAt?.[0] || 0), (o.pos[1] ?? 0) + h + 0.3, o.pos[2] + (o.labelAt?.[1] || 0)); world.add(s); }
    return l;
  }

  // ----- Liaisons (tubes entre deux nœuds, chemin en L si demandé) -----
  const up = new Vector3(0, 1, 0);
  function link(id, a, b, o = {}) {
    const A = typeof a === "string" ? nodes.get(a).center() : new Vector3(...a);
    const B = typeof b === "string" ? nodes.get(b).center() : new Vector3(...b);
    const y = o.y ?? 0.12;
    const pts = (o.via ? [A, ...o.via.map((v) => new Vector3(...v)), B] : [A, B]).map((p) => new Vector3(p.x, y, p.z));
    const grp = new Group(); const segs = [];
    const mat = new MeshStandardMaterial({ color: o.color ?? P.link, roughness: 0.6, transparent: true, opacity: o.dashed ? 0.55 : 1 });
    for (let i = 0; i < pts.length - 1; i++) {
      const p = pts[i], q = pts[i + 1]; const len = p.distanceTo(q); if (len < 1e-3) continue;
      const cyl = new Mesh(new CylinderGeometry(o.radius ?? 0.035, o.radius ?? 0.035, len, 8), mat);
      cyl.position.copy(p).add(q).multiplyScalar(0.5);
      cyl.quaternion.copy(new Quaternion().setFromUnitVectors(up, q.clone().sub(p).normalize()));
      cyl.castShadow = !o.dashed; grp.add(cyl); segs.push([p, q, len]);
    }
    world.add(grp);
    const L = { id, grp, mat, segs, total: segs.reduce((acc, s) => acc + s[2], 0), o, state: "idle" };
    if (o.label) { const s = makeLabel(o.label, null, o.labelWidth || 1.1); const mid = pointOn(L, o.labelAt ?? 0.5); s.position.set(mid.x, y + 0.32, mid.z); world.add(s); L.labelSprite = s; }
    links.set(id, L); return L;
  }
  function setLink(id, state, instant) {
    const L = links.get(id); if (!L) return; L.state = state;
    L.tc = new Color({ idle: L.o.color ?? P.link, on: P.linkOn, active: P.active, cut: P.cut, off: P.off, hidden: P.off }[state]);
    L.to = state === "off" ? 0.25 : L.o.dashed && state === "idle" ? 0.55 : 1;
    L.grp.visible = state !== "hidden"; if (L.labelSprite) L.labelSprite.visible = state !== "hidden";
    if (instant) { L.mat.color.copy(L.tc); L.mat.opacity = L.to; fading.delete(L); } else { fading.add(L); start(); }
  }
  function pointOn(L, t, reverse) {
    let dd = (reverse ? 1 - t : t) * L.total;
    for (const [p, q, len] of L.segs) { if (dd <= len) return p.clone().lerp(q, dd / len); dd -= len; }
    const last = L.segs[L.segs.length - 1]; return last ? last[1].clone() : new Vector3();
  }

  // ----- Paquets animés, avec une courte traînée -----
  function packet(linkIds, o = {}) {
    const color = o.color ?? P.active;
    const m = new Mesh(GEO.packet, new MeshBasicMaterial({ color })); m.userData.packet = true; world.add(m);
    const trail = [0.75, 0.5, 0.3].map((op) => { const t = new Mesh(GEO.trail, new MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false })); t.visible = false; t.userData.packet = true; world.add(t); return t; });
    const path = (Array.isArray(linkIds) ? linkIds : [linkIds]).map((x) => (typeof x === "string" ? { id: x, rev: false } : x));
    const pk = { m, trail, hist: [], path, t: 0, seg: 0, speed: o.speed ?? 1.6, loop: !!o.loop, done: o.done, y: o.lift ?? 0.12 };
    packets.add(pk); start(); return pk;
  }
  function dropPacket(pk) { world.remove(pk.m); pk.trail.forEach((t) => world.remove(t)); packets.delete(pk); }
  function stopPackets() { [...packets].forEach(dropPacket); }
  function flow(linkIds, o = {}) { // envoie un paquet et résout la promesse à son arrivée
    return new Promise((res) => { if (opts.reduced) { res(); return; } packet(linkIds, { speed: 2.8, ...o, done: res }); });
  }

  // ----- Décors propres à chaque scène -----
  const front = (n, dz = 0.007) => n.d / 2 + dz;
  // Écran sur la face avant, avec barre de progression (postes du banc de déploiement)
  function screen(id) {
    const n = nodes.get(id); const sw = n.w * 0.74, sh = n.h * 0.56;
    const pm = new MeshBasicMaterial({ color: P.screen }); themed.push(() => pm.color.setHex(P.screen));
    const panel = new Mesh(new PlaneGeometry(sw, sh), pm); panel.position.set(0, 0.04, front(n)); n.mesh.add(panel);
    const track = new Mesh(new PlaneGeometry(sw * 0.8, sh * 0.16), new MeshBasicMaterial({ color: 0x2c3b3f })); track.position.set(0, -sh * 0.12, 0.002); panel.add(track);
    const bg = new PlaneGeometry(sw * 0.8, sh * 0.16).translate(sw * 0.4, 0, 0);
    const bm = new MeshBasicMaterial({ color: P.linkOn }); themed.push(() => bm.color.setHex(n.pdone ? P.active : P.linkOn));
    const bar = new Mesh(bg, bm); bar.position.set(-sw * 0.4, 0, 0.002); bar.scale.x = 0.001; track.add(bar);
    n.bar = bar; n.barMat = bm;
  }
  function progress(id, p) {
    const n = nodes.get(id); if (!n?.bar) return; n.bar.scale.x = Math.max(0.001, p);
    n.pdone = p >= 1; n.barMat.color.setHex(n.pdone ? P.active : P.linkOn); start();
  }
  // Voyants de ports qui clignotent (switchs)
  function leds(id, count) {
    const n = nodes.get(id); const rows = count > 12 ? 2 : 1; const per = Math.ceil(count / rows);
    const im = new InstancedMesh(GEO.led, new MeshBasicMaterial({ color: 0xffffff }), count); const o = new Object3D();
    const span = n.w * 0.8;
    for (let i = 0; i < count; i++) {
      const r = Math.floor(i / per), c = i % per;
      o.position.set(-span / 2 + (span * (c + 0.5)) / per, rows === 2 ? (r ? -0.045 : 0.035) : 0, front(n)); o.updateMatrix(); im.setMatrixAt(i, o.matrix);
    }
    const on = new Color(), offc = new Color(); const state = Array.from({ length: count }, () => Math.random() > 0.4);
    const paint = () => { on.setHex(P.active); offc.setHex(P.ledOff); state.forEach((s, i) => im.setColorAt(i, s ? on : offc)); im.instanceColor.needsUpdate = true; };
    paint(); themed.push(paint); n.mesh.add(im);
    let acc = 0;
    anims.add((dt) => { acc += dt; if (acc < 0.09) return true; acc = 0;
      for (let k = 0; k < Math.max(1, count / 6); k++) { const i = Math.floor(Math.random() * count); state[i] = !state[i]; } paint(); return true; });
  }
  // Ondes qui s'élargissent au-dessus d'un nœud (radio 4G, sondes de supervision)
  function rings(id, o = {}) {
    const n = nodes.get(id); const grp = new Group(); grp.position.y = o.y ?? n.h / 2 + 0.2; n.mesh.add(grp);
    const col = () => P[o.color || "linkOn"]; // couleur de la palette, suit le thème
    const ms = [0, 1, 2].map(() => { const mat = new MeshBasicMaterial({ color: col(), transparent: true, opacity: 0, side: DoubleSide, depthWrite: false });
      themed.push(() => mat.color.setHex(col())); const r = new Mesh(GEO.ring, mat); grp.add(r); return r; });
    const phase = o.phase ?? Math.random(); const per = o.period ?? 1.8; const max = o.size ?? 3.2;
    n.rings = grp; grp.visible = o.on !== false;
    anims.add((dt, time) => { if (!grp.visible) return false;
      ms.forEach((r, i) => { const t = (time / per + phase + i / 3) % 1; r.scale.setScalar(1 + t * max); r.material.opacity = 0.75 * (1 - t); }); return true; });
  }
  function waves(id, on) { const n = nodes.get(id); if (n?.rings) { n.rings.visible = on; start(); } }
  // Mât d'antenne (sites distants en 4G)
  function mast(id) {
    const n = nodes.get(id); const mat = new MeshStandardMaterial({ color: 0x8a9a9c, roughness: 0.5 });
    const pole = new Mesh(new CylinderGeometry(0.02, 0.03, 0.8, 6), mat); pole.position.y = n.h / 2 + 0.4; pole.castShadow = true; n.mesh.add(pole);
    const tip = new Mesh(GEO.spark, mat); tip.scale.setScalar(1.6); tip.position.y = n.h / 2 + 0.82; n.mesh.add(tip);
    rings(id, { y: n.h / 2 + 0.82, size: 2.6, period: 1.6 });
  }
  // Cadenas (code TOTP)
  function padlock(id) {
    const n = nodes.get(id); const g = new Group(); g.position.set(n.w / 2 + 0.05, n.h / 2 + 0.3, n.d / 2 - 0.05); g.visible = false; g.scale.setScalar(0.001); n.mesh.add(g);
    const bm = new MeshStandardMaterial({ color: P.warn, roughness: 0.35, metalness: 0.4 }); themed.push(() => bm.color.setHex(n.lockOpen ? P.active : P.warn));
    const body = new Mesh(new BoxGeometry(0.3, 0.24, 0.14), bm); body.castShadow = true; g.add(body);
    const sh = new Mesh(new TorusGeometry(0.09, 0.028, 8, 20, Math.PI), new MeshStandardMaterial({ color: 0xb9c4c6, metalness: 0.6, roughness: 0.3 }));
    sh.position.y = 0.12; g.add(sh);
    n.lock = { g, sh, bm, y: 0.12, ty: 0.12, s: 0.001, ts: 0.001 };
    anims.add((dt) => { const L = n.lock; const k = 1 - Math.exp(-dt * 9);
      const dy = L.ty - L.y, ds = L.ts - L.s; if (Math.abs(dy) < 1e-3 && Math.abs(ds) < 1e-3) return false;
      L.y += dy * k; L.s += ds * k; L.sh.position.y = L.y; L.sh.rotation.y = (L.y - 0.12) * 9; L.g.scale.setScalar(Math.max(0.001, L.s * 1.5));
      if (L.ts < 0.01 && L.s < 0.02) L.g.visible = false; return true; });
  }
  function lock(id, mode) {
    const n = nodes.get(id); if (!n?.lock) return; const L = n.lock;
    if (mode !== "hidden") L.g.visible = true; L.ts = mode === "hidden" ? 0.001 : 1;
    L.ty = mode === "open" ? 0.22 : 0.12; n.lockOpen = mode === "open"; L.bm.color.setHex(n.lockOpen ? P.active : P.warn); start();
  }
  // Petit tableau de bord vivant (Grafana)
  function chart(id) {
    const n = nodes.get(id); const W = n.w * 1.15, H = 0.62;
    const pm = new MeshBasicMaterial({ color: P.screen, side: DoubleSide }); themed.push(() => pm.color.setHex(P.screen));
    const panel = new Mesh(new PlaneGeometry(W, H), pm); panel.position.set(0, n.h / 2 + 0.42, 0); n.mesh.add(panel);
    const stand = new Mesh(new BoxGeometry(0.05, 0.12, 0.05), new MeshStandardMaterial({ color: 0x8a9a9c })); stand.position.set(0, n.h / 2 + 0.06, 0); n.mesh.add(stand);
    const bars = []; const k = 9; const bw = (W * 0.82) / k;
    for (let i = 0; i < k; i++) {
      const g = new PlaneGeometry(bw * 0.7, 1).translate(0, 0.5, 0);
      const m = new MeshBasicMaterial({ color: i % 3 === 2 ? P.warn : P.linkOn }); themed.push(() => m.color.setHex(i % 3 === 2 ? P.warn : P.linkOn));
      const b = new Mesh(g, m); b.position.set(-W * 0.41 + bw * (i + 0.5), -H * 0.38, 0.004); panel.add(b); bars.push(b);
    }
    anims.add((dt, time) => { bars.forEach((b, i) => { b.scale.y = H * (0.12 + 0.55 * (0.5 + 0.5 * Math.sin(time * 1.3 + i * 0.85) * Math.cos(time * 0.55 + i * 0.4))); }); return true; });
  }
  // Rangée de voyants de contrôle (étapes de la CI)
  function lamps(id, count) {
    const n = nodes.get(id); n.lampList = [];
    for (let i = 0; i < count; i++) {
      const m = new Mesh(GEO.lamp, new MeshStandardMaterial({ color: P.off, emissive: 0x000000, roughness: 0.3 }));
      m.position.set(-n.w * 0.33 + (n.w * 0.66 * i) / Math.max(1, count - 1), n.h / 2 + 0.07, n.d * 0.22); n.mesh.add(m);
      n.lampList.push({ m, s: "idle" });
    }
    themed.push(() => n.lampList.forEach((l, i) => lamp(id, i, l.s)));
    anims.add((dt, time) => { let any = false; n.lampList.forEach((l) => { if (l.s === "run") { any = true; l.m.material.emissiveIntensity = 0.4 + 0.4 * Math.sin(time * 9); } }); return any; });
  }
  function lamp(id, i, s) {
    const l = nodes.get(id)?.lampList?.[i]; if (!l) return; l.s = s;
    const c = { idle: P.off, run: P.warn, ok: P.active }[s]; l.m.material.color.setHex(c); l.m.material.emissive.setHex(s === "idle" ? 0 : c); l.m.material.emissiveIntensity = 0.5; start();
  }
  // Anneau qui tourne autour d'un nœud (redémarrage d'un service)
  function spinner(id) {
    const n = nodes.get(id); const mat = new MeshBasicMaterial({ color: P.warn }); themed.push(() => mat.color.setHex(P.warn));
    const r = new Mesh(new TorusGeometry(Math.max(n.w, n.d) * 0.72, 0.03, 6, 40, Math.PI * 1.3), mat); r.rotation.x = -Math.PI / 2; r.visible = false; n.mesh.add(r);
    n.spin = r; anims.add((dt) => { if (!r.visible) return false; r.rotation.z -= dt * 5; return true; });
  }
  function spin(id, on) { const n = nodes.get(id); if (n?.spin) { n.spin.visible = on; start(); } }
  // Gerbe d'étincelles à un point d'une liaison (fibre coupée)
  function burst(linkId, t = 0.5) {
    const L = links.get(linkId); if (!L || opts.reduced) return; const at = pointOn(L, t);
    const parts = Array.from({ length: 14 }, () => {
      const m = new Mesh(GEO.spark, new MeshBasicMaterial({ color: P.warn, transparent: true })); m.position.copy(at); world.add(m);
      const a = Math.random() * Math.PI * 2, s = 1 + Math.random() * 1.6; return { m, v: new Vector3(Math.cos(a) * s, 1.5 + Math.random() * 2, Math.sin(a) * s) };
    });
    let life = 0;
    anims.add(function f(dt) { life += dt;
      parts.forEach((p) => { p.v.y -= 7 * dt; p.m.position.addScaledVector(p.v, dt); p.m.material.opacity = Math.max(0, 1 - life / 0.8); });
      if (life >= 0.8) { parts.forEach((p) => world.remove(p.m)); anims.delete(f); return false; } return true; });
    start();
  }
  // Petit rebond quand un équipement change (remplacement d'un switch)
  function pop(id, delay = 0) {
    const n = nodes.get(id); if (!n || opts.reduced) return; let t = -delay; if (delay) n.mesh.scale.y = 0.05;
    anims.add(function f(dt) { t += dt; const x = Math.min(1, Math.max(0, t / 0.5)); n.mesh.scale.y = Math.max(0.05, easeBack(x));
      shadowDirty = true; if (x >= 1) { n.mesh.scale.y = 1; anims.delete(f); return false; } return true; });
    start();
  }

  // ----- Caméra cadrée sur toute la scène, adaptée au format -----
  const view = { theta: opts.theta ?? 0.55, phi: opts.phi ?? 0.95, pad: opts.pad ?? 1 };
  const controls = new OrbitControls(camera, canvas);
  controls.enableZoom = false; controls.enablePan = false; controls.enableDamping = true; controls.dampingFactor = 0.08; controls.rotateSpeed = 0.6;
  controls.minPolarAngle = 0.35; controls.maxPolarAngle = 1.35;
  if (opts.limitAzimuth !== false) { controls.minAzimuthAngle = -1.2; controls.maxAzimuthAngle = 1.2; }
  if (matchMedia("(pointer: coarse)").matches) { canvas.style.touchAction = "pan-y"; } // le glissement vertical fait défiler la page
  // Cadrage : on projette les coins de la scène à l'écran et on ajuste distance et cible
  // jusqu'à ce que tout tienne dans le cadre, quel que soit le format (large ou téléphone).
  const corners = (b) => [0, 1, 2, 3, 4, 5, 6, 7].map((i) => new Vector3(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z));
  const cur = () => (camera.aspect < 1.1 && opts.narrow ? { ...view, ...opts.narrow } : view);
  function place(target, dist, dTheta = 0) {
    const v = cur(); const th = v.theta + dTheta;
    camera.position.set(target.x + dist * Math.sin(v.phi) * Math.sin(th), target.y + dist * Math.cos(v.phi), target.z + dist * Math.sin(v.phi) * Math.cos(th));
    camera.lookAt(target); camera.updateMatrixWorld(); camera.updateProjectionMatrix();
  }
  function extent(pts) {
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    pts.forEach((p) => { const q = p.clone().project(camera); x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); });
    return { x0, x1, y0, y1 };
  }
  let framing = null;
  function fit() {
    const box = new Box3(); world.children.forEach((o) => { if (o.visible && !o.userData.packet) box.expandByObject(o); });
    if (box.isEmpty()) return;
    const pts = corners(box); const target = box.getCenter(new Vector3()); const size = box.getSize(new Vector3()).length();
    const m = 0.92 / (cur().pad ?? 1); // part du cadre occupée
    let dist = size;
    for (let pass = 0; pass < 3; pass++) {
      let lo = size * 0.2, hi = size * 6;
      for (let i = 0; i < 22; i++) { const mid = (lo + hi) / 2; place(target, mid); const e = extent(pts); (Math.max(-e.x0, e.x1, -e.y0, e.y1) > m ? (lo = mid) : (hi = mid)); }
      dist = hi; place(target, dist); const e = extent(pts);
      // recentre : décale la cible selon l'écart du centre projeté
      const cx = (e.x0 + e.x1) / 2, cy = (e.y0 + e.y1) / 2;
      const dd = camera.position.distanceTo(target); const vh = 2 * dd * Math.tan(camera.fov * Math.PI / 360); const vw = vh * camera.aspect;
      const right = new Vector3().setFromMatrixColumn(camera.matrixWorld, 0); const upv = new Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
      target.addScaledVector(right, cx * vw / 2).addScaledVector(upv, cy * vh / 2);
    }
    place(target, dist); controls.target.copy(target); controls.update();
    framing = { target: target.clone(), dist };
    if (visible) intro();
  }
  // Entrée en douceur : la caméra pivote jusqu'à sa place la première fois que la scène devient visible.
  let introState = "wait";
  function intro() {
    if (introState !== "wait" || !framing || opts.reduced) return; introState = "run"; let t = 0;
    anims.add(function f(dt) {
      if (introState !== "run") { anims.delete(f); return false; }
      t += dt; const x = Math.min(1, t / 1.6); const e = ease(x);
      place(framing.target, framing.dist * (1 + 0.12 * (1 - e)), 0.55 * (1 - e)); controls.target.copy(framing.target); controls.update();
      if (x >= 1) { introState = "done"; anims.delete(f); return false; } return true;
    });
    start();
  }
  canvas.addEventListener("pointerdown", () => { if (introState === "run") introState = "done"; });

  // ----- Sélection d'un nœud -----
  const ray = new Raycaster(); const ptr = new Vector2(); let downAt = null;
  canvas.addEventListener("pointerdown", (e) => { downAt = [e.clientX, e.clientY]; });
  canvas.addEventListener("pointerup", (e) => {
    if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 6 || !opts.onPick) return;
    const r = canvas.getBoundingClientRect(); ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ptr, camera);
    const hit = ray.intersectObjects([...nodes.values()].filter((n) => n.o.info).map((n) => n.mesh), true)[0];
    let o = hit?.object; while (o && !(o.userData.id && nodes.has(o.userData.id))) o = o.parent;
    opts.onPick(o ? o.userData : null);
  });

  // ----- Thème -----
  function applyTheme() {
    P = PALETTE[isDark() ? "dark" : "light"]; floor.material.opacity = P.floor;
    nodes.forEach((n) => setNode(n.id, n.mesh.userData.state, true)); links.forEach((L) => setLink(L.id, L.state, true));
    world.children.forEach((o) => { if (o.userData.zone) o.material.color.setHex(P.group); });
    themed.forEach((f) => f()); labels.forEach((d) => d()); start();
  }
  new MutationObserver(applyTheme).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", applyTheme);

  // ----- Boucle : on ne dessine que si la scène est visible ; au repos, plus aucune image -----
  let visible = false, raf = 0, last = 0, idleFrames = 0; const tickers = new Set();
  function resize() { const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); camera.aspect = w / h; fit(); shadowDirty = true; start(); }
  new ResizeObserver(resize).observe(host);
  const near = (a, b) => Math.abs(a.r - b.r) + Math.abs(a.g - b.g) + Math.abs(a.b - b.b) < 0.004;
  function frame(t) {
    // raf reste non nul pendant l'image : un start() appelé en cours de route (contrôles, animations)
    // ne doit pas programmer une deuxième image en parallèle, sinon leur nombre double à chaque image.
    raf = -1; if (!visible || document.hidden) { raf = 0; return; }
    const dt = Math.min(0.05, (t - last) / 1000 || 0.016); last = t; const time = t / 1000;
    let busy = packets.size > 0 || tickers.size > 0;
    packets.forEach((pk) => {
      const L = links.get(pk.path[pk.seg].id); if (!L) { dropPacket(pk); return; }
      pk.t += (dt * pk.speed) / Math.max(L.total, 0.5);
      if (pk.t >= 1) { pk.t = 0; pk.seg++; if (pk.seg >= pk.path.length) { if (pk.loop) { pk.seg = 0; pk.hist.length = 0; } else { dropPacket(pk); pk.done?.(); return; } } }
      const c = pk.path[pk.seg]; const p = pointOn(links.get(c.id), pk.t, c.rev); pk.m.position.set(p.x, p.y + pk.y, p.z);
      pk.hist.unshift(pk.m.position.clone()); if (pk.hist.length > 10) pk.hist.length = 10;
      pk.trail.forEach((tr, i) => { const h = pk.hist[(i + 1) * 3]; tr.visible = !!h; if (h) tr.position.copy(h); });
    });
    if (fading.size) {
      const k = 1 - Math.exp(-dt * 9);
      fading.forEach((x) => {
        if (x.mesh) { const m = x.mesh.material; m.color.lerp(x.tc, k); m.emissive.lerp(x.te, k);
          if (near(m.color, x.tc) && near(m.emissive, x.te)) { m.color.copy(x.tc); m.emissive.copy(x.te); fading.delete(x); } }
        else { x.mat.color.lerp(x.tc, k); x.mat.opacity += (x.to - x.mat.opacity) * k;
          if (near(x.mat.color, x.tc) && Math.abs(x.mat.opacity - x.to) < 0.004) { x.mat.color.copy(x.tc); x.mat.opacity = x.to; fading.delete(x); } }
      });
      busy = true;
    }
    anims.forEach((a) => { if (a(dt, time)) busy = true; });
    tickers.forEach((fn) => { if (fn(dt) === false) tickers.delete(fn); });
    const moving = controls.update();
    if (shadowDirty) { renderer.shadowMap.needsUpdate = true; shadowDirty = false; }
    renderer.render(scene, camera);
    idleFrames = busy || moving ? 0 : idleFrames + 1;
    raf = idleFrames < 3 ? requestAnimationFrame(frame) : 0;
  }
  function start() { if (!raf && visible) { last = performance.now(); idleFrames = 0; raf = requestAnimationFrame(frame); } }
  controls.addEventListener("change", start); controls.addEventListener("start", start);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) { start(); intro(); } }, { threshold: 0.15 }).observe(host);
  document.addEventListener("visibilitychange", start);

  return {
    node, zone, link, setNode, setLink, relabel, packet, flow, stopPackets, fit, start, nodes, links,
    screen, progress, leds, rings, waves, mast, padlock, lock, chart, lamps, lamp, spinner, spin, burst, pop,
    tick(fn) { tickers.add(fn); start(); },
    wait: (ms) => new Promise((r) => setTimeout(r, opts.reduced ? Math.min(ms, 300) : ms)),
    setView(v) { Object.assign(view, v); fit(); start(); },
    done() { resize(); applyTheme(); shadowDirty = true; },
  };
}
