// Point d'entrée des pages de projets : ajoute la scène 3D au-dessus du schéma d'architecture.
// Sans WebGL, ou avec « réduire les animations », la page garde son schéma 2D, sans changement.
import { createScene, SCENES } from "./scenes.js";

const PAGES = { deploiement: "deploiement", deployment: "deploiement", leon: "leon", guacamole: "guacamole",
  kernelac: "kernelac", observabilite: "observabilite", observability: "observabilite", bako: "bako" };
// Angle de vue par scène ; « narrow » : vue de biais pour les écrans étroits, où la scène s'étire en profondeur.
const VIEWS = { leon: { theta: 0.3, phi: 0.92, labelScale: 1.1 }, deploiement: { theta: 0.18, phi: 0.88 }, guacamole: { theta: 0.3, phi: 0.92 },
  kernelac: { theta: 0.25, phi: 0.9 }, observabilite: { theta: 0.22, phi: 0.95 }, bako: { theta: 0.25, phi: 0.95 } };
const NARROW = { theta: 1.05, phi: 0.78 };

function webglOK() {
  try { const c = document.createElement("canvas"); return !!(window.WebGLRenderingContext && (c.getContext("webgl2") || c.getContext("webgl"))); } catch { return false; }
}

const key = PAGES[(location.pathname.split("/").pop() || "").replace(/\.html$/, "")];
const figure = document.querySelector("figure.diagram");
if (key && figure && webglOK() && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
  const fr = !document.documentElement.lang.startsWith("en");
  const T = fr ? { title: "Vue 3D interactive", hint: "Glissez pour faire tourner · touchez un élément", close: "Fermer", show2d: "Schéma 2D", show3d: "Vue 3D" }
    : { title: "Interactive 3D view", hint: "Drag to rotate · tap an element", close: "Close", show2d: "2D diagram", show3d: "3D view" };

  const box = document.createElement("div"); box.className = "scene3d"; box.dataset.scene = key;
  box.innerHTML = `<div class="scene3d-head"><p class="scene3d-title"></p><p class="scene3d-hint"></p></div>
    <div class="scene3d-stage"><div class="scene3d-info" hidden><span class="scene3d-tag"></span><strong></strong><ul></ul><button type="button" class="scene3d-close">×</button></div></div>
    <div class="scene3d-bar"><p class="scene3d-status" aria-live="polite"></p><div class="scene3d-actions"></div></div>
    <div class="scene3d-result" hidden></div><p class="scene3d-note" hidden></p>`;
  box.querySelector(".scene3d-title").textContent = T.title;
  box.querySelector(".scene3d-hint").textContent = T.hint;
  figure.before(box);

  const $ = (s) => box.querySelector(s);
  const actions = $(".scene3d-actions"), info = $(".scene3d-info");
  $(".scene3d-close").setAttribute("aria-label", T.close);
  $(".scene3d-close").addEventListener("click", () => { info.hidden = true; });

  const ui = {
    onPick: null,
    status(t) { $(".scene3d-status").textContent = t; },
    note(t) { const n = $(".scene3d-note"); n.textContent = t || ""; n.hidden = !t; },
    button(label, fn, primary) {
      const b = document.createElement("button"); b.type = "button"; b.className = "scene3d-btn" + (primary ? " primary" : ""); b.textContent = label;
      b.addEventListener("click", () => { info.hidden = true; fn(); }); actions.append(b); return b;
    },
    info(d) {
      $(".scene3d-tag").textContent = d.tag || ""; info.querySelector("strong").textContent = d.title;
      const ul = info.querySelector("ul"); ul.replaceChildren(...d.lines.map((l) => { const li = document.createElement("li"); li.textContent = l; return li; }));
      info.hidden = false;
    },
    result(r) {
      const el = $(".scene3d-result"); if (!r) { el.hidden = true; el.replaceChildren(); return; }
      const max = Math.max(...r.rows.map((x) => x[1]));
      el.innerHTML = `<p class="scene3d-result-title"></p>` + r.rows.map(() => `<div class="scene3d-row"><span class="k"></span><span class="bar"><i></i></span><span class="v"></span><span class="d"></span></div>`).join("");
      el.querySelector(".scene3d-result-title").textContent = r.title;
      el.querySelectorAll(".scene3d-row").forEach((row, i) => {
        const [k, v, d] = r.rows[i]; row.querySelector(".k").textContent = k; row.querySelector(".v").textContent = `${v} min`; row.querySelector(".d").textContent = d;
        row.querySelector("i").style.setProperty("--w", (v / max).toFixed(3));
      });
      el.hidden = false;
    },
  };

  const S = createScene($(".scene3d-stage"), { ...VIEWS[key], narrow: NARROW, onPick: (d) => (d ? ui.onPick?.(d) : (info.hidden = true)) });
  const init = SCENES[key](S, ui, fr);

  const toggle = document.createElement("button"); toggle.type = "button"; toggle.className = "scene3d-btn ghost"; toggle.textContent = T.show2d;
  toggle.setAttribute("aria-pressed", "false");
  toggle.addEventListener("click", () => {
    const on2d = !box.classList.contains("show-2d"); box.classList.toggle("show-2d", on2d); figure.classList.toggle("behind-3d", !on2d);
    toggle.textContent = on2d ? T.show3d : T.show2d; toggle.setAttribute("aria-pressed", String(on2d));
    if (!on2d) S.done();
  });
  actions.append(toggle);

  box.classList.add("ready"); figure.classList.add("behind-3d");
  S.done(); init?.();
  box.addEventListener("pointerdown", () => box.classList.add("touched"), { once: true });
}
