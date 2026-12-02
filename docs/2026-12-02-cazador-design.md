# "El Cazador" — juego con IA por aprendizaje por refuerzo

## Context
El usuario quiere un videojuego simple donde una IA aprenda todo por aprendizaje por refuerzo, desplegado de la forma más simple y útil. Eligió una mecánica de acecho (inspirada en el concepto de IA de Alien: Isolation, pero **original**: sin nombre, criatura, estética ni mapas de ese juego). Vista cenital tipo mapa, dos IA visibles:
- **Cazador**: ya "entrenado" = máquina de estados con reglas (no aprende).
- **Superviviente**: aprende con Q-learning tabular a recoger 3 tarjetas y escapar, escondiéndose y usando aturdidores.

Decisiones del usuario: meta = **3 tarjetas + salida**; mejoras = **cazador revisa escondites, ruido al correr, 2 aturdidores, mapa de calor del peligro**. Despliegue = mi elección → **un solo HTML + JS publicado como Artifact (link privado compartible)**, también abre offline con doble clic.

## Archivo
- `C:\Users\PC\Documents\Videojuego x Refuerzo\index.html` — todo en un archivo (Canvas 2D, sin dependencias).
- Diseño corto en `docs/2026-12-02-cazador-design.md` (copia de este plan).

## Mundo (cuadrícula, basado en ticks)
- Mapa fijo 20×15: paredes, salas, pasillos; 6 escondites (taquillas), 2 aturdidores recogibles, 3 tarjetas, 1 salida (se abre con 3 tarjetas).
- Superviviente: caminar = 1 casilla cada 2 ticks, silencioso; correr = 1 casilla/tick, genera ruido radio 5.
- Episodio termina: escapa / atrapado / límite 1500 ticks.

## Cazador (FSM)
`PATRULLA` (waypoints) → `INVESTIGA` (va al último ruido) → `PERSIGUE` (te ve: cono 90°, alcance 6, línea de visión sin paredes) → `BUSCA` (al perderte, revisa escondites cercanos al último punto visto; **si te vio entrar a un escondite, va a ese y te atrapa**) → vuelve a `PATRULLA`. `ATURDIDO` 5 s (≈50 ticks) si recibe aturdidor. Movimiento por BFS en la cuadrícula. Te atrapa si está en tu casilla (o adyacente y no estás escondido).

## Superviviente (Q-learning tabular)
- **Estado** (≈5k estados, clave string en `Map`): dirección al cazador (8) × distancia (4 tramos) × ¿me ve? (2) × ¿estoy escondido? (2) × primer paso BFS hacia objetivo actual — tarjeta más cercana o salida (4) × primer paso BFS a escondite más cercano (5, incl. "aquí") × ¿tengo aturdidor? (2).
- **Acciones (11)**: caminar ×4, correr ×4, quieto, esconderse/salir (solo en taquilla), usar aturdidor (cazador a ≤2 casillas).
- **Recompensas**: +10 tarjeta, +50 escapar, −50 atrapado, −10 tiempo agotado, −0.01 por tick.
- α=0.1, γ=0.95, ε de 1.0 → 0.05 con decaimiento por episodio.

## Interfaz
- Canvas del mapa: cono de visión del cazador, círculo de ruido, estado del cazador en texto, **mapa de calor** (por casilla: promedio móvil del max-Q de los estados visitados ahí; rojo = peligro aprendido).
- Controles: Entrenar / Pausa / Ver jugar (ε=0), velocidad x1 · x10 · x100 · máx (sin dibujar), Reiniciar IA, toggles cono/ruido/calor.
- Gráfica (canvas propio): tasa de escape (media móvil 50 ep.) y ticks sobrevividos por episodio; contador de episodios, ε, tamaño de tabla Q.
- Colores con tokens `:root` + modo oscuro; usable en móvil.

## Pasos
1. `Artifact quickstart` (intent "other") para el contrato de página.
2. Escribir `index.html`: mapa+BFS → cazador FSM → entorno `reset/step` → agente Q → render → UI/gráfica.
3. Autoprueba con `?test` (asserts en consola): BFS encuentra ruta; actualización Q cambia el valor esperado; cazador atrapa a un superviviente visible e inmóvil; cazador revisa el escondite donde vio entrar.
4. Publicar con `Artifact` (icon "game") y dar el link.

## Verificación
- Abrir con playwright-cli: `index.html?test` → todos los asserts OK.
- Entrenar a velocidad máx ~2 min: tasa de escape sube claramente desde ~0 %; en "Ver jugar" el superviviente se esconde cuando el cazador se acerca y recoge tarjetas.
- Si no aprende: skill systematic-debugging (revisar recompensas/estado) antes de tocar parámetros.

## Fuera de alcance
Cazador que aprende, sonido, sprites/arte, guardar la tabla Q, versión Python, mapas aleatorios.
