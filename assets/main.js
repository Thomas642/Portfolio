const root = document.documentElement;

// ---------- Textes selon la langue de la page ----------
const EN = (root.lang || "").startsWith("en");
const T = EN ? {
  toLight: "Switch to light theme", toDark: "Switch to dark theme",
  project: (n) => `${n} project${n > 1 ? "s" : ""}`,
  kinds: { all: "", pro: " (work)", perso: " (personal)", ecole: " (school)" },
  copied: "Copied", selected: "Selected", copy: "Copy",
  withTool: (n, t) => `${n} project${n > 1 ? "s" : ""} using ${t}`,
} : {
  toLight: "Passer en thème clair", toDark: "Passer en thème sombre",
  project: (n) => `${n} projet${n > 1 ? "s" : ""}`,
  kinds: { all: "", pro: " pro", perso: " perso", ecole: " d'école" },
  copied: "Copié", selected: "Sélectionné", copy: "Copier",
  withTool: (n, t) => `${n} projet${n > 1 ? "s" : ""} avec ${t}`,
};

// ---------- Thème clair / sombre ----------
const themeBtn = document.getElementById("theme-toggle");
const darkQuery = window.matchMedia("(prefers-color-scheme: dark)");

function currentTheme() {
  return root.dataset.theme || (darkQuery.matches ? "dark" : "light");
}
function updateThemeLabel() {
  if (!themeBtn) return;
  themeBtn.setAttribute("aria-label", currentTheme() === "dark" ? T.toLight : T.toDark);
}
try {
  const saved = localStorage.getItem("theme");
  if (saved === "light" || saved === "dark") root.dataset.theme = saved;
} catch (e) { /* stockage indisponible : on suit le réglage de l'appareil */ }
updateThemeLabel();
darkQuery.addEventListener?.("change", updateThemeLabel);
themeBtn?.addEventListener("click", () => {
  const next = currentTheme() === "dark" ? "light" : "dark";
  root.dataset.theme = next;
  try { localStorage.setItem("theme", next); } catch (e) {}
  updateThemeLabel();
});

// ---------- Barre de progression + bouton retour en haut ----------
const bar = document.getElementById("progress-bar");
const toTop = document.getElementById("to-top");
let ticking = false;
function onScroll() {
  const max = document.documentElement.scrollHeight - window.innerHeight;
  const ratio = max > 0 ? Math.min(1, window.scrollY / max) : 0;
  if (bar) bar.style.transform = `scaleX(${ratio})`;
  if (toTop) toTop.hidden = window.scrollY < 700;
  ticking = false;
}
window.addEventListener("scroll", () => {
  if (!ticking) { requestAnimationFrame(onScroll); ticking = true; }
}, { passive: true });
onScroll();

// ---------- Section active dans la navigation ----------
const navLinks = [...document.querySelectorAll(".mainnav a")]
  .filter((a) => (a.getAttribute("href") || "").startsWith("#"));
const nav = document.querySelector(".mainnav");
const sections = navLinks
  .map((a) => document.querySelector(a.getAttribute("href")))
  .filter(Boolean);

function setActive(id) {
  navLinks.forEach((a) => {
    const on = a.getAttribute("href") === `#${id}`;
    if (on) a.setAttribute("aria-current", "true");
    else a.removeAttribute("aria-current");
    // Sur téléphone, garde le lien actif visible dans la ligne défilante
    if (on && nav && nav.scrollWidth > nav.clientWidth) {
      nav.scrollTo({ left: a.offsetLeft - 16, behavior: "smooth" });
    }
  });
}
// En bas de page, la dernière section (souvent courte) ne peut pas atteindre la bande observée
const atBottom = () => window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 40;
if ("IntersectionObserver" in window && sections.length) {
  const visible = new Map();
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => visible.set(e.target.id, e.isIntersecting));
    if (atBottom()) return setActive(sections[sections.length - 1].id);
    const first = sections.find((s) => visible.get(s.id));
    if (first) setActive(first.id);
    else if (window.scrollY < sections[0].offsetTop - 200) setActive("");
  }, { rootMargin: !document.querySelector(".tour") ? "-35% 0px -55% 0px"
    : matchMedia("(max-width: 899px)").matches ? "-56% 0px -38% 0px" : "-45% 0px -45% 0px" }); // visite : même repère que la baie
  sections.forEach((s) => io.observe(s));
  window.addEventListener("scroll", () => {
    if (atBottom()) setActive(sections[sections.length - 1].id);
  }, { passive: true });
}

// ---------- Filtre des projets ----------
const filters = [...document.querySelectorAll(".filter")];
const projects = [...document.querySelectorAll("main [data-kind]")];
const count = document.getElementById("filter-count");
// Compteur calculé au chargement : il reste juste quand on ajoute un projet
if (count && projects.length) count.textContent = T.project(projects.length);

// Grille à deux colonnes : une dernière carte seule prend toute la largeur
function balanceGrid() {
  document.querySelectorAll(".project-grid").forEach((grid) => {
    const shown = [...grid.children].filter((c) => !c.hidden);
    [...grid.children].forEach((c) => c.classList.remove("span-all"));
    if (shown.length % 2 === 1) shown[shown.length - 1].classList.add("span-all");
  });
}
balanceGrid();

filters.forEach((btn) => btn.addEventListener("click", () => {
  const f = btn.dataset.filter;
  filters.forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
  let n = 0;
  projects.forEach((p) => {
    const show = f === "all" || p.dataset.kind === f;
    p.hidden = !show;
    if (show) n++;
  });
  if (count) count.textContent = T.project(n) + (T.kinds[f] || "");
  if (resetBtn) resetBtn.hidden = true;
  balanceGrid();
}));

// ---------- Compétences : un outil affiche les projets où il a servi ----------
const resetBtn = document.getElementById("filter-reset");
const projectsSection = document.getElementById("projets") || document.getElementById("projects");
document.querySelectorAll(".chip-link").forEach((chip) => chip.addEventListener("click", () => {
  const ids = chip.dataset.projects.split(" ");
  const label = chip.firstChild.textContent.trim();
  let n = 0;
  projects.forEach((p) => {
    const show = ids.includes(p.dataset.id);
    p.hidden = !show;
    if (show) n++;
  });
  filters.forEach((b) => b.setAttribute("aria-pressed", "false"));
  if (count) count.textContent = T.withTool(n, label);
  if (resetBtn) resetBtn.hidden = false;
  balanceGrid();
  projectsSection?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
}));
resetBtn?.addEventListener("click", () => {
  document.querySelector('.filter[data-filter="all"]')?.click();
  resetBtn.hidden = true;
});

// ---------- Détails des cartes : repliés sur téléphone, toujours ouverts sur écran large ----------
const narrow = window.matchMedia("(max-width: 760px)");
const cardDetails = [...document.querySelectorAll("details.more:not(.past)")];
function syncDetails() {
  cardDetails.forEach((d) => { d.open = !narrow.matches; });
}
syncDetails();
narrow.addEventListener?.("change", syncDetails);

// ---------- Copie de l'adresse e-mail ----------
const email = document.getElementById("email");
async function copyEmail(btn, label) {
  try {
    await navigator.clipboard.writeText(email.textContent.trim());
    btn.textContent = T.copied;
  } catch {
    // Repli : sélectionne l'adresse pour une copie manuelle
    const range = document.createRange();
    range.selectNodeContents(email);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    btn.textContent = T.selected;
  }
  setTimeout(() => { btn.textContent = label; }, 2000);
}
if (email) {
  document.querySelectorAll("#copy-email, [data-copy-email]").forEach((btn) => {
    const label = btn.textContent;
    btn.addEventListener("click", () => copyEmail(btn, label));
  });
}

// ---------- Menu « Écrire un e-mail » : fermeture au clic extérieur et sur Échap ----------
document.querySelectorAll(".mail-menu").forEach((menu) => {
  document.addEventListener("click", (e) => { if (menu.open && !menu.contains(e.target)) menu.open = false; });
  menu.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && menu.open) { menu.open = false; menu.querySelector("summary").focus(); }
  });
});

// ---------- Effets 3D : baie qui suit le pointeur, inclinaison des cartes ----------
const motionOK = !matchMedia("(prefers-reduced-motion: reduce)").matches;
const finePointer = matchMedia("(hover: hover) and (pointer: fine)").matches;
if (motionOK && finePointer) {
  const hero = document.querySelector(".hero");
  const scene = document.querySelector(".rack-scene");
  if (hero && scene) {
    hero.addEventListener("pointermove", (e) => {
      const r = hero.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      scene.style.setProperty("--ry", `${-28 + x * 30}deg`);
      scene.style.setProperty("--rx", `${-6 - y * 10}deg`);
    });
    hero.addEventListener("pointerleave", () => {
      scene.style.removeProperty("--ry");
      scene.style.removeProperty("--rx");
    });
  }
  const tiltTargets = [
    ...document.querySelectorAll(".hero-visual .asset-tag, .case-hero .asset-tag"),
    ...document.querySelectorAll("main .project"),
  ];
  tiltTargets.forEach((el) => {
    const big = el.offsetWidth > 700;
    const max = el.classList.contains("asset-tag") ? 7 : big ? 1.5 : 3;
    el.classList.add("tilt");
    el.addEventListener("pointermove", (e) => {
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      el.classList.add("tilting");
      el.style.setProperty("--ty", `${x * max * 2}deg`);
      el.style.setProperty("--tx", `${-y * max * 2}deg`);
    });
    el.addEventListener("pointerleave", () => {
      el.classList.remove("tilting");
      el.style.removeProperty("--ty");
      el.style.removeProperty("--tx");
    });
  });
}

// Animations de la baie suspendues quand le haut de page n'est plus visible
const rackScene = document.querySelector(".rack-scene");
if (rackScene && "IntersectionObserver" in window) {
  new IntersectionObserver(([e]) => rackScene.classList.toggle("paused", !e.isIntersecting)).observe(rackScene);
}
