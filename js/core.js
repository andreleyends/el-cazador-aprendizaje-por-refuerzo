// ===== Núcleo: mapa, cazador, entorno y agente (sin DOM, se puede probar en Node) =====
// # pared · L taquilla · V ventilación · S aturdidor · E salida · P inicio superviviente · H inicio cazador
const MAP = [
  "################################",
  "#P.....#.......#....L#.........#",
  "#......#...L...#.....#....S....#",
  "#..L...#.............#.........#",
  "#......####.####.....####.##.###",
  "#...V..#.............#.....V...#",
  "##.#####...######....#.........#",
  "#......#...#....#....##.####.###",
  "#..S...#...#.L..#.......#......#",
  "#..........#....###.#...#..L...#",
  "#.L....#...#.V..#...#...#......#",
  "####.###...##.###...#...###.####",
  "#......................H.......#",
  "#.###.#####.####.#####.#####.#.#",
  "#.#L..#...#....#.#...#.#.L.#.#.#",
  "#.#...#.V.#..S.#.#.V.#.#...#.#.#",
  "#.#...#...#....#.#...#.#...#.#.#",
  "#.##.##.###.####.##.##.##.##.#.#",
  "#...........#.............#....#",
  "#.L...V.....#.....L.......#..E.#",
  "#...........#.............#....#",
  "################################"];
const W = MAP[0].length, H = MAP.length, N = W * H;
const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const MIN_TICKETS = 1, MAX_TICKETS = 10, STUN_T = 50;
const maxTicks = k => 1500 + 400 * k; // más tickets, más tiempo
const SPEED = { PATROL: .4, INVESTIGATE: .6, SEARCH: .5, CHASE: .85, STUNNED: 0 };
const ACT_NAMES = ["caminar ↑", "caminar →", "caminar ↓", "caminar ←", "correr ↑", "correr →", "correr ↓", "correr ←", "quieto", "esconder/salir", "aturdir"];
const NA = ACT_NAMES.length;
const LOCKER = 1, VENT = 2;

const wall = new Uint8Array(N), spot = new Uint8Array(N); // spot: 0 nada, 1 taquilla, 2 ventilación
const LOCKERS = [], VENTS = [], STUNS = [];
let P0 = 0, H0 = 0, EXIT = 0;
MAP.forEach((row, y) => [...row].forEach((c, x) => {
  const t = y * W + x;
  if (c === "#") wall[t] = 1;
  else if (c === "L") { LOCKERS.push(t); spot[t] = LOCKER; }
  else if (c === "V") { VENTS.push(t); spot[t] = VENT; }
  else if (c === "S") STUNS.push(t);
  else if (c === "E") EXIT = t;
  else if (c === "P") P0 = t;
  else if (c === "H") H0 = t;
}));
// Túneles: cada ventilación conecta con otra en una sala lejana.
const TUNNEL_T = 6;
const VENT_PAIR = new Map();
[[[4, 5], [19, 15]], [[27, 5], [6, 19]], [[13, 10], [8, 15]]].forEach(([[ax, ay], [bx, by]]) => {
  const a = ay * W + ax, b = by * W + bx; VENT_PAIR.set(a, b); VENT_PAIR.set(b, a);
});
const NB = [];
for (let t = 0; t < N; t++) {
  NB[t] = [];
  if (wall[t]) continue;
  const x = t % W, y = (t / W) | 0;
  DIRS.forEach(([dx, dy], k) => { const v = (y + dy) * W + x + dx; if (!wall[v]) NB[t].push([k, v]); });
}
function bfs(src) {
  const d = new Int16Array(N).fill(999); d[src] = 0; const q = [src];
  for (let i = 0; i < q.length; i++) for (const [, v] of NB[q[i]]) if (d[v] === 999) { d[v] = d[q[i]] + 1; q.push(v); }
  return d;
}
const DIST = []; // DIST[destino][origen] = pasos por pasillos
for (let t = 0; t < N; t++) DIST[t] = wall[t] ? null : bfs(t);
function firstDir(from, to) { const d = DIST[to]; for (const [k, v] of NB[from]) if (d[v] === d[from] - 1) return k; return 0; }
function stepToward(from, to) { const d = DIST[to]; for (const [, v] of NB[from]) if (d[v] === d[from] - 1) return v; return from; }
const nearest = (list, t) => list.reduce((b, l) => b < 0 || DIST[l][t] < DIST[b][t] ? l : b, -1);
const WP = [[4, 2], [11, 1], [18, 3], [26, 3], [9, 5], [28, 6], [4, 8], [13, 9], [21, 8], [27, 8], [12, 12], [3, 15], [8, 16], [13, 16], [19, 16], [25, 16], [6, 19], [19, 19], [28, 18]].map(([x, y]) => y * W + x);
const nearestWp = t => WP.indexOf(nearest(WP, t));
// Casillas donde puede aparecer un ticket: suelo libre, lejos del inicio.
const TICKET_SPOTS = [];
for (let t = 0; t < N; t++) if (!wall[t] && !spot[t] && t !== EXIT && t !== H0 && !STUNS.includes(t) && DIST[t][P0] >= 5) TICKET_SPOTS.push(t);
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; }
// Reparte k tickets separados entre sí y a más de 3 pasos de los de la partida anterior.
function placeTickets(k, prev) {
  const pool = shuffle(TICKET_SPOTS.filter(t => prev.every(o => DIST[o][t] > 3)));
  const out = [];
  for (const gap of [8, 6, 4, 0]) {
    for (const t of pool) if (out.length < k && !out.includes(t) && out.every(o => DIST[o][t] >= gap)) out.push(t);
    if (out.length === k) break;
  }
  return out;
}

function los(x0, y0, x1, y1) {
  const dx = Math.abs(x1 - x0), sx = x0 < x1 ? 1 : -1, dy = -Math.abs(y1 - y0), sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    if (wall[y0 * W + x0]) return false;
    if (x0 === x1 && y0 === y1) return true;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
  }
}
function seesTile(h, x, y) {
  const dx = x - h.x, dy = y - h.y, d2 = dx * dx + dy * dy;
  if (d2 > 36) return false;
  if (d2 > 2 && (dx * h.fx + dy * h.fy) / Math.sqrt(d2) < 0.7071) return false; // fuera del cono de 90°
  return los(h.x, h.y, x, y);
}

const xy = t => ({ x: t % W, y: (t / W) | 0 });
// Eventos para gráficos y sonido. La interfaz se suscribe con FX.emit; en Node queda en null.
const FX = { emit: null };
const emit = (type, t, extra) => { if (FX.emit) FX.emit(type, t, extra); };
function newEnv(k = 3, prev = []) {
  const placed = placeTickets(k, prev);
  return {
    p: { ...xy(P0), fx: 1, fy: 0, hidden: false, stuns: 0, cards: 0, vents: 0, tunnels: 0 }, tunneled: false,
    h: { ...xy(H0), fx: -1, fy: 0, state: "PATROL", acc: 0, wp: (Math.random() * WP.length) | 0, stun: 0, lastSeen: -1, noiseAt: -1, search: [], burned: new Set() },
    total: k, placed, cards: new Set(placed), stuns: new Set(STUNS), tick: 0, maxT: maxTicks(k), noise: null, seen: false, done: false, result: ""
  };
}
const pIdx = e => e.p.y * W + e.p.x, hIdx = e => e.h.y * W + e.h.x;
const goalOf = e => e.cards.size ? nearest([...e.cards], pIdx(e)) : EXIT;
// Escondites a revisar: taquillas cercanas + ventilaciones donde ya te perdió.
function searchAround(e, t, skip = -1) {
  const h = e.h;
  const list = [...LOCKERS, ...h.burned].filter(l => l !== skip && DIST[l][t] <= 8).sort((a, b) => DIST[a][t] - DIST[b][t]).slice(0, 3);
  if (list.length) { h.state = "SEARCH"; h.search = list; } else { h.state = "PATROL"; h.wp = nearestWp(hIdx(e)); }
}
function moveHunter(e) {
  const h = e.h, ht = hIdx(e); let target;
  if (h.state === "CHASE") {
    target = h.lastSeen;
    if (ht === target) { // llegó a donde te vio por última vez
      if (spot[ht] === VENT) { h.burned.add(ht); return searchAround(e, ht, ht); } // la recuerda para la próxima
      return searchAround(e, ht);
    }
  } else if (h.state === "INVESTIGATE") { target = h.noiseAt; if (ht === target) return searchAround(e, target); }
  else if (h.state === "SEARCH") {
    target = h.search[0];
    if (ht === target) { // revisa el escondite
      emit("search", ht);
      if (e.p.hidden && pIdx(e) === target) { e.done = true; e.result = "atrapado"; emit("caught", ht); return; }
      h.search.shift();
      const other = VENT_PAIR.get(ht); // conoce el túnel: revisa también la otra salida
      if (h.burned.has(ht) && !h.burned.has(other) && !h.search.includes(other)) h.search.unshift(other);
      if (!h.search.length) { h.state = "PATROL"; h.wp = nearestWp(ht); }
      return;
    }
  } else { target = WP[h.wp]; if (ht === target) { h.wp = (Math.random() * WP.length) | 0; return; } }
  const nt = stepToward(ht, target);
  if (nt === ht) return;
  const n = xy(nt); h.fx = n.x - h.x; h.fy = n.y - h.y; h.x = n.x; h.y = n.y;
}
function caughtCheck(e) {
  const p = e.p, h = e.h;
  if (!p.hidden && h.state !== "STUNNED" && Math.abs(h.x - p.x) + Math.abs(h.y - p.y) <= 1) { e.done = true; e.result = "atrapado"; emit("caught", pIdx(e)); }
}
function hunterTick(e) {
  const h = e.h, p = e.p;
  if (e.noise && --e.noise.life <= 0) e.noise = null;
  if (h.state === "STUNNED") {
    e.seen = false;
    if (--h.stun <= 0) { emit("wake", hIdx(e)); searchAround(e, h.lastSeen >= 0 ? h.lastSeen : hIdx(e)); }
    return;
  }
  e.seen = !p.hidden && seesTile(h, p.x, p.y);
  if (e.seen) { if (h.state !== "CHASE") emit("spotted", hIdx(e)); h.state = "CHASE"; h.lastSeen = pIdx(e); }
  h.acc += SPEED[h.state];
  while (h.acc >= 1) { h.acc -= 1; moveHunter(e); if (e.done) return; caughtCheck(e); if (e.done) return; }
  caughtCheck(e);
}
function makeNoise(e, t) {
  const h = e.h; e.noise = { t, life: 10 };
  const n = xy(t);
  if (h.state !== "CHASE" && h.state !== "STUNNED" && (n.x - h.x) ** 2 + (n.y - h.y) ** 2 <= 25) { h.state = "INVESTIGATE"; h.noiseAt = t; }
}
// Avanza el mundo con la acción del superviviente y devuelve la recompensa.
function step(e, a) {
  const p = e.p, h = e.h; let r = 0, ticks = 1;
  const goal = goalOf(e), before = DIST[goal][pIdx(e)];
  e.tunneled = false;
  if (a < 8) {
    if (p.hidden && spot[pIdx(e)] === VENT) { // escondido en ventilación: moverse = gatear al otro extremo
      const from = pIdx(e), to = VENT_PAIR.get(from);
      Object.assign(p, xy(to)); p.tunnels++; e.tunneled = true; ticks = TUNNEL_T; emit("tunnel", from, to);
    } else if (!p.hidden) {
      const [dx, dy] = DIRS[a & 3], t = (p.y + dy) * W + p.x + dx;
      p.fx = dx; p.fy = dy;
      if (!wall[t]) { p.x += dx; p.y += dy; if (a >= 4) { makeNoise(e, t); emit("run", t); } else { ticks = 2; emit("step", t); } } // caminar tarda el doble pero es silencioso
    }
  } else if (a === 9) {
    const pt = pIdx(e);
    if (spot[pt]) {
      p.hidden = !p.hidden;
      emit(p.hidden ? "hide" : "unhide", pt);
      if (p.hidden && e.seen) {
        const freshVent = spot[pt] === VENT && !h.burned.has(pt);
        if (freshVent) { p.vents++; emit("ventEscape", pt); }                             // se escabulle: el cazador pierde el rastro
        else { h.state = "SEARCH"; h.search = [pt]; }         // taquilla o ventilación conocida: va directo
      }
    }
  } else if (a === 10) {
    if (p.stuns > 0 && !p.hidden && h.state !== "STUNNED" && DIST[hIdx(e)][pIdx(e)] <= 2) { p.stuns--; h.state = "STUNNED"; h.stun = STUN_T; emit("zap", hIdx(e)); }
  }
  const pt = pIdx(e);
  if (e.cards.has(pt)) { e.cards.delete(pt); p.cards++; r += 10; emit("card", pt); }
  if (e.stuns.has(pt)) { e.stuns.delete(pt); p.stuns++; emit("pickup", pt); }
  if (pt === EXIT && !e.cards.size) { e.done = true; e.result = "escapa"; emit("escape", pt); return r + 50; }
  r += 0.1 * (before - DIST[goal][pt]); // empujoncito hacia el objetivo
  for (let i = 0; i < ticks; i++) { hunterTick(e); if (e.done) return r - 50; }
  e.tick += ticks; r -= 0.01 * ticks;
  if (e.tick >= e.maxT) { e.done = true; e.result = "tiempo"; r -= 10; emit("timeout", pt); }
  return r;
}
// Mejor escondite: si te ven o te persiguen, la ventilación sin marcar más cercana; si no, el escondite más cercano.
function hideTarget(e, pt) {
  if (e.seen || e.h.state === "CHASE") { const v = nearest(VENTS.filter(v => !e.h.burned.has(v)), pt); if (v >= 0) return v; }
  return nearest(LOCKERS.concat(VENTS), pt);
}
// Estado discreto que ve el superviviente (un entero).
function obs(e) {
  const p = e.p, h = e.h, pt = pIdx(e);
  const sector = (Math.round(Math.atan2(h.y - p.y, h.x - p.x) / (Math.PI / 4)) + 8) % 8;
  const pd = DIST[hIdx(e)][pt], db = pd <= 2 ? 0 : pd <= 5 ? 1 : pd <= 9 ? 2 : 3;
  const gd = firstDir(pt, goalOf(e));
  const hd = firstDir(pt, hideTarget(e, pt));
  const here = spot[pt] === LOCKER ? 1 : spot[pt] === VENT ? (h.burned.has(pt) ? 3 : 2) : 0;
  const hs = h.state === "STUNNED" ? 2 : h.state === "CHASE" ? 1 : 0;
  return sector + 8 * (db + 4 * (+e.seen + 2 * (+p.hidden + 2 * (gd + 4 * (hd + 4 * (here + 4 * (+(p.stuns > 0) + 2 * hs)))))));
}

function makeAgent() { return { Q: new Map(), eps: 1, alpha: 0.1, gamma: 0.95 }; }
function qrow(ag, s) { let r = ag.Q.get(s); if (!r) { r = new Float32Array(NA); ag.Q.set(s, r); } return r; }
function act(ag, s, greedy) {
  if (!greedy && Math.random() < ag.eps) return (Math.random() * NA) | 0;
  const q = qrow(ag, s); let best = 0, n = 0;
  for (let a = 0; a < NA; a++) {
    if (q[a] > q[best]) { best = a; n = 1; }
    else if (q[a] === q[best] && Math.random() * ++n < 1) best = a; // desempate al azar
  }
  return best;
}
function learn(ag, s, a, r, s2, done) {
  const q = qrow(ag, s);
  const target = done ? r : r + ag.gamma * Math.max(...qrow(ag, s2));
  q[a] += ag.alpha * (target - q[a]);
}

const EPS_MIN = 0.05, EPS_DECAY = 0.998, WIN = 50;
function makeSim(k = 3) {
  return { k, ag: makeAgent(), e: newEnv(k), s: null, episodes: 0, win: [], hist: { esc: [], crd: [] },
    heat: new Float32Array(N), heatN: new Uint32Array(N), lastA: -1, last: "" };
}
function setTickets(sim, k) {
  sim.k = Math.max(MIN_TICKETS, Math.min(MAX_TICKETS, k));
  sim.e = newEnv(sim.k, sim.e.placed); sim.s = null; sim.win = [];
}
function simStep(sim, train) {
  const e = sim.e;
  if (sim.s === null) sim.s = obs(e);
  const s = sim.s, tile = pIdx(e), a = act(sim.ag, s, !train), r = step(e, a);
  const s2 = e.done ? 0 : obs(e);
  if (train) learn(sim.ag, s, a, r, s2, e.done);
  const v = Math.max(...qrow(sim.ag, s));
  sim.heat[tile] = sim.heatN[tile]++ ? sim.heat[tile] * 0.98 + v * 0.02 : v;
  sim.lastA = a;
  if (!e.done) { sim.s = s2; return; }
  sim.last = { result: e.result, cards: e.p.cards, total: e.total };
  if (train) {
    sim.episodes++;
    sim.win.push([e.result === "escapa" ? 1 : 0, e.p.cards / e.total, e.p.vents]);
    if (sim.win.length > WIN) sim.win.shift();
    const k = sim.win.length;
    sim.hist.esc.push(100 * sim.win.reduce((t, w) => t + w[0], 0) / k);
    sim.hist.crd.push(100 * sim.win.reduce((t, w) => t + w[1], 0) / k);
    sim.ag.eps = Math.max(EPS_MIN, sim.ag.eps * EPS_DECAY);
  }
  sim.e = newEnv(sim.k, e.placed); sim.s = null; // tickets nuevos, lejos de los anteriores
}

// Guardar / cargar el cerebro (tabla Q) como JSON.
function exportBrain(sim) {
  const q = []; for (const [s, row] of sim.ag.Q) q.push([s, ...Array.from(row, v => Math.round(v * 1000) / 1000)]);
  return JSON.stringify({ juego: "el-cazador", v: 2, eps: sim.ag.eps, episodes: sim.episodes, q });
}
function importBrain(sim, text) {
  const d = JSON.parse(text);
  if (!d || d.juego !== "el-cazador" || d.v !== 2 || !Array.isArray(d.q)) throw new Error("El archivo no es un cerebro de El Cazador.");
  const Q = new Map();
  for (const row of d.q) {
    if (!Array.isArray(row) || row.length !== NA + 1 || !row.every(Number.isFinite)) throw new Error("El archivo está dañado.");
    Q.set(row[0], Float32Array.from(row.slice(1)));
  }
  sim.ag.Q = Q;
  sim.ag.eps = Number.isFinite(d.eps) ? Math.min(1, Math.max(EPS_MIN, d.eps)) : EPS_MIN;
  sim.episodes = Number.isFinite(d.episodes) ? d.episodes : 0;
}

function runTests() {
  const out = [], ok = (c, m) => out.push((c ? "OK   " : "FAIL ") + m);
  const floor = [...wall].filter(w => !w).length;
  ok(DIST[P0].filter(d => d < 999).length === floor, "Mapa: todo el suelo es alcanzable");
  ok(WP.every(t => !wall[t]) && LOCKERS.length === 10 && VENTS.length === 6 && STUNS.length === 3, "Mapa: 10 taquillas, 6 ventilaciones, 3 aturdidores, waypoints en suelo");
  const prev = placeTickets(10, []), next = placeTickets(10, prev);
  ok(prev.length === 10 && next.length === 10 && new Set(next).size === 10, "Tickets: se pueden colocar 10 distintos");
  ok(next.every(t => prev.every(o => DIST[o][t] > 3)), "Tickets: no repiten la zona de la partida anterior");
  const ag = makeAgent(); learn(ag, 1, 0, 1, 2, false);
  ok(Math.abs(qrow(ag, 1)[0] - 0.1) < 1e-6, "Q-learning: Q ← Q + α(r + γ·maxQ' − Q)");
  let e = newEnv(); Object.assign(e.p, { x: 5, y: 12 }); Object.assign(e.h, { x: 9, y: 12, fx: -1, fy: 0 });
  for (let i = 0; i < 40 && !e.done; i++) step(e, 8);
  ok(e.result === "atrapado", "Cazador atrapa a un superviviente visible e inmóvil");
  e = newEnv(); Object.assign(e.p, { x: 2, y: 19 }); Object.assign(e.h, { x: 5, y: 18, fx: -1, fy: 0 });
  e.seen = seesTile(e.h, 2, 19); step(e, 9);
  for (let i = 0; i < 60 && !e.done; i++) step(e, 8);
  ok(e.result === "atrapado", "Taquilla: si te ve entrar, te saca de ahí");
  const vent = 19 * W + 6;
  e = newEnv(); Object.assign(e.p, { x: 6, y: 19 }); Object.assign(e.h, { x: 9, y: 19, fx: -1, fy: 0, state: "CHASE", lastSeen: vent });
  e.seen = seesTile(e.h, 6, 19); step(e, 9);
  for (let i = 0; i < 60 && !e.done; i++) step(e, 8);
  ok(e.seen === false && !e.done && e.h.burned.has(vent), "Ventilación 1ª vez: el cazador te pierde y la recuerda");
  e = newEnv(); Object.assign(e.p, { x: 6, y: 19 }); Object.assign(e.h, { x: 9, y: 19, fx: -1, fy: 0, state: "CHASE", lastSeen: vent }); e.h.burned.add(vent);
  e.seen = seesTile(e.h, 6, 19); step(e, 9);
  for (let i = 0; i < 60 && !e.done; i++) step(e, 8);
  ok(e.result === "atrapado", "Ventilación 2ª vez: el cazador va directo y te atrapa");
  e = newEnv(); Object.assign(e.p, { x: 6, y: 19, hidden: true }); step(e, 0);
  ok(pIdx(e) === VENT_PAIR.get(vent) && e.p.hidden && e.p.tunnels === 1, "Túnel: sale escondido en la ventilación conectada");
  e = newEnv(); Object.assign(e.p, { ...xy(VENT_PAIR.get(vent)), hidden: true });
  Object.assign(e.h, { x: 6, y: 18, state: "SEARCH", search: [vent] }); e.h.burned.add(vent);
  for (let i = 0; i < 400 && !e.done; i++) step(e, 8);
  ok(e.result === "atrapado", "Túnel: si la ventilación marcada está vacía, el cazador revisa la otra salida");
  e = newEnv(); Object.assign(e.p, { x: 6, y: 12, stuns: 1 }); Object.assign(e.h, { x: 8, y: 12, fx: -1, fy: 0 });
  step(e, 10);
  ok(e.h.state === "STUNNED" && e.p.stuns === 0, "Aturdidor inmoviliza al cazador");
  e = newEnv(5); for (const t of [...e.cards]) { Object.assign(e.p, xy(t)); step(e, 8); }
  ok(e.p.cards === 5 && goalOf(e) === EXIT, "Con 5 tickets: al recogerlos todos el objetivo pasa a ser la salida");
  const sim = makeSim(); for (let i = 0; i < 3000; i++) simStep(sim, true);
  const copy = makeSim(); importBrain(copy, exportBrain(sim));
  ok(copy.ag.Q.size === sim.ag.Q.size && copy.episodes === sim.episodes, "Cerebro: guardar y cargar conserva la tabla Q");
  let bad = false; try { importBrain(copy, '{"juego":"otro"}'); } catch { bad = true; }
  ok(bad, "Cerebro: rechaza archivos que no son del juego");
  const seen = []; FX.emit = t => seen.push(t);
  e = newEnv(); Object.assign(e.p, xy([...e.cards][0])); step(e, 8); FX.emit = null;
  ok(seen.includes("card"), "Eventos: recoger un ticket emite 'card'");
  return out;
}
if (typeof module !== "undefined") module.exports = { runTests, makeSim, simStep, setTickets, exportBrain, importBrain, FX };
