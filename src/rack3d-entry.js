// Point d'entrée : vérifie WebGL, construit la baie et branche l'interface (boutons, fiche d'équipement).
import { mountRack } from "./rack3d.js";

const TXT = {
  fr: { hint: "Glissez pour faire tourner · touchez un équipement", explode: "Vue éclatée", tidy: "Ranger", see: "Voir le projet", close: "Fermer",
    units: [
      { kind: "patch", u: 1, label: "PP-01", name: "Panneau de brassage", desc: "Inventaire des ports avant le remplacement des switchs du site de Léon.", href: "projets/leon.html" },
      { kind: "switch", u: 1, label: "SW-01", name: "Switch Aruba Instant On 1930", desc: "Neuf switchs remplacés sans arrêter la production.", href: "projets/leon.html" },
      { kind: "switch", u: 1, label: "SW-02", name: "Switch d'accès", desc: "VLAN 802.1Q, supervision Zabbix et Instant On.", href: "projets/leon.html" },
      { kind: "fw", u: 1, label: "FW-01", name: "Pare-feu", desc: "Le bastion d'accès distant est hébergé en DMZ.", href: "projets/guacamole.html" },
      { kind: "server", u: 2, label: "SRV-GUAC", name: "Bastion Apache Guacamole", desc: "Docker Compose, LDAPS vers l'Active Directory, TOTP.", href: "projets/guacamole.html" },
      { kind: "server", u: 2, label: "SRV-WDS", name: "Serveur de déploiement", desc: "WDS + MDT : 7 postes en parallèle, 43 min au lieu de 210.", href: "projets/deploiement.html" },
      { kind: "server", u: 2, label: "HV-01", name: "Hyperviseur Hyper-V", desc: "Étude de cas école : SI d'une mairie sur deux sites répliqués.", href: "projets/kernelac.html" },
      { kind: "mon", u: 1, label: "MON-01", name: "Supervision", desc: "Prometheus, Loki et Grafana derrière Cloudflare Zero Trust.", href: "projets/observabilite.html" },
      { kind: "node", u: 1, label: "VPS-01", name: "Plateforme BAKO", desc: "Next.js et PostgreSQL en production sur un VPS OVH.", href: "projets/bako.html" },
      { kind: "ups", u: 2, label: "UPS" },
    ] },
  en: { hint: "Drag to rotate · tap a device", explode: "Exploded view", tidy: "Put back", see: "See the project", close: "Close",
    units: [
      { kind: "patch", u: 1, label: "PP-01", name: "Patch panel", desc: "Port inventory before the switches were replaced at the Léon site.", href: "projects/leon.html" },
      { kind: "switch", u: 1, label: "SW-01", name: "Aruba Instant On 1930 switch", desc: "Nine switches replaced without stopping production.", href: "projects/leon.html" },
      { kind: "switch", u: 1, label: "SW-02", name: "Access switch", desc: "802.1Q VLANs, monitored in Zabbix and Instant On.", href: "projects/leon.html" },
      { kind: "fw", u: 1, label: "FW-01", name: "Firewall", desc: "The remote-access gateway is hosted in a DMZ.", href: "projects/guacamole.html" },
      { kind: "server", u: 2, label: "SRV-GUAC", name: "Apache Guacamole gateway", desc: "Docker Compose, LDAPS to Active Directory, TOTP.", href: "projects/guacamole.html" },
      { kind: "server", u: 2, label: "SRV-WDS", name: "Deployment server", desc: "WDS + MDT: 7 workstations in parallel, 43 min instead of 210.", href: "projects/deployment.html" },
      { kind: "server", u: 2, label: "HV-01", name: "Hyper-V host", desc: "School case study: a town hall's IT across two replicated sites.", href: "projects/kernelac.html" },
      { kind: "mon", u: 1, label: "MON-01", name: "Monitoring", desc: "Prometheus, Loki and Grafana behind Cloudflare Zero Trust.", href: "projects/observability.html" },
      { kind: "node", u: 1, label: "VPS-01", name: "BAKO platform", desc: "Next.js and PostgreSQL in production on an OVH VPS.", href: "projects/bako.html" },
      { kind: "ups", u: 2, label: "UPS" },
    ] },
};

function webglOK() {
  try { const c = document.createElement("canvas"); return !!(window.WebGLRenderingContext && (c.getContext("webgl2") || c.getContext("webgl"))); } catch { return false; }
}

const host = document.querySelector(".rack3d");
if (host && webglOK()) {
  const t = TXT[document.documentElement.lang.startsWith("en") ? "en" : "fr"];
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const info = host.querySelector(".rack3d-info");
  const btn = host.querySelector(".rack3d-explode");
  host.querySelector(".rack3d-hint").textContent = t.hint;
  btn.textContent = t.explode;
  const api = mountRack(host.querySelector(".rack3d-stage"), t.units, {
    reduced,
    onSelect(u) {
      if (!u) { info.hidden = true; return; }
      info.querySelector(".rack3d-tag").textContent = u.label;
      info.querySelector("strong").textContent = u.name;
      info.querySelector("p").textContent = u.desc;
      const a = info.querySelector("a"); a.href = u.href; a.firstChild.textContent = t.see + " ";
      info.hidden = false;
    },
  });
  btn.addEventListener("click", () => {
    const v = !api.isExploded(); api.setExploded(v);
    btn.setAttribute("aria-pressed", String(v)); btn.textContent = v ? t.tidy : t.explode;
  });
  info.querySelector(".rack3d-close").setAttribute("aria-label", t.close);
  info.querySelector(".rack3d-close").addEventListener("click", () => api.select(null));
  host.classList.add("ready");
}

// ---------- Visite guidée : la baie suit le défilement des étapes ----------
const tour = document.querySelector(".tour");
if (tour && webglOK()) {
  const t = TXT[document.documentElement.lang.startsWith("en") ? "en" : "fr"];
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const api = mountRack(tour.querySelector(".tour-stage"), t.units, { reduced, tour: true });
  const steps = [...tour.querySelectorAll(".tour-step")];
  let current = null;
  const activate = (step) => {
    if (step === current) return; current = step;
    steps.forEach((s) => s.classList.toggle("active", s === step));
    const ids = step.dataset.focus ? step.dataset.focus.split(",").map(Number) : [];
    api.setExploded(step.dataset.explode === "1");
    api.focus(ids, step.dataset.view);
  };
  // Sur téléphone la baie occupe le haut de l'écran : l'étape s'active quand son texte apparaît sous la baie
  const band = matchMedia("(max-width: 899px)").matches ? "-56% 0px -38% 0px" : "-45% 0px -45% 0px";
  const io = new IntersectionObserver((entries) => { entries.forEach((e) => { if (e.isIntersecting) activate(e.target); }); }, { rootMargin: band });
  steps.forEach((s) => io.observe(s));
  activate(steps[0]);
  tour.classList.add("ready");
}
