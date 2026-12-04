// Moteur commun des scènes 3D des études de cas : nœuds étiquetés, liaisons, paquets animés,
// états (actif, terminé, coupé…), sélection au toucher, adaptation au thème, rendu suspendu hors écran.
import {
  WebGLRenderer, Scene, PerspectiveCamera, HemisphereLight, DirectionalLight, Group, Mesh, BoxGeometry,
  CylinderGeometry, SphereGeometry, PlaneGeometry, MeshStandardMaterial, MeshBasicMaterial, ShadowMaterial,
  CanvasTexture, SRGBColorSpace, Sprite, SpriteMaterial, Raycaster, Vector2, Vector3, Box3, PCFShadowMap,
  EdgesGeometry, LineSegments, LineBasicMaterial, Quaternion,
} from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

const PALETTE = {
  light: { node: 0xf4f7f7, core: 0x0b6e8a, text: "#152120", sub: "#4b5b5a", card: "rgba(255,255,255,0.94)", cardLine: "#b4c1c0",
    link: 0x8a9a9c, linkOn: 0x0b6e8a, active: 0x1f9d57, done: 0x0b6e8a, warn: 0xd98a1c, off: 0xb8c0c1, cut: 0xc0392b, floor: 0.18, group: 0x0b6e8a },
  dark: { node: 0x34444a, core: 0x2c8fae, text: "#e6eeee", sub: "#a9b9b8", card: "rgba(22,32,35,0.94)", cardLine: "#3b4d51",
    link: 0x5e7177, linkOn: 0x5db7d2, active: 0x39d07a, done: 0x5db7d2, warn: 0xe2a84b, off: 0x4a5659, cut: 0xff6b5b, floor: 0.5, group: 0x5db7d2 },
};

function isDark() {
  const t = document.documentElement.dataset.theme;
  return t ? t === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

export function createScene(host, opts = {}) {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap;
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
    spr.userData.redraw = (t, s) => { title = t; sub = s; draw(); };
    return spr;
  }

  // ----- Nœuds -----
  function node(id, o) {
    const [w, h, d] = o.size || [1, 0.5, 1];
    const mat = new MeshStandardMaterial({ color: o.core ? P.core : P.node, roughness: 0.55, metalness: 0.15 });
    const m = new Mesh(new BoxGeometry(w, h, d), mat);
    m.position.set(o.pos[0], (o.pos[1] ?? 0) + h / 2, o.pos[2]); m.castShadow = m.receiveShadow = true;
    m.userData = { id, info: o.info, core: !!o.core, state: "idle" };
    world.add(m);
    let label = null;
    if (o.label) { label = makeLabel(o.label, o.sub, o.labelWidth); label.position.set(m.position.x, m.position.y + h / 2 + 0.38 + (o.labelLift || 0), m.position.z); world.add(label); }
    const n = { id, mesh: m, label, o, top: () => new Vector3(m.position.x, m.position.y + h / 2, m.position.z), center: () => m.position.clone() };
    nodes.set(id, n); return n;
  }
  function setNode(id, state) {
    const n = nodes.get(id); if (!n) return; n.mesh.userData.state = state;
    const c = { idle: n.o.core ? P.core : P.node, active: P.active, ok: P.active, done: P.done, warn: P.warn, off: P.off, cut: P.cut }[state];
    n.mesh.material.color.setHex(c);
    n.mesh.material.emissive.setHex(state === "active" ? c : 0x000000); n.mesh.material.emissiveIntensity = state === "active" ? 0.35 : 0;
  }
  function relabel(id, title, sub) { nodes.get(id)?.label?.userData.redraw(title, sub); }

  // Groupe (zone en pointillés : DMZ, VPS, site…)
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
    const pts = o.via ? [A, ...o.via.map((v) => new Vector3(...v)), B] : [A, B];
    pts.forEach((p, i) => { if (o.ground !== false) pts[i] = new Vector3(p.x, y, p.z); });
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
    const L = { id, grp, mat, segs, total: segs.reduce((a, s) => a + s[2], 0), o, state: "idle" };
    if (o.label) { const s = makeLabel(o.label, null, o.labelWidth || 1.1); const mid = pointOn(L, o.labelAt ?? 0.5); s.position.set(mid.x, y + 0.32, mid.z); world.add(s); L.labelSprite = s; }
    links.set(id, L); return L;
  }
  function setLink(id, state) {
    const L = links.get(id); if (!L) return; L.state = state;
    L.mat.color.setHex({ idle: L.o.color ?? P.link, on: P.linkOn, active: P.active, cut: P.cut, off: P.off }[state]);
    L.mat.opacity = state === "off" ? 0.25 : L.o.dashed && state === "idle" ? 0.55 : 1;
    L.grp.visible = state !== "hidden"; if (L.labelSprite) L.labelSprite.visible = state !== "hidden";
  }
  function pointOn(L, t, reverse) {
    let d = (reverse ? 1 - t : t) * L.total;
    for (const [p, q, len] of L.segs) { if (d <= len) return p.clone().lerp(q, d / len); d -= len; }
    const last = L.segs[L.segs.length - 1]; return last ? last[1].clone() : new Vector3();
  }

  // ----- Paquets animés -----
  const pktGeo = new SphereGeometry(0.075, 12, 10);
  function packet(linkIds, o = {}) {
    const mat = new MeshBasicMaterial({ color: o.color ?? P.active });
    const m = new Mesh(pktGeo, mat); world.add(m);
    const path = (Array.isArray(linkIds) ? linkIds : [linkIds]).map((x) => (typeof x === "string" ? { id: x, rev: false } : x));
    m.userData.packet = true;
    const pk = { m, path, t: 0, seg: 0, speed: o.speed ?? 1.6, loop: !!o.loop, done: o.done, y: o.lift ?? 0.12 };
    packets.add(pk); return pk;
  }
  function stopPackets() { packets.forEach((p) => world.remove(p.m)); packets.clear(); }
  function flow(linkIds, o = {}) { // envoie un paquet et résout la promesse à son arrivée
    return new Promise((res) => { if (opts.reduced) { res(); return; } packet(linkIds, { speed: 2.8, ...o, done: res }); start(); });
  }

  // ----- Caméra cadrée sur toute la scène, adaptée au format -----
  let view = { theta: opts.theta ?? 0.55, phi: opts.phi ?? 0.95, pad: opts.pad ?? 1 };
  const controls = new OrbitControls(camera, canvas);
  controls.enableZoom = false; controls.enablePan = false; controls.enableDamping = true; controls.rotateSpeed = 0.6;
  controls.minPolarAngle = 0.35; controls.maxPolarAngle = 1.35;
  if (opts.limitAzimuth !== false) { controls.minAzimuthAngle = -1.2; controls.maxAzimuthAngle = 1.2; }
  if (matchMedia("(pointer: coarse)").matches) { canvas.style.touchAction = "pan-y"; } // le glissement vertical fait défiler la page
  // Cadrage : on projette les coins de la scène à l'écran et on ajuste distance et cible
  // jusqu'à ce que tout tienne dans le cadre, quel que soit le format (large ou téléphone).
  const corners = (b) => [0, 1, 2, 3, 4, 5, 6, 7].map((i) => new Vector3(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z));
  const cur = () => (camera.aspect < 1.1 && opts.narrow ? { ...view, ...opts.narrow } : view);
  function place(target, dist) {
    const view = cur();
    camera.position.set(target.x + dist * Math.sin(view.phi) * Math.sin(view.theta), target.y + dist * Math.cos(view.phi), target.z + dist * Math.sin(view.phi) * Math.cos(view.theta));
    camera.lookAt(target); camera.updateMatrixWorld(); camera.updateProjectionMatrix();
  }
  function extent(pts) {
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    pts.forEach((p) => { const q = p.clone().project(camera); x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); });
    return { x0, x1, y0, y1 };
  }
  function fit() {
    const box = new Box3(); world.children.forEach((o) => { if (o.visible && !o.userData.packet) box.expandByObject(o); });
    if (box.isEmpty()) return;
    const pts = corners(box); const target = box.getCenter(new Vector3()); const size = box.getSize(new Vector3()).length();
    const m = 0.92 / (cur().pad ?? 1); // part du cadre occupée
    for (let pass = 0; pass < 3; pass++) {
      let lo = size * 0.2, hi = size * 6;
      for (let i = 0; i < 22; i++) { const mid = (lo + hi) / 2; place(target, mid); const e = extent(pts); (Math.max(-e.x0, e.x1, -e.y0, e.y1) > m ? (lo = mid) : (hi = mid)); }
      place(target, hi); const e = extent(pts);
      // recentre : décale la cible selon l'écart du centre projeté
      const cx = (e.x0 + e.x1) / 2, cy = (e.y0 + e.y1) / 2;
      const d = camera.position.distanceTo(target); const vh = 2 * d * Math.tan(camera.fov * Math.PI / 360); const vw = vh * camera.aspect;
      const right = new Vector3().setFromMatrixColumn(camera.matrixWorld, 0); const upv = new Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
      target.addScaledVector(right, cx * vw / 2).addScaledVector(upv, cy * vh / 2);
    }
    controls.target.copy(target); controls.update();
  }

  // ----- Sélection d'un nœud -----
  const ray = new Raycaster(); const ptr = new Vector2(); let downAt = null;
  canvas.addEventListener("pointerdown", (e) => { downAt = [e.clientX, e.clientY]; });
  canvas.addEventListener("pointerup", (e) => {
    if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 6 || !opts.onPick) return;
    const r = canvas.getBoundingClientRect(); ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ptr, camera);
    const hit = ray.intersectObjects([...nodes.values()].filter((n) => n.o.info).map((n) => n.mesh), false)[0];
    opts.onPick(hit ? hit.object.userData : null);
  });

  // ----- Thème -----
  function applyTheme() {
    P = PALETTE[isDark() ? "dark" : "light"]; floor.material.opacity = P.floor;
    nodes.forEach((n) => setNode(n.id, n.mesh.userData.state)); links.forEach((L) => setLink(L.id, L.state));
    world.children.forEach((o) => { if (o.userData.zone) o.material.color.setHex(P.group); });
    labels.forEach((d) => d()); start();
  }
  new MutationObserver(applyTheme).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", applyTheme);

  // ----- Boucle : on ne dessine que si la scène est visible ; au repos, rendu à la demande -----
  let visible = true, raf = 0, last = 0, idleFrames = 0; const tickers = new Set();
  function resize() { const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); camera.aspect = w / h; fit(); start(); }
  new ResizeObserver(resize).observe(host);
  function frame(t) {
    raf = 0; if (!visible || document.hidden) return;
    const dt = Math.min(0.05, (t - last) / 1000 || 0.016); last = t;
    let busy = packets.size > 0 || tickers.size > 0;
    packets.forEach((pk) => {
      const step = pk.path[pk.seg]; const L = links.get(step.id); if (!L) { packets.delete(pk); return; }
      pk.t += (dt * pk.speed) / Math.max(L.total, 0.5);
      if (pk.t >= 1) { pk.t = 0; pk.seg++; if (pk.seg >= pk.path.length) { if (pk.loop) pk.seg = 0; else { world.remove(pk.m); packets.delete(pk); pk.done?.(); return; } } }
      const cur = pk.path[pk.seg]; const p = pointOn(links.get(cur.id), pk.t, cur.rev); pk.m.position.set(p.x, p.y + pk.y, p.z);
    });
    tickers.forEach((fn) => { if (fn(dt) === false) tickers.delete(fn); });
    const moving = controls.update();
    renderer.render(scene, camera);
    idleFrames = busy || moving ? 0 : idleFrames + 1;
    if (idleFrames < 30) raf = requestAnimationFrame(frame);
  }
  function start() { if (!raf && visible) { last = performance.now(); raf = requestAnimationFrame(frame); } }
  controls.addEventListener("change", start);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) start(); }).observe(host);
  document.addEventListener("visibilitychange", start);

  const api = {
    node, zone, link, setNode, setLink, relabel, packet, flow, stopPackets, fit, start, nodes, links,
    tick(fn) { tickers.add(fn); start(); },
    wait: (ms) => new Promise((r) => setTimeout(r, opts.reduced ? Math.min(ms, 300) : ms)),
    setView(v) { Object.assign(view, v); fit(); start(); },
    done() { resize(); applyTheme(); },
  };
  return api;
}
