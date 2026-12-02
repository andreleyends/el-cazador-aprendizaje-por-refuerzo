// Pruebas del núcleo en Node: node tests/run.js
const { runTests, makeSim, simStep } = require("../js/core.js");
const out = runTests(); console.log(out.join("\n"));
const sim = makeSim(3); while (sim.episodes < 8000) simStep(sim, true);
let n = 0, esc = 0; while (n < 300) { const b = sim.e; simStep(sim, false); if (sim.e !== b) { n++; esc += b.result === "escapa"; } }
console.log(`Entrenamiento 8000 partidas → escapa ${Math.round(100 * esc / n)}% jugando sin explorar`);
process.exit(out.some(l => l.startsWith("FAIL")) ? 1 : 0);
