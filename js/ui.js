// ===== Interfaz: modos, controles, paneles, cerebro guardado =====
const $ = id => document.getElementById(id);
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const COL = {}; ["--line", "--muted", "--surv", "--item"].forEach(n => COL[n.slice(2)] = css(n));
const SPEEDS = [0.25, 3, 30, Infinity];
const TICK_S = 0.12; // segundos por tick en el modo Jugar tú
const STATE_ES = { PATROL: "PATRULLA", INVESTIGATE: "INVESTIGA", SEARCH: "BUSCA", CHASE: "PERSIGUE", STUNNED: "ATURDIDO" };
const RESULT_ES = { escapa: "escapó", atrapado: "atrapado", tiempo: "sin oxígeno" };
const LS_KEY = "el-cazador-cerebro";

let sim = makeSim(3), mode = "train", speed = 1, acc = 0, frameN = 0, lastT = performance.now();
const human = { env: null, keys: [], runKey: false, run: false, queued: -1, cool: 0, restart: 0, games: 0, wins: 0, lastA: -1 };
const curEnv = () => mode === "human" ? human.env : sim.e;

initRender($("map"));
if (document.fonts) document.fonts.ready.then(rebuildStatic);

// ---------- Eventos del juego → efectos y sonido ----------
function onFx(type, t, extra) {
  const slow = mode === "human" || speed === 0;
  fxEvent(type, t, extra, slow);
  if (slow || (speed === 1 && type !== "step" && type !== "run")) AU.play(type);
}

// ---------- Bucle principal ----------
function frame(now) {
  const dt = Math.min(.05, (now - lastT) / 1000); lastT = now;
  FX.emit = mode !== "human" && speed === 3 ? null : onFx;
  if (mode === "human") humanUpdate(dt);
  else if (mode !== "pause") {
    const sp = SPEEDS[speed], train = mode === "train";
    if (sp === Infinity) { const t0 = performance.now(); do { for (let i = 0; i < 300; i++) simStep(sim, train); } while (performance.now() - t0 < 12); }
    else { acc += sp; while (acc >= 1) { acc--; simStep(sim, train); } }
  }
  const e = curEnv();
  render(e, dt, sim);
  if (mode === "human" || speed === 0) AU.heartbeat(DIST[hIdx(e)][pIdx(e)]);
  if (frameN % 3 === 0) updatePanel();
  if (frameN % 6 === 0) updateThoughts();
  if (frameN % 20 === 0) drawChart();
  frameN++;
  requestAnimationFrame(frame);
}

// ---------- Jugar tú ----------
const KEYS = { ArrowUp: 0, KeyW: 0, ArrowRight: 1, KeyD: 1, ArrowDown: 2, KeyS: 2, ArrowLeft: 3, KeyA: 3 };
const pressDir = d => { human.keys = human.keys.filter(k => k !== d); human.keys.push(d); };
const releaseDir = d => { human.keys = human.keys.filter(k => k !== d); };
addEventListener("keydown", ev => {
  if (mode !== "human" || ev.target.tagName === "INPUT") return;
  if (ev.code in KEYS) { pressDir(KEYS[ev.code]); ev.preventDefault(); }
  else if (ev.key === "Shift") human.runKey = true;
  else if (ev.code === "KeyE") { human.queued = 9; ev.preventDefault(); }
  else if (ev.code === "Space" || ev.code === "KeyQ") { human.queued = 10; ev.preventDefault(); }
});
addEventListener("keyup", ev => { if (ev.code in KEYS) releaseDir(KEYS[ev.code]); if (ev.key === "Shift") human.runKey = false; });
addEventListener("blur", () => { human.keys = []; human.runKey = false; });
document.querySelectorAll("[data-dir]").forEach(b => {
  const d = +b.dataset.dir;
  b.addEventListener("pointerdown", ev => { ev.preventDefault(); b.setPointerCapture(ev.pointerId); pressDir(d); });
  for (const t of ["pointerup", "pointercancel", "lostpointercapture"]) b.addEventListener(t, () => releaseDir(d));
});
$("p-run").onclick = () => { human.run = !human.run; $("p-run").setAttribute("aria-pressed", String(human.run)); };
$("p-hide").onclick = () => { human.queued = 9; };
$("p-stun").onclick = () => { human.queued = 10; };

function humanAction() {
  if (human.queued >= 0) { const a = human.queued; human.queued = -1; return a; }
  if (human.keys.length) { const d = human.keys[human.keys.length - 1]; return human.runKey || human.run ? d + 4 : d; }
  return 8;
}
function humanUpdate(dt) {
  const e = human.env;
  if (e.done) { if ((human.restart -= dt) <= 0) { human.env = newEnv(sim.k, e.placed); human.cool = 0; } return; }
  human.cool = Math.max(human.cool - dt, -TICK_S);
  if (human.cool > 0) return;
  const before = e.tick, a = humanAction();
  step(e, a); human.lastA = e.tunneled ? -2 : a;
  human.cool += Math.max(1, e.tick - before) * TICK_S;
  if (e.done) { human.games++; if (e.result === "escapa") human.wins++; human.restart = 2.6; }
}

// ---------- Paneles ----------
function setChip(id, label, val, cls) { const el = $(id); el.innerHTML = label + " <b>" + val + "</b>"; if (cls) el.className = cls; }
function updatePanel() {
  const e = curEnv(), p = e.p, ag = sim.ag;
  setChip("c-hunter", "Cazador", STATE_ES[e.h.state], "chip h state-" + e.h.state);
  setChip("c-cards", "Tickets", p.cards + "/" + e.total);
  setChip("c-stuns", "Aturdidores", p.stuns);
  setChip("c-hidden", "Escondido", p.hidden ? (spot[pIdx(e)] === VENT ? "ventilación" : "taquilla") : "no");
  const la = mode === "human" ? human.lastA : sim.lastA;
  setChip("c-act", "Acción", e.tunneled || la === -2 ? "gatear por túnel" : la >= 0 ? ACT_NAMES[la] : "—");
  setChip("c-tick", "Oxígeno", Math.max(0, Math.round(100 * (1 - e.tick / e.maxT))) + "%");
  $("s-ep").textContent = sim.episodes.toLocaleString("es");
  $("s-eps").textContent = (mode === "train" ? Math.round(ag.eps * 100) : 0) + "%";
  $("s-q").textContent = ag.Q.size.toLocaleString("es");
  const k = sim.win.length, pct = i => Math.round(100 * sim.win.reduce((t, w) => t + w[i], 0) / k) + "%";
  $("s-esc").textContent = k ? pct(0) : "—";
  $("s-crd").textContent = k ? pct(1) : "—";
  $("s-vent").textContent = k ? sim.win.reduce((t, w) => t + w[2], 0) : "—";
  const l = sim.last;
  $("s-last").textContent = l ? RESULT_ES[l.result] + " · " + l.cards + "/" + l.total : "—";
  $("s-human").textContent = human.games + " · " + human.wins;
}

const qRows = ACT_NAMES.map(name => {
  const row = document.createElement("div"); row.className = "q";
  row.innerHTML = `<span>${name}</span><i><b></b></i><em>—</em>`;
  $("qbars").appendChild(row);
  return { row, bar: row.querySelector("b"), val: row.querySelector("em") };
});
function updateThoughts() {
  const e = curEnv(); if (e.done) return;
  const s = obs(e), q = sim.ag.Q.get(s), pd = DIST[hIdx(e)][pIdx(e)];
  $("th-state").textContent = `Cazador a ${pd} pasos · ${e.seen ? "te está viendo" : "no te ve"} · ${STATE_ES[e.h.state].toLowerCase()}`;
  if (!q) {
    qRows.forEach(r => { r.row.classList.remove("best"); r.bar.style.width = "0"; r.val.textContent = "—"; });
    $("th-note").textContent = "Situación nueva: la IA todavía no sabe qué hacer aquí.";
    return;
  }
  let best = 0, mn = Infinity, mx = -Infinity;
  q.forEach((v, a) => { if (v > q[best]) best = a; mn = Math.min(mn, v); mx = Math.max(mx, v); });
  qRows.forEach((r, a) => {
    r.row.classList.toggle("best", a === best);
    r.bar.style.width = (mx > mn ? 6 + 94 * (q[a] - mn) / (mx - mn) : 50) + "%";
    r.val.textContent = q[a].toFixed(2);
  });
  $("th-note").textContent = mode === "human" ? `En tu lugar, la IA haría: ${ACT_NAMES[best]}.` : `Lo mejor según lo aprendido: ${ACT_NAMES[best]}.`;
}

function drawChart() {
  const c = $("chart"), w = c.clientWidth, hh = 160; if (!w) return;
  const dpr = GFX.dpr; c.width = w * dpr; c.height = hh * dpr; const g = c.getContext("2d"); g.scale(dpr, dpr);
  const L = 38, R = 8, T = 8, B = 22, pw = w - L - R, ph = hh - T - B;
  g.font = "11px 'IBM Plex Mono', monospace"; g.fillStyle = COL.muted; g.strokeStyle = COL.line; g.lineWidth = 1; g.textAlign = "right";
  for (const v of [0, 50, 100]) { const y = T + ph - v / 100 * ph; g.beginPath(); g.moveTo(L, y + .5); g.lineTo(L + pw, y + .5); g.stroke(); g.fillText(v + "%", L - 6, y + 4); }
  const n = sim.hist.esc.length;
  g.textAlign = "left"; g.fillText("0", L, hh - 6); g.textAlign = "right"; g.fillText(n.toLocaleString("es") + " partidas", L + pw, hh - 6);
  if (n < 2) { g.textAlign = "center"; g.fillText("Entrena para ver la curva", L + pw / 2, T + ph / 2); return; }
  const stride = Math.max(1, Math.ceil(n / pw));
  const line = (arr, col, fill) => {
    g.beginPath();
    for (let i = 0; i < n; i += stride) { const x = L + i / (n - 1) * pw, y = T + ph - arr[i] / 100 * ph; i ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.lineTo(L + pw, T + ph - arr[n - 1] / 100 * ph);
    g.strokeStyle = col; g.lineWidth = 2; g.stroke();
    if (fill) { g.lineTo(L + pw, T + ph); g.lineTo(L, T + ph); g.closePath(); g.globalAlpha = .15; g.fillStyle = col; g.fill(); g.globalAlpha = 1; }
    g.fillStyle = col; g.beginPath(); g.arc(L + pw, T + ph - arr[n - 1] / 100 * ph, 3, 0, 7); g.fill();
  };
  line(sim.hist.crd, COL.item, false);
  line(sim.hist.esc, COL.surv, true);
}

let toastTimer = 0;
function toast(msg) { const t = $("toast"); t.textContent = msg; t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 3500); }

// ---------- Controles ----------
function setMode(m) {
  mode = m;
  for (const [id, v] of [["b-train", "train"], ["b-watch", "watch"], ["b-human", "human"], ["b-pause", "pause"]]) $(id).setAttribute("aria-pressed", String(mode === v));
  $("pad").hidden = mode !== "human";
}
function setSpeed(i) { speed = i; document.querySelectorAll("[data-speed]").forEach(b => b.setAttribute("aria-pressed", String(+b.dataset.speed === i))); }
function changeTickets(d) {
  setTickets(sim, sim.k + d);
  if (human.env) human.env = newEnv(sim.k, human.env.placed);
  $("o-tickets").textContent = sim.k;
  $("b-tminus").disabled = sim.k <= MIN_TICKETS; $("b-tplus").disabled = sim.k >= MAX_TICKETS;
}
$("b-train").onclick = () => setMode("train");
$("b-watch").onclick = () => { setMode("watch"); setSpeed(0); sim.e = newEnv(sim.k, sim.e.placed); sim.s = null; };
$("b-human").onclick = () => { setMode("human"); human.env = newEnv(sim.k, sim.e.placed); human.cool = 0; toast("Flechas o WASD para moverte · Shift corre · E se esconde · Espacio aturde"); };
$("b-pause").onclick = () => setMode("pause");
$("b-tminus").onclick = () => changeTickets(-1);
$("b-tplus").onclick = () => changeTickets(1);
document.querySelectorAll("[data-speed]").forEach(b => b.onclick = () => { setSpeed(+b.dataset.speed); if (mode === "human" || mode === "pause") setMode("train"); });
const toggles = { "t-light": "light", "t-cone": "cone", "t-noise": "noise", "t-heat": "heat", "t-crt": "crt" };
for (const [id, key] of Object.entries(toggles)) { $(id).onchange = () => { GFX[key] = $(id).checked; }; GFX[key] = $(id).checked; }
$("b-sound").onclick = () => { const on = AU.toggle(); $("b-sound").setAttribute("aria-pressed", String(on)); $("b-sound").textContent = on ? "Sonido activado" : "Activar sonido"; };
addEventListener("resize", drawChart);

// ---------- Cerebro: guardar, cargar, borrar ----------
function saveLocal() { if (!sim.ag.Q.size) return; try { localStorage.setItem(LS_KEY, exportBrain(sim)); } catch { /* sin almacenamiento: no pasa nada */ } }
function loadLocal() {
  try { const t = localStorage.getItem(LS_KEY); if (t) { importBrain(sim, t); toast(`IA restaurada: ${sim.episodes.toLocaleString("es")} partidas de experiencia.`); } }
  catch { /* guardado dañado o sin acceso: se empieza de cero */ }
}
setInterval(saveLocal, 20000);
addEventListener("pagehide", saveLocal);
$("b-save").onclick = () => {
  const url = URL.createObjectURL(new Blob([exportBrain(sim)], { type: "application/json" }));
  const a = document.createElement("a"); a.href = url; a.download = "el-cazador-cerebro.json"; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast("Cerebro guardado como el-cazador-cerebro.json");
};
$("b-load").onclick = () => $("f-load").click();
$("f-load").onchange = async () => {
  const f = $("f-load").files[0]; if (!f) return;
  try { importBrain(sim, await f.text()); sim.win = []; sim.hist = { esc: [], crd: [] }; saveLocal(); toast(`Cerebro cargado: ${sim.ag.Q.size.toLocaleString("es")} situaciones conocidas.`); }
  catch (err) { toast("No se pudo cargar: " + err.message); }
  $("f-load").value = "";
};
let resetArmed = 0;
$("b-reset").onclick = () => {
  const b = $("b-reset");
  if (!resetArmed) { b.textContent = "¿Seguro? Pulsa otra vez"; b.classList.add("armed"); resetArmed = setTimeout(() => { resetArmed = 0; b.textContent = "Borrar lo aprendido"; b.classList.remove("armed"); }, 3000); return; }
  clearTimeout(resetArmed); resetArmed = 0; b.textContent = "Borrar lo aprendido"; b.classList.remove("armed");
  sim = makeSim(sim.k); try { localStorage.removeItem(LS_KEY); } catch { /* nada */ }
  drawChart(); toast("La IA empieza de cero.");
};

if (/test/.test(location.search + location.hash)) { const r = runTests(); $("tests").hidden = false; $("tests").textContent = r.join("\n"); console.log(r.join("\n")); }
loadLocal();
requestAnimationFrame(frame);
