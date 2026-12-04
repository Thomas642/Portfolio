// Baie 3D interactive du haut de page (Three.js, compilée dans assets/rack3d.js par esbuild).
// Rotation au doigt ou à la souris, vue éclatée, équipements cliquables menant aux études de cas.
import {
  WebGLRenderer, Scene, PerspectiveCamera, HemisphereLight, DirectionalLight, Group, Mesh, BoxGeometry,
  PlaneGeometry, MeshStandardMaterial, ShadowMaterial, CanvasTexture, SRGBColorSpace, Raycaster, Vector2,
  PCFShadowMap, Color, InstancedMesh, Object3D,
} from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

const U = 0.09, W = 1.0, D = 1.0, RACK_U = 14;

function canvasTex(draw, w = 512, h = 64) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const g = c.getContext("2d"); draw(g, w, h);
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 4; return t;
}
const mono = (px) => `600 ${px}px "IBM Plex Mono", ui-monospace, monospace`;
function label(g, text, x, y, color, px = 15) { g.fillStyle = color; g.font = mono(px); g.textBaseline = "middle"; g.fillText(text, x, y); }
function ports(g, x0, y0, cols, rows, pw, ph, gap) {
  const out = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const x = x0 + c * (pw + gap) + Math.floor(c / 6) * 6, y = y0 + r * (ph + gap);
    g.fillStyle = "#0c1113"; g.fillRect(x, y, pw, ph); out.push([x + pw - 4, y + 3]);
  }
  return out;
}
// Façades dessinées : renvoient aussi la position des voyants (en coordonnées de texture)
const FACES = {
  patch: (lab) => canvasTex((g, w, h) => { g.fillStyle = "#262f33"; g.fillRect(0, 0, w, h); label(g, lab, 14, h / 2, "#9fb3b2"); ports(g, 96, 12, 24, 2, 14, 16, 2); }),
  switch: (lab, leds) => canvasTex((g, w, h) => { g.fillStyle = "#dfe6e8"; g.fillRect(0, 0, w, h); label(g, lab, 14, h / 2, "#34484e");
    leds.push(...ports(g, 96, 12, 12, 2, 22, 16, 4)); g.fillStyle = "#0c1113"; g.fillRect(w - 70, 14, 22, 16); g.fillRect(w - 42, 14, 22, 16); g.fillRect(w - 70, 34, 22, 16); g.fillRect(w - 42, 34, 22, 16); }),
  fw: (lab) => canvasTex((g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, "#c24c33"); gr.addColorStop(1, "#97361f"); g.fillStyle = gr; g.fillRect(0, 0, w, h); label(g, lab, 14, h / 2, "#ffe7df");
    for (let i = 0; i < 8; i++) { g.fillStyle = "#3a1810"; g.fillRect(150 + i * 30, 22, 20, 20); } }),
  server: (lab) => canvasTex((g, w, h) => { g.fillStyle = "#222b2e"; g.fillRect(0, 0, w, h); label(g, lab, 14, h / 2, "#9fb3b2", 16);
    for (let r = 0; r < 2; r++) for (let c = 0; c < 6; c++) { g.fillStyle = "#11181a"; g.fillRect(110 + c * 60, 14 + r * 52, 54, 44); g.strokeStyle = "#3c4c51"; g.lineWidth = 2; g.strokeRect(110 + c * 60, 14 + r * 52, 54, 44); g.fillStyle = "#2f3c40"; g.fillRect(116 + c * 60, 30 + r * 52, 42, 4); } }, 512, 128),
  mon: (lab) => canvasTex((g, w, h) => { g.fillStyle = "#1c2427"; g.fillRect(0, 0, w, h); label(g, lab, 14, h / 2, "#9fb3b2");
    g.fillStyle = "#0b1012"; g.fillRect(110, 12, 300, 40); g.strokeStyle = "#5db7d2"; g.lineWidth = 3; g.beginPath(); for (let x = 0; x <= 300; x += 10) g.lineTo(110 + x, 34 + Math.sin(x / 18) * 10 + (x % 40 === 0 ? -6 : 0)); g.stroke(); }),
  ups: (lab) => canvasTex((g, w, h) => { g.fillStyle = "#1a2124"; g.fillRect(0, 0, w, h); label(g, lab, 14, h / 2, "#9fb3b2", 16);
    g.fillStyle = "#0b1012"; g.fillRect(130, 44, 260, 40); g.fillStyle = "#095f78"; g.fillRect(134, 48, 210, 32); label(g, "82 %", 400, 64, "#9fb3b2", 18); }, 512, 128),
  node: (lab, leds) => canvasTex((g, w, h) => { g.fillStyle = "#273034"; g.fillRect(0, 0, w, h); label(g, lab, 14, h / 2, "#9fb3b2");
    for (let i = 0; i < 4; i++) { g.fillStyle = "#0c1113"; g.fillRect(130 + i * 34, 20, 26, 22); } leds.push([300, 30], [320, 30]); g.fillStyle = "#11181a"; g.fillRect(360, 18, 130, 28); }),
  blank: () => canvasTex((g, w, h) => { g.fillStyle = "#1e2629"; g.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 8) { g.fillStyle = "#192124"; g.fillRect(x, 6, 4, h - 12); } }),
};

export function mountRack(host, units, opts = {}) {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap;
  renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true; // ombres recalculées seulement quand les équipements bougent
  const canvas = renderer.domElement; canvas.className = "rack3d-canvas";
  canvas.setAttribute("aria-hidden", "true");
  host.prepend(canvas);

  const scene = new Scene();
  const camera = new PerspectiveCamera(30, 1, 0.1, 50);
  camera.position.set(2.6, 1.15, 3.6);
  scene.add(new HemisphereLight(0xe8f1f3, 0x1a2023, 1.6));
  const sun = new DirectionalLight(0xffffff, 2.4); sun.position.set(3, 5, 4); sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, far: 20 }); scene.add(sun);
  const floor = new Mesh(new PlaneGeometry(8, 8), new ShadowMaterial({ opacity: 0.22 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);

  // Châssis de la baie
  const rack = new Group(); scene.add(rack);
  const H = RACK_U * U + 0.12;
  const metal = new MeshStandardMaterial({ color: 0x20292c, roughness: 0.55, metalness: 0.6 });
  const panel = (w, h, d, x, y, z) => { const m = new Mesh(new BoxGeometry(w, h, d), metal); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; rack.add(m); };
  panel(0.04, H, D, -W / 2 - 0.02, H / 2, 0); panel(0.04, H, D, W / 2 + 0.02, H / 2, 0);
  panel(W + 0.08, 0.04, D, 0, H + 0.02, 0); panel(W + 0.08, 0.06, D, 0, 0.03, 0); panel(W + 0.08, H, 0.03, 0, H / 2, -D / 2);
  const railMat = new MeshStandardMaterial({ color: 0x3a484d, roughness: 0.4, metalness: 0.8 });
  for (const x of [-W / 2 + 0.03, W / 2 - 0.03]) { const r = new Mesh(new BoxGeometry(0.03, H - 0.08, 0.02), railMat); r.position.set(x, H / 2, D / 2 - 0.06); rack.add(r); }

  // Équipements
  const pickables = []; const ledSpots = [];
  let slot = RACK_U;
  const bodyMat = new MeshStandardMaterial({ color: 0x2a3438, roughness: 0.5, metalness: 0.5 });
  units.forEach((u, i) => {
    const h = u.u * U - 0.008; slot -= u.u;
    const leds = [];
    const tex = FACES[u.kind](u.label, leds);
    const front = new MeshStandardMaterial({ map: tex, roughness: 0.45, metalness: 0.25, emissive: new Color(0x000000) });
    const mats = [bodyMat, bodyMat, bodyMat, bodyMat, front, bodyMat];
    const dev = new Mesh(new BoxGeometry(W - 0.1, h, D - 0.16), mats);
    dev.castShadow = dev.receiveShadow = true;
    const y0 = 0.08 + slot * U + h / 2;
    dev.position.set(0, y0, 0.02);
    dev.userData = { ...u, baseY: y0, index: i, out: 0, front };
    rack.add(dev); if (u.href) pickables.push(dev);
    leds.forEach(([tx, ty]) => ledSpots.push({ dev, x: (tx / 512 - 0.5) * (W - 0.1), y: (0.5 - ty / 64) * h }));
  });
  // Voyants : un seul maillage instancié, clignotement en changeant la couleur de quelques instances
  const ledMesh = new InstancedMesh(new BoxGeometry(0.008, 0.008, 0.004), new MeshStandardMaterial({ color: 0xffffff, emissive: 0x2bd46f, emissiveIntensity: 1.4 }), ledSpots.length);
  const tmp = new Object3D(); const on = new Color(0x39d07a), off = new Color(0x1f2a2c);
  rack.add(ledMesh);
  function placeLeds() {
    ledSpots.forEach((s, k) => { tmp.position.set(s.x, s.dev.position.y + s.y, s.dev.position.z + (D - 0.16) / 2 + 0.003); tmp.updateMatrix(); ledMesh.setMatrixAt(k, tmp.matrix); });
    ledMesh.instanceMatrix.needsUpdate = true;
  }
  ledSpots.forEach((_, k) => ledMesh.setColorAt(k, Math.random() < 0.8 ? on : off));
  placeLeds();
  rack.position.y = 0; rack.rotation.y = -0.35;

  // Thème : châssis plus clair et ombre plus marquée en sombre, pour rester lisible sur le fond
  const darkQ = matchMedia("(prefers-color-scheme: dark)");
  function applyTheme() {
    const t = document.documentElement.dataset.theme;
    const dark = t ? t === "dark" : darkQ.matches;
    metal.color.setHex(dark ? 0x46565c : 0x20292c);
    railMat.color.setHex(dark ? 0x6b7e84 : 0x3a484d);
    floor.material.opacity = dark ? 0.55 : 0.22;
  }
  applyTheme();
  new MutationObserver(applyTheme).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  darkQ.addEventListener?.("change", applyTheme);

  // Contrôles : rotation seulement, au doigt ou à la souris
  const controls = new OrbitControls(camera, canvas);
  controls.target.set(0, H / 2, 0); controls.enableZoom = false; controls.enablePan = false; controls.enableDamping = true;
  controls.minPolarAngle = 0.9; controls.maxPolarAngle = 1.75; controls.rotateSpeed = 0.7;
  controls.autoRotate = !opts.reduced && !opts.tour; controls.autoRotateSpeed = 0.6;
  let dragging = false;
  controls.addEventListener("start", () => { controls.autoRotate = false; dragging = true; host.classList.add("touched"); });
  controls.addEventListener("end", () => { dragging = false; });
  // Visite : sur écran tactile, la baie ne capte pas le doigt pour laisser défiler la page
  // Accueil : rotation horizontale au doigt, le glissement vertical fait défiler la page
  if (matchMedia("(pointer: coarse)").matches) {
    canvas.style.touchAction = "pan-y";
    if (opts.tour) controls.enabled = false;
    else { controls.minPolarAngle = controls.maxPolarAngle = Math.acos((camera.position.y - controls.target.y) / camera.position.distanceTo(controls.target)); }
  }

  // Cadrage d'un ou plusieurs équipements (visite guidée)
  let focusSet = null; let tween = false;
  const camGoal = camera.position.clone(); const tgtGoal = controls.target.clone();
  const VIEWS = { all: [2.6, 1.15, 3.6], close: [2.35, 0.45, 3.35], side: [-2.45, 0.5, 3.15] };
  function focus(indices, view = "close") {
    focusSet = indices && indices.length ? new Set(indices) : null;
    const devs = rack.children.filter((m) => m.userData.baseY !== undefined && (!focusSet || focusSet.has(m.userData.index)));
    const y = focusSet ? devs.reduce((a, m) => a + m.userData.baseY, 0) / devs.length : H / 2;
    const [x, dy, z] = VIEWS[view] || VIEWS.close;
    tgtGoal.set(0, y, 0.2); camGoal.set(x, y + dy, z); tween = true;
    rack.children.forEach((m) => { if (m.userData.front) m.userData.front.color.setHex(!focusSet || focusSet.has(m.userData.index) ? 0xffffff : 0x5a6366); });
    start();
  }

  // Vue éclatée
  let exploded = false;
  const setExploded = (v) => { exploded = v; host.classList.toggle("exploded", v); };

  // Sélection d'un équipement
  const ray = new Raycaster(); const ptr = new Vector2(); let selected = null; let downAt = null;
  canvas.addEventListener("pointerdown", (e) => { downAt = [e.clientX, e.clientY]; });
  canvas.addEventListener("pointerup", (e) => {
    if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 6) return; // c'était une rotation
    const r = canvas.getBoundingClientRect(); ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ptr, camera); const hit = ray.intersectObjects(pickables, false)[0];
    select(hit ? hit.object : null);
  });
  function select(dev) {
    if (selected) selected.userData.front.emissive.setHex(0x000000);
    selected = dev && dev !== selected ? dev : null;
    if (selected) selected.userData.front.emissive.setHex(0x0b3a48);
    opts.onSelect?.(selected ? selected.userData : null);
  }

  // Boucle de rendu : seulement quand la baie est visible et l'onglet actif
  let visible = true, last = 0, blinkAt = 0, raf = 0;
  function resize() { const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); renderer.shadowMap.needsUpdate = true; }
  new ResizeObserver(resize).observe(host); resize();
  function frame(t) {
    raf = 0; if (!visible || document.hidden) return;
    const dt = Math.min(0.05, (t - last) / 1000 || 0.016); last = t;
    let moving = false;
    rack.children.forEach((m) => {
      if (m.userData.baseY === undefined) return;
      const goal = exploded ? 0.28 + (m.userData.index % 2) * 0.12 : 0;
      const sel = m === selected || (focusSet && focusSet.has(m.userData.index)) ? 0.22 : 0;
      const z = 0.02 + goal + sel; const y = m.userData.baseY + (exploded ? (m.userData.index - units.length / 2) * 0.035 : 0);
      const nz = m.position.z + (z - m.position.z) * Math.min(1, dt * 8), ny = m.position.y + (y - m.position.y) * Math.min(1, dt * 8);
      if (Math.abs(nz - m.position.z) > 1e-4 || Math.abs(ny - m.position.y) > 1e-4) moving = true;
      m.position.z = nz; m.position.y = ny;
    });
    if (moving) { placeLeds(); renderer.shadowMap.needsUpdate = true; }
    if (!opts.reduced && t - blinkAt > 220) { blinkAt = t; for (let n = 0; n < 6; n++) { const k = Math.floor(Math.random() * ledSpots.length); ledMesh.setColorAt(k, Math.random() < 0.75 ? on : off); } ledMesh.instanceColor.needsUpdate = true; }
    if (tween && !dragging) {
      const k = Math.min(1, dt * 3.2);
      camera.position.lerp(camGoal, k); controls.target.lerp(tgtGoal, k);
      if (camera.position.distanceTo(camGoal) < 0.002) tween = false;
    }
    controls.update();
    renderer.render(scene, camera);
    raf = requestAnimationFrame(frame);
  }
  const start = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) start(); }).observe(host);
  document.addEventListener("visibilitychange", start);
  start();
  return { setExploded, isExploded: () => exploded, select, focus };
}
