# El Cazador — juego de aprendizaje por refuerzo

Un superviviente aprende desde cero, con **Q-learning tabular**, a recoger tickets y escapar de una nave mientras un cazador con reglas fijas lo busca. Se esconde en taquillas, usa ventilaciones como túneles y aturde al cazador.

**Jugar:** https://andreleyends.github.io/el-cazador-aprendizaje-por-refuerzo/

## Cómo funciona
- **Cazador (`hunterTick`, `moveHunter`)**: máquina de estados — patrulla, investiga ruidos, persigue, busca en escondites, recuerda las ventilaciones donde te perdió.
- **Superviviente (`obs`, `act`, `learn`, `simStep`)**: Q-learning, `Q ← Q + α(r + γ·maxQ' − Q)` con α=0.1, γ=0.95 y exploración ε decreciente.
- Recompensas: +10 por ticket, +50 por escapar, −50 si lo atrapan, −10 si se acaba el tiempo.

Todo está en `index.html` (sin dependencias). Abre `index.html?test` para ver las pruebas automáticas.
