// ===== Gráficos: texturas procedurales, iluminación, personajes animados y partículas =====
// Usa los globales del núcleo (W, H, wall, spot, LOCKERS, VENTS, EXIT, VENT_PAIR, xy, pIdx, hIdx...).
const TS = 32; // tamaño de casilla en píxeles lógicos
const GFX = { dpr: 1, light: true, cone: true, noise: true, heat: false, crt: true };
const view = { px: 0, py: 0, pa: 0, hx: 0, hy: 0, ha: Math.PI, walk: 0, hwalk: 0, t: 0, shake: 0, flash: 0, flashCol: "255,255,255", banner: null, door: 0, env: null };
const parts = [], prints = [], motes = [];
let RX, staticLayer, wallLayer, lightLayer, lg, lampMask, lampCool, lampRed, vignette, vignetteRed, scanPat;

let seed = 1;
const srand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const mkCanvas = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
const isWall = (x, y) => x < 0 || y < 0 || x >= W || y >= H || wall[y * W + x] === 1;
const cxy = t => ({ x: (t % W) * TS + TS / 2, y: ((t / W) | 0) * TS + TS / 2 });
function rrect(g, x, y, w, h, r) { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); }
function ell(g, x, y, rx, ry) { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); }

// Lámparas del techo (x, y en casillas). Las marcadas con true parpadean.
const LAMPS = [[3.5, 2.5], [9.5, 8.5], [11.5, 2.5, true], [18, 2.5], [26, 2.5], [4, 8.5], [13.5, 8.5, true], [20.5, 8], [27.5, 8.5], [6, 12.5], [18, 12.5, true],
  [27, 12.5], [4, 15.5], [8.5, 15.5], [13, 15.5], [19.5, 15.5, true], [25.5, 15.5], [5, 19.5], [18, 19.5], [28.5, 19.5]]
  .map(([x, y, f]) => ({ x: x * TS, y: y * TS, flicker: !!f, poly: null }));
const ROOM_LABELS = [[1.2, 4.75, "A1 · CAMAROTES"], [8.3, 3.75, "B2 · LABORATORIO"], [22.3, 3.75, "C3 · HANGAR"], [1.2, 9.75, "D4 · ENFERMERÍA"],
  [12.1, 7.75, "E5 · NÚCLEO"], [25.2, 10.75, "F6 · BODEGA"], [6.3, 12.75, "PASILLO CENTRAL"], [1.2, 20.75, "G7 · MÁQUINAS"], [13.3, 20.75, "H8 · REACTOR"], [27.1, 20.75, "ESCLUSA"]];

// ---------- Visibilidad: rayos que se detienen en las paredes ----------
function wallAtPx(x, y) { return isWall(Math.floor(x / TS), Math.floor(y / TS)); }
function visPoly(ox, oy, radius, a0, a1, n) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 + (a1 - a0) * i / n, c = Math.cos(a), s = Math.sin(a);
    let d = 0;
    while (d < radius) { d += 3; if (wallAtPx(ox + c * d, oy + s * d)) { d += 4; break; } } // +4: ilumina el borde de la pared
    pts.push(ox + c * Math.min(d, radius), oy + s * Math.min(d, radius));
  }
  return pts;
}
function polyPath(g, pts, ox, oy, closeAtOrigin) {
  g.beginPath();
  if (closeAtOrigin) g.moveTo(ox, oy); else g.moveTo(pts[0], pts[1]);
  for (let i = 0; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
  g.closePath();
}
function radialFill(g, pts, ox, oy, r, inner, outer, coneOrigin) {
  g.save(); polyPath(g, pts, ox, oy, coneOrigin); g.clip();
  const gr = g.createRadialGradient(ox, oy, 0, ox, oy, r);
  gr.addColorStop(0, inner); gr.addColorStop(1, outer);
  g.fillStyle = gr; g.fillRect(ox - r, oy - r, r * 2, r * 2);
  g.restore();
}

// ---------- Texturas del suelo y las paredes (se dibujan una sola vez) ----------
function rivet(g, x, y) {
  g.fillStyle = "rgba(0,0,0,.55)"; g.beginPath(); g.arc(x + .6, y + .6, 1.5, 0, 7); g.fill();
  g.fillStyle = "rgba(175,200,200,.32)"; g.beginPath(); g.arc(x, y, 1.3, 0, 7); g.fill();
}
function floorPlate(g, x, y) {
  const X = x * TS, Y = y * TS, v = ((x * 7 + y * 13) % 5) * 1.6, zone = ((x >> 2) * 3 + (y >> 2) * 5) % 4;
  g.fillStyle = `rgb(${23 + v},${32 + v},${35 + v})`; g.fillRect(X, Y, TS, TS);
  if (zone === 0) { // chapa antideslizante
    g.strokeStyle = "rgba(255,255,255,.05)"; g.lineWidth = 1;
    for (let i = 3; i < TS; i += 6) for (let j = 3; j < TS; j += 6) { g.beginPath(); const d = ((i + j) / 6) % 2 ? 2 : -2; g.moveTo(X + i - 1.5, Y + j - d / 2); g.lineTo(X + i + 1.5, Y + j + d / 2); g.stroke(); }
  }
  for (let i = 0; i < 20; i++) { g.fillStyle = srand() < .5 ? "rgba(255,255,255,.03)" : "rgba(0,0,0,.14)"; g.fillRect(X + srand() * TS, Y + srand() * TS, 1 + srand() * 1.5, 1); }
  if (srand() < .22) { g.strokeStyle = "rgba(255,255,255,.05)"; g.lineWidth = .6; g.beginPath(); const sx = X + srand() * TS, sy = Y + srand() * TS; g.moveTo(sx, sy); g.lineTo(sx + (srand() - .5) * 18, sy + (srand() - .5) * 18); g.stroke(); }
  if (srand() < .07) { g.fillStyle = "rgba(0,0,0,.18)"; ell(g, X + 8 + srand() * 16, Y + 8 + srand() * 16, 4 + srand() * 7, 3 + srand() * 5); g.fill(); }
  // placas de 2×2 casillas con bisel y remaches
  if (x % 2 === 0) { g.fillStyle = "rgba(255,255,255,.05)"; g.fillRect(X, Y, 1, TS); } else { g.fillStyle = "rgba(0,0,0,.5)"; g.fillRect(X + TS - 1, Y, 1, TS); }
  if (y % 2 === 0) { g.fillStyle = "rgba(255,255,255,.05)"; g.fillRect(X, Y, TS, 1); } else { g.fillStyle = "rgba(0,0,0,.5)"; g.fillRect(X, Y + TS - 1, TS, 1); }
  rivet(g, x % 2 === 0 ? X + 4 : X + TS - 4, y % 2 === 0 ? Y + 4 : Y + TS - 4);
}
function floorGrate(g, x, y, horizontalSlats) {
  const X = x * TS, Y = y * TS;
  g.fillStyle = "#0a1012"; g.fillRect(X, Y, TS, TS);
  // cables bajo la rejilla
  g.lineWidth = 1.5;
  [["rgba(233,185,73,.22)", 9], ["rgba(92,200,230,.16)", 21]].forEach(([c, o]) => {
    g.strokeStyle = c; g.beginPath();
    if (horizontalSlats) { g.moveTo(X + o, Y); g.bezierCurveTo(X + o + 4, Y + 10, X + o - 4, Y + 22, X + o, Y + TS); }
    else { g.moveTo(X, Y + o); g.bezierCurveTo(X + 10, Y + o + 4, X + 22, Y + o - 4, X + TS, Y + o); }
    g.stroke();
  });
  for (let i = 1; i < TS; i += 4) {
    g.fillStyle = "rgba(120,150,150,.2)";
    if (horizontalSlats) g.fillRect(X + 2, Y + i, TS - 4, 2); else g.fillRect(X + i, Y + 2, 2, TS - 4);
    g.fillStyle = "rgba(255,255,255,.06)";
    if (horizontalSlats) g.fillRect(X + 2, Y + i, TS - 4, .6); else g.fillRect(X + i, Y + 2, .6, TS - 4);
  }
  g.fillStyle = "#1d2a2e";
  if (horizontalSlats) { g.fillRect(X, Y, 3, TS); g.fillRect(X + TS - 3, Y, 3, TS); } else { g.fillRect(X, Y, TS, 3); g.fillRect(X, Y + TS - 3, TS, 3); }
}
function wallTile(g, x, y) {
  const X = x * TS, Y = y * TS;
  const fU = !isWall(x, y - 1), fD = !isWall(x, y + 1), fL = !isWall(x - 1, y), fR = !isWall(x + 1, y);
  const exposed = fU || fD || fL || fR;
  g.fillStyle = exposed ? "#131e21" : "#0b1315"; g.fillRect(X, Y, TS, TS);
  if (!exposed) {
    g.strokeStyle = "rgba(255,255,255,.025)"; g.lineWidth = 1; g.beginPath();
    for (let i = -TS; i < TS; i += 6) { g.moveTo(X + i, Y + TS); g.lineTo(X + i + TS, Y); }
    g.stroke(); return;
  }
  const gr = g.createLinearGradient(X, Y, X + TS, Y + TS);
  gr.addColorStop(0, "#2a3e44"); gr.addColorStop(1, "#16252a");
  g.fillStyle = gr; g.fillRect(X + 2, Y + 2, TS - 4, TS - 4);
  g.fillStyle = "rgba(0,0,0,.35)"; g.fillRect(X + 2, Y + TS / 2 - .5, TS - 4, 1);
  rivet(g, X + 6, Y + 6); rivet(g, X + TS - 6, Y + TS - 6);
  // cara iluminada hacia el suelo
  g.fillStyle = "#4f7a82";
  if (fD) g.fillRect(X, Y + TS - 2.5, TS, 2.5);
  if (fR) g.fillRect(X + TS - 2.5, Y, 2.5, TS);
  g.fillStyle = "#2f4b52";
  if (fU) g.fillRect(X, Y, TS, 2);
  if (fL) g.fillRect(X, Y, 2, TS);
  // tuberías continuas a lo largo de filas/columnas elegidas
  const pipe = (px, py, w, h, horiz) => {
    const pg = horiz ? g.createLinearGradient(0, py, 0, py + h) : g.createLinearGradient(px, 0, px + w, 0);
    pg.addColorStop(0, "#6b7f84"); pg.addColorStop(.45, "#a9bcbf"); pg.addColorStop(1, "#2d3a3e");
    g.fillStyle = pg; g.fillRect(px, py, w, h);
    g.fillStyle = "#1a2326"; if (horiz) g.fillRect(X + TS / 2 - 1.5, py - 1, 3, h + 2); else g.fillRect(px - 1, Y + TS / 2 - 1.5, w + 2, 3);
  };
  if (fD && y % 3 === 1) pipe(X, Y + TS - 8, TS, 4, true);
  if (fR && x % 3 === 2) pipe(X + TS - 8, Y, 4, TS, false);
  if (fD && (x * 7 + y) % 11 === 0) { g.fillStyle = "#e9b949"; g.fillRect(X + TS / 2 - 2, Y + TS - 6, 4, 2); } // luz de servicio
}
function hazardBand(g, x, y, w, h) {
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.fillStyle = "#c9a033"; g.fillRect(x, y, w, h);
  g.fillStyle = "#16191a";
  for (let i = -h; i < w + h; i += 8) { g.beginPath(); g.moveTo(x + i, y + h); g.lineTo(x + i + 4, y + h); g.lineTo(x + i + 4 + h, y); g.lineTo(x + i + h, y); g.fill(); }
  g.restore();
}
function buildStatic() {
  seed = 20261202;
  const c = mkCanvas(W * TS * GFX.dpr, H * TS * GFX.dpr), g = c.getContext("2d"); g.scale(GFX.dpr, GFX.dpr);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (isWall(x, y)) continue;
    const vCorr = isWall(x - 1, y) && isWall(x + 1, y), hCorr = isWall(x, y - 1) && isWall(x, y + 1);
    if (vCorr || hCorr) floorGrate(g, x, y, vCorr); else floorPlate(g, x, y);
  }
  // ruta de evacuación pintada en el suelo
  g.fillStyle = "rgba(127,208,138,.13)";
  for (let t = 0; t < N; t++) {
    if (wall[t] || spot[t] || t === EXIT) continue;
    const { x, y } = xy(t); if ((x * 3 + y * 5) % 7) continue;
    const d = firstDir(t, EXIT), a = Math.atan2(DIRS[d][1], DIRS[d][0]);
    g.save(); g.translate(x * TS + TS / 2, y * TS + TS / 2); g.rotate(a);
    g.beginPath(); g.moveTo(5, 0); g.lineTo(-2, -5); g.lineTo(-2, -2.5); g.lineTo(-6, -2.5); g.lineTo(-6, 2.5); g.lineTo(-2, 2.5); g.lineTo(-2, 5); g.closePath(); g.fill();
    g.restore();
  }
  // franjas de peligro alrededor de la esclusa
  { const { x, y } = xy(EXIT); hazardBand(g, x * TS - 6, y * TS - 6, TS + 12, 5); hazardBand(g, x * TS - 6, y * TS + TS + 1, TS + 12, 5); hazardBand(g, x * TS - 6, y * TS - 6, 5, TS + 12); }
  // sombras que proyectan las paredes (luz desde arriba a la izquierda)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (isWall(x, y)) continue;
    const X = x * TS, Y = y * TS;
    const sh = (x0, y0, x1, y1, a, rx, ry, rw, rh) => { const gr = g.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, `rgba(0,0,0,${a})`); gr.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = gr; g.fillRect(rx, ry, rw, rh); };
    if (isWall(x, y - 1)) sh(0, Y, 0, Y + 12, .55, X, Y, TS, 12);
    if (isWall(x - 1, y)) sh(X, 0, X + 12, 0, .5, X, Y, 12, TS);
    if (isWall(x, y + 1)) sh(0, Y + TS, 0, Y + TS - 5, .3, X, Y + TS - 5, TS, 5);
    if (isWall(x + 1, y)) sh(X + TS, 0, X + TS - 5, 0, .3, X + TS - 5, Y, 5, TS);
  }
  // paredes en su propia capa: se dibujan sobre la oscuridad para que siempre se lean
  wallLayer = mkCanvas(c.width, c.height); const wg = wallLayer.getContext("2d"); wg.scale(GFX.dpr, GFX.dpr);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (isWall(x, y)) wallTile(wg, x, y);
  wg.globalCompositeOperation = "source-atop"; wg.fillStyle = "rgba(3,8,10,.28)"; wg.fillRect(0, 0, W * TS, H * TS);
  // rótulos de las salas
  g.font = "600 8px 'IBM Plex Mono', monospace"; g.fillStyle = "rgba(200,230,225,.2)"; g.textAlign = "left";
  for (const [x, y, s] of ROOM_LABELS) g.fillText(s.split("").join(String.fromCharCode(8202)), x * TS, y * TS);
  return c;
}

// ---------- Capas de luz precalculadas ----------
function buildLamps() {
  const w = W * TS * GFX.dpr, h = H * TS * GFX.dpr;
  lampMask = mkCanvas(w, h); lampCool = mkCanvas(w, h); lampRed = mkCanvas(w, h);
  const m = lampMask.getContext("2d"), c = lampCool.getContext("2d"), r = lampRed.getContext("2d");
  [m, c, r].forEach(g => g.scale(GFX.dpr, GFX.dpr));
  for (const L of LAMPS) {
    L.poly = visPoly(L.x, L.y, 5.2 * TS, 0, Math.PI * 2, 120);
    if (L.flicker) continue;
    radialFill(m, L.poly, L.x, L.y, 5.2 * TS, "rgba(0,0,0,.95)", "rgba(0,0,0,.25)");
    radialFill(c, L.poly, L.x, L.y, 5.2 * TS, "rgba(140,200,215,.16)", "rgba(140,200,215,0)");
    radialFill(r, L.poly, L.x, L.y, 5.2 * TS, "rgba(255,60,40,.38)", "rgba(255,60,40,0)");
  }
  vignette = mkCanvas(w, h); vignetteRed = mkCanvas(w, h);
  [[vignette, "rgba(0,0,0,.6)"], [vignetteRed, "rgba(255,30,20,.55)"]].forEach(([cv, col]) => {
    const g = cv.getContext("2d"); g.scale(GFX.dpr, GFX.dpr);
    const gr = g.createRadialGradient(W * TS / 2, H * TS / 2, H * TS * .35, W * TS / 2, H * TS / 2, W * TS * .62);
    gr.addColorStop(0, "rgba(0,0,0,0)"); gr.addColorStop(1, col); g.fillStyle = gr; g.fillRect(0, 0, W * TS, H * TS);
  });
  const sp = mkCanvas(1, 3), sg = sp.getContext("2d"); sg.fillStyle = "rgba(0,0,0,.18)"; sg.fillRect(0, 2, 1, 1);
  scanPat = RX.createPattern(sp, "repeat");
}

function initRender(canvas) {
  GFX.dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
  canvas.width = W * TS * GFX.dpr; canvas.height = H * TS * GFX.dpr;
  RX = canvas.getContext("2d"); RX.setTransform(GFX.dpr, 0, 0, GFX.dpr, 0, 0);
  staticLayer = buildStatic();
  lightLayer = mkCanvas(canvas.width, canvas.height); lg = lightLayer.getContext("2d"); lg.scale(GFX.dpr, GFX.dpr);
  buildLamps();
  for (let i = 0; i < 40; i++) motes.push({ x: Math.random() * W * TS, y: Math.random() * H * TS, vx: (Math.random() - .5) * 6, vy: (Math.random() - .5) * 6, s: .6 + Math.random() });
}
function rebuildStatic() { staticLayer = buildStatic(); } // cuando cargan las fuentes

// ---------- Partículas y efectos ----------
function spark(x, y, n, col, spd, life, size = 1.6) {
  for (let i = 0; i < n && parts.length < 500; i++) {
    const a = Math.random() * Math.PI * 2, v = spd * (.3 + Math.random() * .7);
    parts.push({ k: "spark", x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: life * (.5 + Math.random() * .5), max: life, col, size });
  }
}
const ring = (x, y, r1, col, life, w = 2) => parts.length < 500 && parts.push({ k: "ring", x, y, r1, col, life, max: life, w });
const floatText = (x, y, txt, col) => parts.push({ k: "text", x, y, txt, col, life: 1.3, max: 1.3 });
const arcs = (x, y, life) => parts.push({ k: "arc", x, y, life, max: life });
function banner(text, sub, col) { view.banner = { text, sub, col, life: 2.2, max: 2.2 }; }
function flashFx(col, a) { view.flashCol = col; view.flash = Math.max(view.flash, a); }

// Traduce un evento del juego a efectos visuales. `big` = mostrar carteles grandes (velocidad lenta).
function fxEvent(type, t, extra, big) {
  const p = t >= 0 ? cxy(t) : null;
  const flash = big ? flashFx : () => {}, sk = big ? 1 : 0;
  switch (type) {
    case "step": prints.push({ x: view.px, y: view.py, a: view.pa, life: 5, side: (prints.length & 1) ? 1 : -1 }); break;
    case "run": prints.push({ x: view.px, y: view.py, a: view.pa, life: 5, side: (prints.length & 1) ? 1 : -1 }); if (GFX.noise && big) ring(p.x, p.y, 5 * TS, "92,200,230", .8, 1.5); break;
    case "card": spark(p.x, p.y, 22, "233,185,73", 90, .8); ring(p.x, p.y, 26, "233,185,73", .5); floatText(p.x, p.y - 10, "+10", "233,185,73"); flash("233,185,73", .08); break;
    case "pickup": spark(p.x, p.y, 16, "126,232,255", 80, .7); floatText(p.x, p.y - 10, "aturdidor", "126,232,255"); break;
    case "hide": case "unhide": spark(p.x, p.y, 6, "160,175,175", 30, .5, 1.2); break;
    case "ventEscape": spark(p.x, p.y, 20, "155,140,214", 70, .9); floatText(p.x, p.y - 12, "¡te perdió!", "155,140,214"); break;
    case "tunnel": { const q = cxy(extra); spark(p.x, p.y, 14, "155,140,214", 60, .7); spark(q.x, q.y, 14, "155,140,214", 60, .9); ring(q.x, q.y, 30, "155,140,214", .6); break; }
    case "zap": spark(p.x, p.y, 40, "126,232,255", 160, .9, 2); arcs(p.x, p.y, 1.2); ring(p.x, p.y, 60, "126,232,255", .5, 3); view.shake = Math.max(view.shake, 7 * sk); flash("126,232,255", .25); break;
    case "spotted": floatText(p.x, p.y - 22, "!", "239,106,76"); ring(p.x, p.y, 40, "239,106,76", .5); view.shake = Math.max(view.shake, 3 * sk); break;
    case "search": spark(p.x, p.y, 8, "239,106,76", 40, .5, 1.2); break;
    case "wake": ring(p.x, p.y, 30, "239,106,76", .4); break;
    case "caught": spark(p.x, p.y, 50, "239,106,76", 170, 1.1, 2.2); view.shake = 14 * sk; flash("239,40,30", .45); if (big) banner("ATRAPADO", "el cazador te alcanzó", "239,106,76"); break;
    case "escape": spark(p.x, p.y, 60, "127,208,138", 150, 1.4, 2); ring(p.x, p.y, 90, "127,208,138", 1, 3); flash("127,208,138", .3); if (big) banner("¡ESCAPÓ!", "salió de la nave con todos los tickets", "127,208,138"); break;
    case "timeout": if (big) banner("SIN TIEMPO", "se acabó el oxígeno", "233,185,73"); break;
  }
}
function updateParts(dt) {
  for (let i = parts.length - 1; i >= 0; i--) {
    const q = parts[i]; q.life -= dt;
    if (q.life <= 0) { parts.splice(i, 1); continue; }
    if (q.k === "spark") { q.x += q.vx * dt; q.y += q.vy * dt; const f = Math.pow(.06, dt); q.vx *= f; q.vy *= f; }
    if (q.k === "text") q.y -= 22 * dt;
  }
  for (let i = prints.length - 1; i >= 0; i--) if ((prints[i].life -= dt) <= 0) prints.splice(i, 1);
  for (const m of motes) { m.x = (m.x + m.vx * dt + W * TS) % (W * TS); m.y = (m.y + m.vy * dt + H * TS) % (H * TS); }
  view.shake *= Math.pow(.02, dt); view.flash *= Math.pow(.04, dt);
  if (view.banner && (view.banner.life -= dt) <= 0) view.banner = null;
}
function drawParts(g) {
  g.save(); g.globalCompositeOperation = "lighter";
  for (const q of parts) {
    const a = Math.max(0, q.life / q.max);
    if (q.k === "spark") { g.fillStyle = `rgba(${q.col},${a})`; g.beginPath(); g.arc(q.x, q.y, q.size * (.5 + a * .5), 0, 7); g.fill(); }
    else if (q.k === "ring") { g.strokeStyle = `rgba(${q.col},${a * .8})`; g.lineWidth = q.w; g.beginPath(); g.arc(q.x, q.y, q.r1 * (1 - a) + 4, 0, 7); g.stroke(); }
    else if (q.k === "arc") {
      g.strokeStyle = `rgba(126,232,255,${a})`; g.lineWidth = 1.4;
      for (let k = 0; k < 3; k++) { g.beginPath(); let ang = Math.random() * 7, r = 6; g.moveTo(q.x + Math.cos(ang) * r, q.y + Math.sin(ang) * r); for (let j = 0; j < 5; j++) { ang += (Math.random() - .5) * 1.4; r = 8 + Math.random() * 12; g.lineTo(q.x + Math.cos(ang) * r, q.y + Math.sin(ang) * r); } g.stroke(); }
    }
  }
  g.globalCompositeOperation = "source-over";
  for (const q of parts) if (q.k === "text") {
    const a = Math.min(1, q.life / q.max * 2);
    g.font = q.txt === "!" ? "700 22px 'Chakra Petch', sans-serif" : "700 11px 'Chakra Petch', sans-serif"; g.textAlign = "center";
    g.fillStyle = `rgba(0,0,0,${a * .7})`; g.fillText(q.txt, q.x + 1, q.y + 1);
    g.fillStyle = `rgba(${q.col},${a})`; g.fillText(q.txt, q.x, q.y);
  }
  g.restore();
}

// ---------- Objetos del mapa ----------
function drawLocker(g, t, occupied, targeted) {
  const X = (t % W) * TS, Y = ((t / W) | 0) * TS;
  g.fillStyle = "rgba(0,0,0,.45)"; rrect(g, X + 6, Y + 5, TS - 9, TS - 7, 2); g.fill();
  const gr = g.createLinearGradient(X, Y + 3, X, Y + TS - 3); gr.addColorStop(0, "#4d6166"); gr.addColorStop(1, "#202c30");
  g.fillStyle = gr; rrect(g, X + 4, Y + 3, TS - 8, TS - 6, 2); g.fill();
  g.strokeStyle = "rgba(255,255,255,.14)"; g.lineWidth = 1; rrect(g, X + 4.5, Y + 3.5, TS - 9, TS - 7, 2); g.stroke();
  g.fillStyle = "rgba(0,0,0,.45)"; g.fillRect(X + TS / 2 - .5, Y + 5, 1, TS - 10);
  g.fillStyle = "rgba(0,0,0,.5)"; for (let i = 0; i < 3; i++) { g.fillRect(X + 8, Y + 7 + i * 3, 6, 1.4); g.fillRect(X + TS - 14, Y + 7 + i * 3, 6, 1.4); }
  g.fillStyle = "#9fb0b3"; g.fillRect(X + TS / 2 + 2, Y + 16, 1.5, 5); g.fillRect(X + TS / 2 - 3.5, Y + 16, 1.5, 5);
  const led = occupied ? "92,200,230" : targeted ? (Math.sin(view.t * 14) > 0 ? "239,106,76" : "80,20,15") : "127,208,138";
  g.fillStyle = `rgb(${led})`; g.shadowColor = `rgb(${led})`; g.shadowBlur = 6; g.beginPath(); g.arc(X + TS - 8, Y + TS - 8, 1.6, 0, 7); g.fill(); g.shadowBlur = 0;
}
function drawVent(g, t, burned, occupied, speedUp) {
  const X = (t % W) * TS, Y = ((t / W) | 0) * TS, cxp = X + TS / 2, cyp = Y + TS / 2;
  g.fillStyle = "#070c0e"; rrect(g, X + 3, Y + 3, TS - 6, TS - 6, 4); g.fill();
  if (occupied) { const gr = g.createRadialGradient(cxp, cyp, 0, cxp, cyp, 12); gr.addColorStop(0, "rgba(92,200,230,.55)"); gr.addColorStop(1, "rgba(92,200,230,0)"); g.fillStyle = gr; g.fillRect(X, Y, TS, TS); }
  g.save(); g.translate(cxp, cyp); g.rotate(view.t * (speedUp ? 14 : 4) + t);
  g.fillStyle = "#3b3f58";
  for (let i = 0; i < 5; i++) { g.rotate(Math.PI * 2 / 5); g.beginPath(); g.ellipse(6, 0, 6, 2.6, .5, 0, 7); g.fill(); }
  g.fillStyle = "#8a85b8"; g.beginPath(); g.arc(0, 0, 2.4, 0, 7); g.fill();
  g.restore();
  g.strokeStyle = "rgba(155,140,214,.5)"; g.lineWidth = 1;
  g.beginPath(); for (let i = 1; i < 4; i++) { g.moveTo(X + 4, Y + 4 + i * 6); g.lineTo(X + TS - 4, Y + 4 + i * 6); } g.stroke();
  g.strokeStyle = burned ? "#ef6a4c" : "#8a7fc4"; g.lineWidth = 2; rrect(g, X + 3, Y + 3, TS - 6, TS - 6, 4); g.stroke();
  if (burned) {
    g.save(); g.translate(cxp, cyp);
    for (const r of [Math.PI / 4, -Math.PI / 4]) { g.save(); g.rotate(r); hazardBand(g, -TS / 2 + 2, -2.5, TS - 4, 5); g.restore(); }
    g.restore();
  }
}
function drawExit(g, open, dt) {
  const { x, y } = xy(EXIT), X = x * TS, Y = y * TS;
  view.door += ((open ? 1 : 0) - view.door) * Math.min(1, dt * 3);
  const d = view.door * 11;
  if (open) { const gr = g.createRadialGradient(X + TS / 2, Y + TS / 2, 0, X + TS / 2, Y + TS / 2, TS); gr.addColorStop(0, "rgba(127,208,138,.7)"); gr.addColorStop(1, "rgba(127,208,138,0)"); g.fillStyle = gr; g.fillRect(X - TS / 2, Y - TS / 2, TS * 2, TS * 2); }
  g.save(); g.beginPath(); g.rect(X + 2, Y + 2, TS - 4, TS - 4); g.clip();
  for (const side of [-1, 1]) {
    const hx = side < 0 ? X + 2 - d : X + TS / 2 + d;
    const gr = g.createLinearGradient(hx, Y, hx + TS / 2 - 2, Y); gr.addColorStop(0, "#56676b"); gr.addColorStop(1, "#2a3538");
    g.fillStyle = gr; g.fillRect(hx, Y + 2, TS / 2 - 2, TS - 4);
    g.strokeStyle = "rgba(233,185,73,.85)"; g.lineWidth = 2;
    for (let i = 0; i < 3; i++) { // flechas que apuntan a la junta central
      const cy = Y + 8 + i * 8, ex = side < 0 ? hx + TS / 2 - 5 : hx + 3, bx = side < 0 ? ex - 4 : ex + 4;
      g.beginPath(); g.moveTo(bx, cy - 3); g.lineTo(ex, cy); g.lineTo(bx, cy + 3); g.stroke();
    }
  }
  g.restore();
  g.strokeStyle = "#7c9196"; g.lineWidth = 2; g.strokeRect(X + 1, Y + 1, TS - 2, TS - 2);
  const on = Math.sin(view.t * (open ? 8 : 3)) > 0, col = open ? "127,208,138" : "239,106,76";
  g.fillStyle = on ? `rgb(${col})` : `rgba(${col},.25)`; g.shadowColor = `rgb(${col})`; g.shadowBlur = on ? 8 : 0;
  g.beginPath(); g.arc(X + 4, Y + 4, 2, 0, 7); g.arc(X + TS - 4, Y + 4, 2, 0, 7); g.fill(); g.shadowBlur = 0;
}
function drawTicket(g, t) {
  const { x, y } = cxy(t), bob = Math.sin(view.t * 3 + t) * 1.6;
  g.save(); g.translate(x, y + bob); g.rotate(Math.sin(view.t * 1.4 + t) * .25);
  g.fillStyle = "rgba(0,0,0,.4)"; rrect(g, -6, 4 - bob, 13, 4, 2); g.fill();
  const gr = g.createLinearGradient(-7, -5, 7, 5); gr.addColorStop(0, "#ffe08a"); gr.addColorStop(1, "#c48a1f");
  g.fillStyle = gr; rrect(g, -7.5, -5, 15, 10, 2); g.fill();
  g.fillStyle = "#3a2a08"; g.fillRect(-7.5, -2.5, 15, 2.2);
  g.fillStyle = "#fff4cc"; g.fillRect(-5, 1.5, 4, 2.5);
  g.fillStyle = "rgba(255,255,255,.5)"; g.fillRect(-6.5, -4.3, 6, .8);
  g.restore();
}
function drawStunItem(g, t) {
  const { x, y } = cxy(t);
  g.save(); g.translate(x, y); g.rotate(-.5);
  g.fillStyle = "rgba(0,0,0,.4)"; rrect(g, -6, 2, 14, 6, 3); g.fill();
  const gr = g.createLinearGradient(0, -3, 0, 3); gr.addColorStop(0, "#4e6a78"); gr.addColorStop(1, "#1d2c34");
  g.fillStyle = gr; rrect(g, -7, -3.5, 14, 7, 3); g.fill();
  g.fillStyle = "#7ee8ff"; g.fillRect(4, -3, 2.5, 6);
  if (Math.random() < .25) { g.strokeStyle = "rgba(126,232,255,.9)"; g.lineWidth = 1; g.beginPath(); g.moveTo(7, -2); g.lineTo(10, -4 + Math.random() * 3); g.lineTo(12, Math.random() * 4 - 2); g.stroke(); }
  g.restore();
}

// ---------- Personajes ----------
function drawSurvivor(g, x, y, a, walk) {
  g.save(); g.translate(x, y);
  g.fillStyle = "rgba(0,0,0,.45)"; ell(g, 2, 3, 10, 8); g.fill();
  g.rotate(a);
  const s = Math.sin(walk) * 3.2;
  g.fillStyle = "#26343a"; rrect(g, -3 + s, -7, 7, 4, 1.5); g.fill(); rrect(g, -3 - s, 3, 7, 4, 1.5); g.fill();
  g.fillStyle = "#59696e"; rrect(g, -11, -6, 6, 12, 2); g.fill();
  g.fillStyle = "#e9b949"; g.fillRect(-10, -1, 4, 2);
  const tg = g.createRadialGradient(-2, -3, 1, 0, 0, 10); tg.addColorStop(0, "#f2f7f7"); tg.addColorStop(1, "#8ea5a9");
  g.fillStyle = tg; ell(g, -1, 0, 6.5, 8.5); g.fill();
  g.fillStyle = "#5cc8e6"; g.fillRect(-3, -8.2, 4, 1.6);
  g.fillStyle = "#c7d5d7"; g.beginPath(); g.arc(3 + s * .3, -7.5, 2.6, 0, 7); g.fill(); g.beginPath(); g.arc(4 - s * .3, 7.5, 2.6, 0, 7); g.fill();
  g.fillStyle = "#2a2f31"; g.fillRect(5, 6, 7, 2.6); g.fillStyle = "#fff6c8"; g.fillRect(11.5, 6.2, 1.2, 2.2);
  const hg = g.createRadialGradient(0, -2, .5, 1, 0, 6.5); hg.addColorStop(0, "#ffffff"); hg.addColorStop(1, "#a9babd");
  g.fillStyle = hg; g.beginPath(); g.arc(1, 0, 5.6, 0, 7); g.fill();
  const vg = g.createLinearGradient(2, -3, 6, 3); vg.addColorStop(0, "#7fe0f7"); vg.addColorStop(1, "#13394a");
  g.fillStyle = vg; ell(g, 3.6, 0, 2.6, 4); g.fill();
  g.fillStyle = "rgba(255,255,255,.75)"; ell(g, 3.2, -1.6, .8, 1.3); g.fill();
  g.restore();
}
function drawHunter(g, x, y, a, walk, state) {
  const stunned = state === "STUNNED", chase = state === "CHASE", t = view.t;
  g.save(); g.translate(x, y);
  g.fillStyle = "rgba(0,0,0,.5)"; ell(g, 0, 4, 18, 11); g.fill();
  g.rotate(a);
  // cola segmentada
  for (let k = 7; k >= 0; k--) {
    const tx = -13 - k * 3.4, ty = Math.sin(t * (chase ? 7 : 3.5) - k * .7) * k * (stunned ? .2 : .85);
    g.fillStyle = k % 2 ? "#3a0d0a" : "#521510"; g.beginPath(); g.arc(tx, ty, 3.4 - k * .33, 0, 7); g.fill();
    if (k === 7) { g.fillStyle = "#c9b8a0"; g.beginPath(); g.moveTo(tx - 2, ty); g.lineTo(tx - 7, ty - 1.5); g.lineTo(tx - 2, ty + 2); g.fill(); }
  }
  // seis patas
  for (let i = 0; i < 3; i++) for (const side of [-1, 1]) {
    const bx = 6 - i * 6.5, ph = walk + i * 2.1 + (side > 0 ? Math.PI : 0), sw = stunned ? Math.sin(t * 30 + i) * .8 : Math.sin(ph) * 4.2;
    const kx = bx + 3 + sw * .5, ky = side * 11, fx = bx + 6 + sw, fy = side * (15.5 + Math.cos(ph) * 1.2);
    g.strokeStyle = "#2a0a08"; g.lineCap = "round";
    g.lineWidth = 2.8; g.beginPath(); g.moveTo(bx, side * 4); g.lineTo(kx, ky); g.stroke();
    g.lineWidth = 1.7; g.beginPath(); g.moveTo(kx, ky); g.lineTo(fx, fy); g.stroke();
    g.fillStyle = "#6e1d15"; g.beginPath(); g.arc(kx, ky, 1.6, 0, 7); g.fill();
  }
  const body = (cxp, rx, ry, c0, c1) => { const gr = g.createRadialGradient(cxp - rx * .3, -ry * .4, 1, cxp, 0, rx * 1.2); gr.addColorStop(0, c0); gr.addColorStop(1, c1); g.fillStyle = gr; ell(g, cxp, 0, rx, ry); g.fill(); };
  body(-9, 9.5, 7.5, "#86241a", "#250605");
  g.strokeStyle = "rgba(0,0,0,.45)"; g.lineWidth = 1; for (let k = 0; k < 3; k++) { g.beginPath(); g.ellipse(-9 + k * 3.5 - 3, 0, 1.5, 6.5 - k, 0, -1.3, 1.3); g.stroke(); }
  body(1, 7.5, 6.3, stunned ? "#7d6a66" : "#a8301f", "#330a07");
  body(10, 6, 5, stunned ? "#8a7a77" : "#c13d2a", "#3c0c08");
  g.fillStyle = "rgba(255,220,200,.22)"; ell(g, -1, -3, 3.5, 1.3); g.fill(); ell(g, 8.5, -2.6, 2.5, 1); g.fill();
  // mandíbulas
  const open = chase ? .5 + Math.sin(t * 16) * .35 : .25;
  g.strokeStyle = "#d8c7ad"; g.lineWidth = 1.5;
  for (const side of [-1, 1]) { g.beginPath(); g.moveTo(14, side * 2.5); g.quadraticCurveTo(18, side * (3 + open * 4), 19.5, side * (1 + open * 2)); g.stroke(); }
  // ojos
  const eye = stunned ? "rgba(255,240,220,.3)" : chase ? "#fff0c0" : "#ffb38a";
  g.fillStyle = eye; g.shadowColor = chase ? "#ff4020" : "#ff7a4c"; g.shadowBlur = stunned ? 0 : chase ? 12 : 7;
  for (const [ex, ey] of [[12, -2.4], [13.2, 0], [12, 2.4]]) { g.beginPath(); g.arc(ex, ey, 1.15, 0, 7); g.fill(); }
  g.shadowBlur = 0;
  g.restore();
  if (stunned && Math.random() < .5) { g.strokeStyle = "rgba(126,232,255,.85)"; g.lineWidth = 1.3; g.beginPath(); let ang = Math.random() * 7; g.moveTo(x + Math.cos(ang) * 8, y + Math.sin(ang) * 8); for (let j = 0; j < 4; j++) { ang += (Math.random() - .5) * 1.6; const r = 10 + Math.random() * 10; g.lineTo(x + Math.cos(ang) * r, y + Math.sin(ang) * r); } g.stroke(); }
}

// ---------- Movimiento suave ----------
function lerpAngle(a, b, k) { let d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; return a + d * k; }
function follow(e, dt) {
  if (view.env !== e) { view.env = e; view.px = e.p.x * TS + TS / 2; view.py = e.p.y * TS + TS / 2; view.hx = e.h.x * TS + TS / 2; view.hy = e.h.y * TS + TS / 2; }
  const k = 1 - Math.pow(.00002, dt);
  const mv = (cx0, cy0, tx, ty) => { const dx = tx - cx0, dy = ty - cy0; if (dx * dx + dy * dy > (2.5 * TS) ** 2) return [tx, ty, 0]; return [cx0 + dx * k, cy0 + dy * k, Math.hypot(dx * k, dy * k)]; };
  let m;
  [view.px, view.py, m] = mv(view.px, view.py, e.p.x * TS + TS / 2, e.p.y * TS + TS / 2); view.walk += m * .32;
  [view.hx, view.hy, m] = mv(view.hx, view.hy, e.h.x * TS + TS / 2, e.h.y * TS + TS / 2); view.hwalk += m * .3;
  view.pa = lerpAngle(view.pa, Math.atan2(e.p.fy, e.p.fx), Math.min(1, k * 1.5));
  if (e.h.fx || e.h.fy) view.ha = lerpAngle(view.ha, Math.atan2(e.h.fy, e.h.fx), Math.min(1, k * 1.2));
}

// ---------- Fotograma completo ----------
function render(e, dt, sim) {
  const g = RX; view.t += dt;
  follow(e, dt); updateParts(dt);
  const p = e.p, h = e.h, pt = pIdx(e), chase = h.state === "CHASE";
  g.save();
  if (view.shake > .3) g.translate((Math.random() - .5) * view.shake, (Math.random() - .5) * view.shake);
  g.drawImage(staticLayer, 0, 0, W * TS, H * TS);

  if (GFX.heat && sim) {
    let mn = Infinity, mx = -Infinity;
    for (let t = 0; t < N; t++) if (sim.heatN[t]) { mn = Math.min(mn, sim.heat[t]); mx = Math.max(mx, sim.heat[t]); }
    for (let t = 0; t < N; t++) if (sim.heatN[t]) { const d = 1 - (sim.heat[t] - mn) / (mx - mn || 1); g.fillStyle = `rgba(239,106,76,${(d * .5).toFixed(3)})`; g.fillRect((t % W) * TS, ((t / W) | 0) * TS, TS, TS); }
  }
  // conductos de ventilación (tenues, bajo el suelo)
  g.strokeStyle = "rgba(155,140,214,.16)"; g.lineWidth = 3; g.setLineDash([3, 7]); g.lineDashOffset = -view.t * 12; g.beginPath();
  for (const [a, b] of VENT_PAIR) if (a < b) { const A = cxy(a), B = cxy(b); g.moveTo(A.x, A.y); g.lineTo(B.x, B.y); }
  g.stroke(); g.setLineDash([]);

  for (const f of prints) {
    g.save(); g.translate(f.x, f.y); g.rotate(f.a); g.fillStyle = `rgba(160,200,200,${Math.min(.16, f.life * .04)})`;
    ell(g, 0, f.side * 3, 3, 1.6); g.fill(); g.restore();
  }
  drawExit(g, !e.cards.size, dt);
  const target = h.state === "SEARCH" ? h.search[0] : -1;
  for (const t of LOCKERS) drawLocker(g, t, p.hidden && pt === t, target === t);
  for (const t of VENTS) drawVent(g, t, h.burned.has(t), p.hidden && pt === t, e.tunneled && pt === t);
  for (const t of e.stuns) drawStunItem(g, t);
  for (const t of e.cards) drawTicket(g, t);
  if (GFX.noise && e.noise) { const n = cxy(e.noise.t); g.strokeStyle = `rgba(92,200,230,${(e.noise.life / 10 * .5).toFixed(2)})`; g.lineWidth = 1; g.setLineDash([4, 5]); g.beginPath(); g.arc(n.x, n.y, 5 * TS, 0, 7); g.stroke(); g.setLineDash([]); }
  if (!p.hidden) drawSurvivor(g, view.px, view.py, view.pa, view.walk);
  drawHunter(g, view.hx, view.hy, view.ha, view.hwalk, h.state);
  if (h.state === "SEARCH" && target >= 0) { const s = cxy(target); g.strokeStyle = "rgba(239,106,76,.45)"; g.lineWidth = 1; g.setLineDash([2, 5]); g.beginPath(); g.moveTo(view.hx, view.hy); g.lineTo(s.x, s.y); g.stroke(); g.setLineDash([]); }
  drawParts(g);

  // ----- iluminación -----
  const fa = view.pa, cone = h.state !== "STUNNED" ? visPoly(view.hx, view.hy, 6 * TS, view.ha - Math.PI / 4, view.ha + Math.PI / 4, 36) : null;
  if (GFX.light) {
    lg.globalCompositeOperation = "source-over"; lg.fillStyle = "rgba(2,6,8,.84)"; lg.fillRect(0, 0, W * TS, H * TS);
    lg.globalCompositeOperation = "destination-out";
    lg.drawImage(lampMask, 0, 0, W * TS, H * TS);
    for (const L of LAMPS) if (L.flicker) {
      const f = Math.sin(view.t * 23 + L.x) > -.2 && Math.random() > .04 ? .8 : .15;
      radialFill(lg, L.poly, L.x, L.y, 5.2 * TS, `rgba(0,0,0,${f})`, "rgba(0,0,0,0)");
    }
    const beam = visPoly(view.px, view.py, 7 * TS, fa - .5, fa + .5, 40);
    if (!p.hidden) radialFill(lg, beam, view.px, view.py, 7 * TS, "rgba(0,0,0,1)", "rgba(0,0,0,0)", true);
    const glow = (x, y, r, a) => { const gr = lg.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(0,0,0,${a})`); gr.addColorStop(1, "rgba(0,0,0,0)"); lg.fillStyle = gr; lg.fillRect(x - r, y - r, r * 2, r * 2); };
    glow(view.px, view.py, 2 * TS, p.hidden ? .5 : .95);
    glow(view.hx, view.hy, 1.1 * TS, .55);
    if (!e.cards.size) { const ex = cxy(EXIT); glow(ex.x, ex.y, 2.5 * TS, .9); }
    for (const t of e.cards) { const c = cxy(t); glow(c.x, c.y, .9 * TS, .75); }
    for (const t of e.stuns) { const c = cxy(t); glow(c.x, c.y, .7 * TS, .6); }
    if (cone && GFX.cone) radialFill(lg, cone, view.hx, view.hy, 6 * TS, "rgba(0,0,0,.45)", "rgba(0,0,0,0)", true);
    g.drawImage(lightLayer, 0, 0, W * TS, H * TS);
    // luz de color (suma)
    g.globalCompositeOperation = "lighter";
    g.globalAlpha = .9; g.drawImage(lampCool, 0, 0, W * TS, H * TS);
    if (chase) { g.globalAlpha = .35 + .35 * Math.sin(view.t * 9); g.drawImage(lampRed, 0, 0, W * TS, H * TS); }
    g.globalAlpha = 1;
    if (!p.hidden) radialFill(g, beam, view.px, view.py, 7 * TS, "rgba(255,230,170,.16)", "rgba(255,230,170,0)", true);
    for (const t of e.cards) { const c = cxy(t), gr = g.createRadialGradient(c.x, c.y, 0, c.x, c.y, 16); gr.addColorStop(0, "rgba(233,185,73,.35)"); gr.addColorStop(1, "rgba(233,185,73,0)"); g.fillStyle = gr; g.fillRect(c.x - 16, c.y - 16, 32, 32); }
    for (const m of motes) { g.fillStyle = "rgba(200,230,230,.05)"; g.fillRect(m.x, m.y, m.s, m.s); }
    g.globalCompositeOperation = "source-over";
  }
  if (cone && GFX.cone) {
    g.globalCompositeOperation = "lighter";
    radialFill(g, cone, view.hx, view.hy, 6 * TS, chase ? "rgba(255,70,40,.32)" : "rgba(255,90,60,.16)", "rgba(255,90,60,0)", true);
    g.globalCompositeOperation = "source-over";
  }
  g.drawImage(wallLayer, 0, 0, W * TS, H * TS);
  if (p.hidden) { // el jugador escondido: solo un reflejo del visor
    g.fillStyle = `rgba(127,224,247,${.5 + .3 * Math.sin(view.t * 3)})`; g.beginPath(); g.arc(view.px + 3, view.py - 2, 1.4, 0, 7); g.fill();
  }

  // ----- postproceso -----
  g.drawImage(vignette, 0, 0, W * TS, H * TS);
  if (chase) { g.globalAlpha = .35 + .25 * Math.sin(view.t * 9); g.drawImage(vignetteRed, 0, 0, W * TS, H * TS); g.globalAlpha = 1; }
  if (GFX.crt) { g.fillStyle = scanPat; g.fillRect(0, 0, W * TS, H * TS); }
  if (view.flash > .01) { g.fillStyle = `rgba(${view.flashCol},${view.flash})`; g.fillRect(0, 0, W * TS, H * TS); }
  if (view.banner) {
    const b = view.banner, a = Math.min(1, b.life / b.max * 3, (b.max - b.life) * 6);
    g.fillStyle = `rgba(4,8,10,${a * .55})`; g.fillRect(0, H * TS / 2 - 52, W * TS, 96);
    g.textAlign = "center"; g.font = "700 56px 'Chakra Petch', sans-serif";
    g.fillStyle = `rgba(${b.col},${a})`; g.shadowColor = `rgba(${b.col},${a})`; g.shadowBlur = 18;
    g.fillText(b.text, W * TS / 2, H * TS / 2 + 10); g.shadowBlur = 0;
    g.font = "500 15px 'IBM Plex Sans', sans-serif"; g.fillStyle = `rgba(217,230,227,${a * .85})`; g.fillText(b.sub, W * TS / 2, H * TS / 2 + 34);
  }
  g.restore();
}
