// Les six scènes 3D des études de cas. Chaque texte reprend l'étude de cas correspondante.
import { createScene } from "./scene3d.js";

const fmt = (min) => { const m = Math.floor(min), s = Math.round((min - m) * 60); return `${String(m).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`; };

// ---------------------------------------------------------------- Léon : topologie réseau
function leon(S, ui, fr) {
  const L = fr ? { core: "Cœur", kept: "conservé", old: "Ancien switch", oldSub: "hétérogène", before: "Avant", after: "Après",
    sBefore: "Avant : des switchs de plusieurs constructeurs (Cisco, Dell…), certains non manageables. Sans SNMP ni VLAN, la supervision restait incomplète.",
    sAfter: "Après : 9 Aruba Instant On 1930, VLAN 802.1Q, tous supervisés dans Zabbix et Instant On (les ondes). Touchez un switch pour sa fiche.",
    p8: "8 ports", p24: "24 ports", ref8: "Référence JL681A : 8 ports Gigabit + 2 SFP", ref24: "Référence JL683B : 24 ports Gigabit + 4 SFP+",
    up: "Relié à", sup: "Supervisé dans Zabbix et Instant On", coreInfo: "Switch cœur conservé, hors périmètre du remplacement.", oldInfo: "Remplacé par un Aruba Instant On 1930.", trunk: "trunk" }
    : { core: "Core", kept: "kept", old: "Old switch", oldSub: "mixed brands", before: "Before", after: "After",
    sBefore: "Before: switches from several brands (Cisco, Dell…), some unmanaged. With no SNMP and no VLANs, monitoring was incomplete.",
    sAfter: "After: 9 Aruba Instant On 1930 units, 802.1Q VLANs, all monitored in Zabbix and Instant On (the pulses). Tap a switch for its details.",
    p8: "8 ports", p24: "24 ports", ref8: "Part JL681A: 8 Gigabit ports + 2 SFP", ref24: "Part JL683B: 24 Gigabit ports + 4 SFP+",
    up: "Linked to", sup: "Monitored in Zabbix and Instant On", coreInfo: "Core switch kept, outside the replacement scope.", oldInfo: "Replaced with an Aruba Instant On 1930.", trunk: "trunk" };
  const Z = fr ? { ref: "Réfectoire", t1: "Trieur 1", t2: "Trieur 2", c2: "Canter 2", rf: "Refonte", me: "Mécanique", e1: "Extension 1", e2: "Extension 2", se: "Sécurité" }
    : { ref: "Canteen", t1: "Sorter 1", t2: "Sorter 2", c2: "Canter 2", rf: "Refonte", me: "Mechanics", e1: "Extension 1", e2: "Extension 2", se: "Security" };
  const cores = [["c1", -4.4], ["c2", -0.6], ["c3", 3.8]];
  cores.forEach(([id, x], i) => S.node(id, { pos: [x, 0, -2.4], size: [1.3, 0.5, 0.9], core: true, label: `${L.core} ${i + 1}`, sub: L.kept, labelWidth: 1.5, info: { title: `${L.core} ${i + 1}`, lines: [L.coreInfo] } }));
  const sw = [["ref", "c1", -4.4, 0.6, 8], ["t1", "c2", -2.2, 0.6, 8], ["t2", "t1", -2.2, 3.2, 24], ["c2s", "c2", 0.4, 0.6, 24], ["rf", "c2s", 0.4, 3.2, 8],
    ["me", "c3", 2.2, 0.6, 24], ["e1", "c3", 4.0, 0.6, 24], ["e2", "e1", 4.0, 3.2, 24], ["se", "c3", 5.8, 0.6, 8]];
  const name = { ref: Z.ref, t1: Z.t1, t2: Z.t2, c2s: Z.c2, rf: Z.rf, me: Z.me, e1: Z.e1, e2: Z.e2, se: Z.se };
  S.link("k12", "c1", "c2", { radius: 0.06, label: L.trunk }); S.link("k23", "c2", "c3", { radius: 0.06, label: L.trunk });
  sw.forEach(([id, parent, x, z, p]) => {
    const parentName = parent.startsWith("c") && parent.length === 2 ? `${L.core} ${parent[1]}` : name[parent];
    S.node(id, { pos: [x, 0, z], size: [p === 24 ? 1.25 : 0.85, 0.24, 0.6], label: name[id], sub: `1930 · ${p === 24 ? L.p24 : L.p8}`, labelWidth: 1.45,
      info: { title: name[id], lines: [p === 24 ? L.ref24 : L.ref8, `${L.up} : ${parentName}`.replace(" :", fr ? " :" : ":"), L.sup], p } });
    const pp = S.nodes.get(parent).center(); const mz = (pp.z + z) / 2;
    S.link(`l-${id}`, parent, id, { via: [[pp.x, 0, mz], [x, 0, mz]] });
    S.leds(id, p); S.rings(id, { y: 0.55, size: 2.6, period: 2.4, on: false, color: "active" });
  });
  let mode = "after";
  const loops = () => { S.stopPackets();
    S.packet(["k12", "k23", { id: "k23", rev: true }, { id: "k12", rev: true }], { loop: true, speed: 2.2 });
    sw.forEach(([id], i) => S.packet([`l-${id}`, { id: `l-${id}`, rev: true }], { loop: true, speed: 1.1 + (i % 3) * 0.25 })); };
  const set = (m) => {
    const swap = m !== mode; mode = m; bBefore.setAttribute("aria-pressed", String(m === "before")); bAfter.setAttribute("aria-pressed", String(m === "after"));
    sw.forEach(([id, , , , p], i) => { S.setNode(id, m === "after" ? "done" : "off"); S.waves(id, m === "after"); if (swap) S.pop(id, i * 0.07); S.relabel(id, m === "after" ? name[id] : L.old, m === "after" ? `1930 · ${p === 24 ? L.p24 : L.p8}` : L.oldSub); });
    ui.status(m === "after" ? L.sAfter : L.sBefore); loops(); S.start();
  };
  const bBefore = ui.button(L.before, () => set("before")); const bAfter = ui.button(L.after, () => set("after"));
  ui.onPick = (d) => d && ui.info({ tag: d.id.startsWith("c") && d.id.length === 2 ? "CORE" : mode === "after" ? `1930 · ${d.info.p}P` : "OLD", title: d.info.title, lines: mode === "after" || !d.info.p ? d.info.lines : [L.oldInfo] });
  return () => set("after");
}

// ---------------------------------------------------------------- Déploiement : simulateur du banc
function deploiement(S, ui, fr) {
  const L = fr ? { srv: "Serveur", srvSub: "WDS + MDT", sw: "Switch", swSub: "24 ports", ws: "Poste", run: "Lancer le déploiement", again: "Relancer",
    idle: "Le banc attend : 7 postes branchés au switch, prêts à démarrer sur le réseau.", clock: "Chronomètre accéléré", ready: "prêt",
    end: "Les 7 postes sont prêts : 15 min de déploiement, en parallèle.", note: "Durée de chaque étape : illustrative ; le dossier donne 15 min au total.",
    res: ["Banc complet de 7 postes", "À la main", "Avec le serveur", "7 × 30 min", "7 × 4 min de technicien + 15 min"],
    srvInfo: ["Windows Server 2022 sur matériel de récupération", "DHCP (options 060, 066, 003), WDS, MDT", "Routage et NAT entre deux cartes réseau"],
    wsInfo: ["Démarre sur le réseau (PXE)", "Reçoit son master par MDT", "3 à 4 min de présence du technicien"] }
    : { srv: "Server", srvSub: "WDS + MDT", sw: "Switch", swSub: "24 ports", ws: "Workstation", run: "Start the deployment", again: "Run again",
    idle: "The bench is waiting: 7 workstations plugged into the switch, ready to boot from the network.", clock: "Sped-up clock", ready: "ready",
    end: "All 7 workstations are ready: a 15-minute deployment, in parallel.", note: "Time per step is illustrative; the report gives 15 min in total.",
    res: ["Full bench of 7 workstations", "By hand", "With the server", "7 × 30 min", "7 × 4 min of technician time + 15 min"],
    srvInfo: ["Windows Server 2022 on reclaimed hardware", "DHCP (options 060, 066, 003), WDS, MDT", "Routing and NAT between two network cards"],
    wsInfo: ["Boots from the network (PXE)", "Receives its master through MDT", "3 to 4 min of technician time"] };
  S.node("srv", { pos: [-3.4, 0, -2.2], size: [1.5, 1.4, 1.3], core: true, label: L.srv, sub: L.srvSub, info: { title: L.srv, lines: L.srvInfo } });
  S.node("sw", { pos: [0.6, 0, -2.2], size: [1.7, 0.26, 0.9], label: L.sw, sub: L.swSub, labelWidth: 1.4 });
  S.link("s-sw", "srv", "sw", { radius: 0.06 });
  const ws = [];
  for (let i = 0; i < 7; i++) {
    const x = -3.6 + i * 1.4, z = 1.4 + (i % 2) * 0.9;
    const id = `w${i + 1}`; ws.push(id);
    S.node(id, { pos: [x, 0, z], size: [0.9, 0.62, 0.55], label: `${L.ws} ${i + 1}`, sub: "—", labelWidth: 1.1, info: { title: `${L.ws} ${i + 1}`, lines: L.wsInfo } });
    S.link(`l-${id}`, "sw", id, { via: [[0.6, 0, -0.4], [x, 0, -0.4]] });
    S.screen(id);
  }
  const PH = [["PXE", 0, 0.03], ["DHCP", 0.03, 0.06], ["WDS", 0.06, 0.15], ["MDT", 0.15, 1]];
  let running = false;
  const reset = () => { ws.forEach((id, i) => { S.setNode(id, "idle"); S.relabel(id, `${L.ws} ${i + 1}`, "—"); S.progress(id, 0); S.nodes.get(id).mesh.userData.phase = null; }); ui.status(L.idle); ui.result(null); };
  const run = async () => {
    if (running) return; running = true; btn.disabled = true; reset();
    const total = 15, realMs = 13000; const t0 = performance.now(); const offs = ws.map((_, i) => i * 0.012);
    await new Promise((resolve) => S.tick(() => {
      const p = Math.min(1, (performance.now() - t0) / realMs); const min = p * total;
      ui.status(`${L.clock} : ${fmt(min)} / ${fmt(total)}`);
      ws.forEach((id, i) => {
        const q = Math.max(0, Math.min(1, (p - offs[i]) / (1 - offs[6]))); const ph = PH.find(([, a, b]) => q >= a && q < b);
        if (q >= 1) { if (S.nodes.get(id).mesh.userData.state !== "ok") { S.setNode(id, "ok"); S.progress(id, 1); S.relabel(id, `${L.ws} ${i + 1}`, L.ready); } return; }
        if (q <= 0) return;
        S.progress(id, q);
        const prev = S.nodes.get(id).mesh.userData.phase; const name = ph[0];
        const sub = name === "MDT" ? `MDT ${Math.floor(((q - 0.15) / 0.85) * 10) * 10} %` : name;
        if (prev !== sub) { S.nodes.get(id).mesh.userData.phase = sub; S.relabel(id, `${L.ws} ${i + 1}`, sub); }
        if (prev?.split(" ")[0] !== name) {
          S.setNode(id, "active");
          if (name === "PXE") S.packet([{ id: `l-${id}`, rev: true }, { id: "s-sw", rev: true }], { speed: 6 });
          else S.packet(["s-sw", `l-${id}`], { speed: 6, color: name === "MDT" ? 0x5db7d2 : undefined });
        }
      });
      if (p >= 1) { resolve(); return false; }
    }));
    ui.status(L.end); ui.note(L.note);
    ui.result({ title: L.res[0], rows: [[L.res[1], 210, L.res[3]], [L.res[2], 43, L.res[4]]] });
    btn.textContent = L.again; btn.disabled = false; running = false;
  };
  const btn = ui.button(L.run, run, true);
  ui.onPick = (d) => d && ui.info({ tag: d.id === "srv" ? "SRV-WDS" : d.id.toUpperCase(), title: d.info.title, lines: d.info.lines });
  return reset;
}

// ---------------------------------------------------------------- Guacamole : parcours d'une connexion
function guacamole(S, ui, fr) {
  const L = fr ? { user: "Utilisateur", userSub: "navigateur web", gSub: "web · TOTP", dSub: "passerelle protocoles", mSub: "connexions, droits", ad: "Active Directory", adSub: "groupes GRP-GUAC-*",
    prod: "Production", prodSub: "séchoirs, postes", rds: "Serveurs RDS", rdsSub: "prestataires", dmz: "DMZ · Docker Compose",
    agent: "Connexion d'un salarié", vendor: "Connexion d'un prestataire",
    steps: ["1. HTTPS : l'utilisateur ouvre Guacamole dans son navigateur, sans client à installer.",
      "2. LDAPS : Guacamole vérifie l'identité et les groupes dans l'Active Directory, avec un compte de service dédié.",
      "3. TOTP : Guacamole demande le code à usage unique.",
      "4. MariaDB : Guacamole retrouve les connexions autorisées pour les groupes GRP-GUAC-* de l'utilisateur.",
      "5. guacd ouvre la session vers un système de production (séchoirs, postes de travail).",
      "5. guacd ouvre une session RDP vers un serveur RDS de l'entreprise, pour mettre à jour un logiciel ou dépanner."],
    idle: "Choisissez un profil pour suivre une connexion étape par étape." }
    : { user: "User", userSub: "web browser", gSub: "web · TOTP", dSub: "protocol gateway", mSub: "connections, rights", ad: "Active Directory", adSub: "GRP-GUAC-* groups",
    prod: "Production", prodSub: "kilns, workstations", rds: "RDS servers", rdsSub: "vendors", dmz: "DMZ · Docker Compose",
    agent: "An employee connects", vendor: "A vendor connects",
    steps: ["1. HTTPS: the user opens Guacamole in a browser, with no client to install.",
      "2. LDAPS: Guacamole checks the identity and groups in Active Directory, with a dedicated service account.",
      "3. TOTP: Guacamole asks for the one-time code.",
      "4. MariaDB: Guacamole finds the connections allowed for the user's GRP-GUAC-* groups.",
      "5. guacd opens the session to a production system (kilns, workstations).",
      "5. guacd opens an RDP session to one of the company's RDS servers, to update software or troubleshoot."],
    idle: "Pick a profile to follow a connection step by step." };
  S.zone({ pos: [0, 0, 0.2], size: [5.2, 1.4, 4.4], label: L.dmz, labelWidth: 2.4, labelAt: [2.2, 2.2] });
  S.node("user", { pos: [-5.4, 0, 0], shape: "person", label: L.user, sub: L.userSub });
  S.node("guac", { pos: [-1.2, 0, -0.6], size: [1.3, 0.8, 0.9], core: true, label: "Guacamole", sub: L.gSub }); S.padlock("guac");
  S.node("guacd", { pos: [1.3, 0, -0.6], size: [1.1, 0.6, 0.8], label: "guacd", sub: L.dSub });
  S.node("maria", { pos: [0, 0, 1.4], size: [1.1, 0.6, 0.8], label: "MariaDB", sub: L.mSub });
  S.node("ad", { pos: [-1.2, 0, -4.4], size: [1.4, 0.8, 0.9], label: L.ad, sub: L.adSub, labelWidth: 1.9 });
  S.node("prod", { pos: [5.4, 0, -1.6], size: [1.2, 0.7, 0.8], label: L.prod, sub: L.prodSub });
  S.node("rds", { pos: [5.4, 0, 1.6], size: [1.2, 0.9, 0.8], label: L.rds, sub: L.rdsSub });
  S.link("u-g", "user", "guac", { label: "HTTPS" }); S.link("g-ad", "guac", "ad", { label: "LDAPS", labelAt: 0.6 });
  S.link("g-m", "guac", "maria", { via: [[-1.2, 0, 1.4]] }); S.link("g-d", "guac", "guacd");
  S.link("d-p", "guacd", "prod", { via: [[3.4, 0, -0.6], [3.4, 0, -1.6]] }); S.link("d-r", "guacd", "rds", { via: [[3.4, 0, -0.6], [3.4, 0, 1.6]], label: "RDP", labelAt: 0.75 });
  const all = ["user", "guac", "guacd", "maria", "ad", "prod", "rds"]; let busy = false;
  const reset = () => { S.stopPackets(); S.lock("guac", "hidden"); all.forEach((n) => S.setNode(n, "idle")); ["u-g", "g-ad", "g-m", "g-d", "d-p", "d-r"].forEach((l) => S.setLink(l, "idle")); ui.status(L.idle); };
  const run = async (vendor) => {
    if (busy) return; busy = true; reset(); const st = (i) => ui.status(L.steps[i]);
    st(0); S.setNode("user", "active"); S.setLink("u-g", "on"); await S.flow("u-g"); S.setNode("guac", "active"); await S.wait(700);
    st(1); S.setLink("g-ad", "on"); await S.flow("g-ad"); S.setNode("ad", "done"); await S.flow({ id: "g-ad", rev: true }); await S.wait(600);
    st(2); S.lock("guac", "closed"); await S.wait(1600); S.lock("guac", "open"); await S.wait(600);
    st(3); S.setLink("g-m", "on"); await S.flow("g-m"); S.setNode("maria", "done"); await S.flow({ id: "g-m", rev: true }); await S.wait(500);
    st(vendor ? 5 : 4); S.setLink("g-d", "on"); await S.flow("g-d"); S.setNode("guacd", "active");
    const l = vendor ? "d-r" : "d-p"; S.setLink(l, "on"); await S.flow(l); S.setNode(vendor ? "rds" : "prod", "done");
    S.packet(["u-g", "g-d", l], { loop: true, speed: 2.4 }); busy = false;
  };
  ui.button(L.agent, () => run(false), true); ui.button(L.vendor, () => run(true));
  return reset;
}

// ---------------------------------------------------------------- Kernelac : carte des 12 sites
function kernelac(S, ui, fr) {
  const L = fr ? { mairie: "Mairie", mSub: "site principal", ateliers: "Ateliers", aSub: "site de secours", remote: "10 sites distants", rSub: "4G · VPN IPsec",
    fibre: "fibre FTTE", g4: "4G secours", cut: "Couper la fibre", fix: "Rétablir la fibre",
    sOk: "Mairie et Ateliers reliés par fibre FTTE, chiffrée en IPsec ; l'hyperviseur des Ateliers reçoit les répliques Hyper-V. Les 10 sites distants passent en 4G et VPN IPsec.",
    sCut: "Fibre coupée : le SD-WAN bascule le trafic sur le lien 4G de secours (objectif du dossier : moins de 30 s). La réplication continue.",
    note: "Mairie fictive : étude de cas du Bachelor ASR." }
    : { mairie: "Town hall", mSub: "main site", ateliers: "Workshops", aSub: "backup site", remote: "10 remote sites", rSub: "4G · IPsec VPN",
    fibre: "FTTE fibre", g4: "4G backup", cut: "Cut the fibre", fix: "Restore the fibre",
    sOk: "Town hall and workshops linked by FTTE fibre, encrypted with IPsec; the workshops host receives the Hyper-V replicas. The 10 remote sites use 4G and IPsec VPN.",
    sCut: "Fibre cut: SD-WAN switches traffic to the 4G backup link (the report's target: under 30 s). Replication carries on.",
    note: "Fictional town hall: a Bachelor case study." };
  S.node("m", { pos: [-2.4, 0, 0], size: [2, 1.3, 1.6], core: true, label: L.mairie, sub: L.mSub, labelWidth: 1.6 });
  S.node("a", { pos: [3.6, 0, 0], size: [1.6, 1, 1.4], core: true, label: L.ateliers, sub: L.aSub, labelWidth: 1.6 });
  S.link("fib", "m", "a", { radius: 0.07, label: L.fibre, labelAt: 0.5 });
  S.link("g4", "m", "a", { via: [[-2.4, 0, 2.6], [3.6, 0, 2.6]], dashed: true, label: L.g4, labelAt: 0.5 });
  S.setLink("g4", "off");
  const rem = [];
  for (let i = 0; i < 10; i++) {
    const ang = Math.PI * (0.62 + i * 0.085); const x = -2.4 + Math.cos(ang) * 4.6 * 1.25, z = -Math.sin(ang) * 3.8;
    const id = `r${i}`; rem.push(id); S.node(id, { pos: [x, 0, z], size: [0.55, 0.42, 0.55] }); S.mast(id);
    S.link(`l-${id}`, id, "m", { dashed: true, radius: 0.025 });
  }
  S.node("rlabel", { pos: [-6.6, 0, -3.6], size: [0.01, 0.01, 0.01], label: L.remote, sub: L.rSub, labelWidth: 1.9 });
  let cut = false;
  const flows = () => { S.stopPackets();
    if (!cut) { S.packet(["fib"], { loop: true, speed: 3 }); S.packet([{ id: "fib", rev: true }], { loop: true, speed: 2.4, color: 0x5db7d2 }); }
    else { S.packet(["g4"], { loop: true, speed: 3 }); S.packet([{ id: "g4", rev: true }], { loop: true, speed: 2.4, color: 0x5db7d2 }); }
    rem.forEach((id, i) => S.packet([`l-${id}`], { loop: true, speed: 0.9 + (i % 4) * 0.2 })); };
  const set = async (c) => {
    cut = c; btn.textContent = c ? L.fix : L.cut; btn.setAttribute("aria-pressed", String(c));
    if (c) { S.setLink("fib", "cut"); S.burst("fib", 0.5); S.stopPackets(); ui.status(L.sCut); await S.wait(900); S.setLink("g4", "active"); }
    else { S.setLink("fib", "idle"); S.setLink("g4", "off"); ui.status(L.sOk); }
    flows(); S.start();
  };
  const btn = ui.button(L.cut, () => set(!cut), true);
  ui.note(L.note);
  return () => set(false);
}

// ---------------------------------------------------------------- Observabilité : pile du VPS
function observabilite(S, ui, fr) {
  const L = fr ? { vps: "VPS OVH · Ubuntu", ne: "métriques système", ca: "conteneurs", logs: "Journaux", logsSub: "auth · fail2ban · nginx", prom: "séries temporelles", alloy: "collecte → Loki", graf: "dashboards",
    cf: "tunnel + OTP", admin: "Administrateur", btn: "Connexion de l'administrateur",
    s0: "En continu : node-exporter et cAdvisor exposent les métriques, Prometheus les collecte ; Grafana Alloy envoie les journaux à Loki ; Grafana lit les deux.",
    s1: "L'administrateur passe par le tunnel Cloudflare Zero Trust…", s2: "…valide le code à usage unique…", s3: "…et arrive sur Grafana. Aucun port d'administration n'est exposé directement." }
    : { vps: "OVH VPS · Ubuntu", ne: "system metrics", ca: "containers", logs: "Logs", logsSub: "auth · fail2ban · nginx", prom: "time series", alloy: "collection → Loki", graf: "dashboards",
    cf: "tunnel + one-time PIN", admin: "Administrator", btn: "The administrator connects",
    s0: "All the time: node-exporter and cAdvisor expose metrics, Prometheus scrapes them; Grafana Alloy ships logs to Loki; Grafana reads both.",
    s1: "The administrator goes through the Cloudflare Zero Trust tunnel…", s2: "…enters the one-time PIN…", s3: "…and lands on Grafana. No admin port is exposed directly." };
  S.zone({ pos: [-0.6, 0, 0.2], size: [9.4, 1.5, 5.6], label: L.vps, labelWidth: 2.2, labelAt: [-3, -2.8] });
  S.node("ne", { pos: [-4.2, 0, -1.6], size: [1.1, 0.45, 0.7], label: "node-exporter", sub: L.ne, labelWidth: 1.7 });
  S.node("ca", { pos: [-4.2, 0, 0.3], size: [1.1, 0.45, 0.7], label: "cAdvisor", sub: L.ca });
  S.node("logs", { pos: [-4.2, 0, 2.2], size: [1.1, 0.45, 0.7], label: L.logs, sub: L.logsSub, labelWidth: 1.8 });
  S.node("prom", { pos: [-1, 0, -0.7], size: [1.2, 0.7, 0.9], core: true, label: "Prometheus", sub: L.prom });
  S.node("alloy", { pos: [-1.6, 0, 2.2], size: [1.1, 0.5, 0.7], label: "Grafana Alloy", sub: L.alloy, labelWidth: 1.7 });
  S.node("loki", { pos: [0.9, 0, 2.2], size: [1.1, 0.7, 0.9], core: true, label: "Loki" });
  S.node("graf", { pos: [2.6, 0, 0.4], size: [1.3, 0.9, 1], core: true, label: "Grafana", sub: L.graf, labelLift: 0.78 }); S.chart("graf");
  S.node("cf", { pos: [5.9, 0, 0.4], size: [1.2, 0.6, 0.8], label: "Cloudflare", sub: L.cf, labelWidth: 1.7 });
  S.node("admin", { pos: [8.3, 0, 0.4], shape: "person", label: L.admin });
  S.link("ne-p", "ne", "prom", { via: [[-2.6, 0, -1.6], [-2.6, 0, -0.7]] }); S.link("ca-p", "ca", "prom", { via: [[-2.6, 0, 0.3], [-2.6, 0, -0.7]] });
  S.link("lg-a", "logs", "alloy"); S.link("a-l", "alloy", "loki"); S.link("p-g", "prom", "graf", { via: [[0.9, 0, -0.7], [0.9, 0, 0.4]] }); S.link("l-g", "loki", "graf", { via: [[2.6, 0, 2.2]] });
  S.link("cf-g", "cf", "graf", { dashed: true }); S.link("ad-cf", "admin", "cf", { dashed: true });
  const base = () => { S.stopPackets();
    S.packet(["ne-p", "p-g"], { loop: true, speed: 1.6, color: 0x5db7d2 }); S.packet(["ca-p", "p-g"], { loop: true, speed: 1.3, color: 0x5db7d2 });
    S.packet(["lg-a", "a-l", "l-g"], { loop: true, speed: 1.4, color: 0xe2a84b }); };
  let busy = false;
  const admin = async () => { if (busy) return; busy = true; ["admin", "cf", "graf"].forEach((n) => S.setNode(n, "idle"));
    ui.status(L.s1); S.setNode("admin", "active"); S.setLink("ad-cf", "on"); await S.flow("ad-cf", { color: 0x39d07a });
    ui.status(L.s2); S.setNode("cf", "warn"); await S.wait(1300); S.setNode("cf", "done");
    ui.status(L.s3); S.setLink("cf-g", "on"); await S.flow("cf-g", { color: 0x39d07a }); S.setNode("graf", "active"); busy = false; };
  ui.button(L.btn, admin, true);
  return () => { base(); ui.status(L.s0); };
}

// ---------------------------------------------------------------- BAKO : déploiement et requête
function bako(S, ui, fr) {
  const L = fr ? { vis: "Visiteurs", visSub: "navigateur", cfSub: "DNS, proxy", ngSub: "HTTPS", nextSub: "bako.service", pgSub: "Prisma · local", gaSub: "CI", dep: "Déploiement", depSub: "migrations, build",
    api: "API du jeu", timer: "bako-sync.timer", timerSub: "toutes les 15 min", vps: "VPS OVH · Ubuntu 26.04 LTS",
    restart: "redémarrage…", bReq: "Requête d'un visiteur", bDep: "Déployer une modification",
    r: ["La requête passe par Cloudflare…", "…arrive sur Nginx en HTTPS…", "…est transmise à l'application Next.js…", "…qui lit PostgreSQL, puis la page repart vers le visiteur."],
    d: ["GitHub Actions : lint…", "GitHub Actions : types…", "GitHub Actions : tests…", "GitHub Actions : build…", "Tout est vert : déploiement par SSH sur le VPS.", "Sur le VPS : migrations de la base, puis build.", "Redémarrage du service bako.service : la nouvelle version est en ligne."],
    idle: "Deux circuits à suivre : une requête de visiteur, ou le déploiement d'une modification." }
    : { vis: "Visitors", visSub: "browser", cfSub: "DNS, proxy", ngSub: "HTTPS", nextSub: "bako.service", pgSub: "Prisma · local", gaSub: "CI", dep: "Deployment", depSub: "migrations, build",
    api: "Game API", timer: "bako-sync.timer", timerSub: "every 15 min", vps: "OVH VPS · Ubuntu 26.04 LTS",
    restart: "restarting…", bReq: "A visitor's request", bDep: "Deploy a change",
    r: ["The request goes through Cloudflare…", "…reaches Nginx over HTTPS…", "…is passed to the Next.js application…", "…which reads PostgreSQL, then the page goes back to the visitor."],
    d: ["GitHub Actions: lint…", "GitHub Actions: types…", "GitHub Actions: tests…", "GitHub Actions: build…", "All green: deployment over SSH to the VPS.", "On the VPS: database migrations, then build.", "bako.service restarts: the new version is live."],
    idle: "Two paths to follow: a visitor's request, or the deployment of a change." };
  S.zone({ pos: [1.3, 0, 0.3], size: [7.6, 1.5, 5.2], label: L.vps, labelWidth: 2.6, labelAt: [-1.6, -2.6] });
  S.node("vis", { pos: [-6.4, 0, -1.4], shape: "person", label: L.vis, sub: L.visSub });
  S.node("cf", { pos: [-4, 0, -1.4], size: [1.1, 0.5, 0.8], label: "Cloudflare", sub: L.cfSub });
  S.node("ng", { pos: [-1.2, 0, -1.4], size: [1, 0.5, 0.8], label: "Nginx", sub: L.ngSub });
  S.node("next", { pos: [1.3, 0, -1.4], size: [1.2, 0.8, 0.9], core: true, label: "Next.js", sub: L.nextSub }); S.spinner("next");
  S.node("pg", { pos: [3.8, 0, -1.4], size: [1.1, 0.7, 0.9], label: "PostgreSQL", sub: L.pgSub, labelWidth: 1.6 });
  S.node("ga", { pos: [-4, 0, 2], size: [1.3, 0.6, 0.9], label: "GitHub Actions", sub: L.gaSub, labelWidth: 1.8, labelLift: 0.1 }); S.lamps("ga", 4);
  S.node("dep", { pos: [-1.2, 0, 2], size: [1.1, 0.5, 0.8], label: L.dep, sub: L.depSub, labelWidth: 1.6 });
  S.node("tim", { pos: [3.8, 0, 2], size: [1, 0.4, 0.7], label: L.timer, sub: L.timerSub, labelWidth: 1.7 });
  S.node("api", { pos: [7, 0, 2], size: [1, 0.6, 0.7], label: L.api });
  S.link("v-c", "vis", "cf"); S.link("c-n", "cf", "ng"); S.link("n-x", "ng", "next"); S.link("x-p", "next", "pg");
  S.link("g-d", "ga", "dep", { label: "SSH" }); S.link("d-x", "dep", "next", { via: [[-1.2, 0, 0.4], [1.3, 0, 0.4]] });
  S.link("t-p", "tim", "pg"); S.link("a-t", "api", "tim", { dashed: true });
  const reset = () => { ["vis", "cf", "ng", "next", "pg", "ga", "dep"].forEach((n) => S.setNode(n, "idle")); [0, 1, 2, 3].forEach((i) => S.lamp("ga", i, "idle")); S.spin("next", false); S.relabel("ga", "GitHub Actions", L.gaSub); S.relabel("next", "Next.js", L.nextSub);
    S.stopPackets(); S.packet(["a-t", "t-p"], { loop: true, speed: 0.9, color: 0x5db7d2 }); ui.status(L.idle); };
  let busy = false;
  const req = async () => { if (busy) return; busy = true; reset(); const seq = [["v-c", "cf"], ["c-n", "ng"], ["n-x", "next"], ["x-p", "pg"]];
    S.setNode("vis", "active");
    for (const [i, [l, n]] of seq.entries()) { ui.status(L.r[i]); await S.flow(l); S.setNode(n, "active"); await S.wait(350); }
    await S.flow([{ id: "x-p", rev: true }, { id: "n-x", rev: true }, { id: "c-n", rev: true }, { id: "v-c", rev: true }], { speed: 4 }); S.setNode("vis", "done"); busy = false; };
  const dep = async () => { if (busy) return; busy = true; reset(); S.setNode("ga", "active");
    for (const [i, k] of ["lint", "types", "tests", "build"].entries()) { ui.status(L.d[i]); S.relabel("ga", "GitHub Actions", k); S.lamp("ga", i, "run"); await S.wait(800); S.lamp("ga", i, "ok"); }
    S.setNode("ga", "done"); S.relabel("ga", "GitHub Actions", "✓"); ui.status(L.d[4]); S.setLink("g-d", "on"); await S.flow("g-d");
    ui.status(L.d[5]); S.setNode("dep", "active"); await S.wait(1300); S.setNode("dep", "done");
    ui.status(L.d[6]); S.setLink("d-x", "on"); await S.flow("d-x"); S.setNode("next", "warn"); S.spin("next", true); S.relabel("next", "Next.js", L.restart); await S.wait(1400);
    S.spin("next", false); S.setNode("next", "active"); S.relabel("next", "Next.js", L.nextSub); busy = false; };
  ui.button(L.bReq, req, true); ui.button(L.bDep, dep);
  return reset;
}

export const SCENES = { leon, deploiement, guacamole, kernelac, observabilite, bako };
export { createScene };
