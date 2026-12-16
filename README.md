# Turbo Arena

Fútbol con coches propulsados por cohetes para el navegador, inspirado en las **mecánicas** del modo Soccar.
TypeScript estricto + Vite + Three.js (WebGL2) con una simulación física propia, determinista y separada del render.

> Juego original: no usa nombres, logos, modelos, texturas ni sonidos de Psyonix/Epic Games.
> Todos los assets se generan por código (ver `CREDITS.md`).

**Estado: Fase F5.** Menú principal, práctica libre y **partidas completas contra bots** en 1v1, 2v2 y 3v3
(Azul vs Naranja), con reglas Soccar (saque 3-2-1, reloj, goles con goleador y velocidad, prórroga con gol de
oro, demoliciones, puntuación), 3 niveles de bots, partida personalizada con mutadores, repetición de cada gol
con cámaras cinemáticas y pantalla de resultados. Con F5 se añaden: **3 temas de estadio** (día, noche, neón),
**bloom y reflejos**, gradas con **público** que reacciona a los goles, **efectos de partículas**, **audio
sintetizado** con WebAudio, y un **garaje** con 6 carrocerías y personalización.

> **Alcance del proyecto.** Quedan **fuera** (no se implementarán): pantalla de ajustes con reasignación de
> teclas, ajustes de cámara, mando (Gamepad) y táctil, y mini-tutorial. El teclado usa las teclas por defecto de
> `src/config/controls.ts`.

## Rendimiento (60 FPS en portátiles sin GPU dedicada)

El juego elige el nivel gráfico al arrancar según la GPU (`WEBGL_debug_renderer_info`) y un **gobernador de
rendimiento** reduce la resolución de render (hasta 0,5×) y, si hace falta, el nivel, para sostener 60 FPS; si
sobra rendimiento los vuelve a subir. No hay pantalla de ajustes: es automático.

| Nivel | Se usa en                      | Qué incluye                                                                                                   |
| ----- | ------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| Bajo  | GPU integrada, móvil, software | Sin post-proceso, sin sombras (manchas), materiales Lambert, sin público, ruedas fusionadas, resolución 0,85× |
| Medio | GPU integrada que va sobrada   | Bloom, sombras 1024 de pocos objetos (cada 2 frames), público                                                 |
| Alto  | GPU dedicada / Apple silicon   | MSAA ×4, bloom, sombras suaves 2048, reflejos, todo el detalle                                                |

Para forzarlo en pruebas: `?q=low|medium|high` (y `&adapt=0` desactiva el gobernador). Con `F3` se ve el nivel,
la escala, el tiempo de frame, las llamadas de dibujo y los triángulos.

Medidas (renderizado **por software**, el peor caso posible, 3v3, 960×540): alto 1,7 FPS → bajo 23 FPS; llamadas de
dibujo 158 → 35; la física cuesta ≈0,07 ms por tick y la basura generada por la simulación cae de 47 a 8,6 KB/tick.

## Menús y pantallas

- **Menú principal**: Jugar (formato, equipo, nivel de bots), Partida personalizada (todos los mutadores),
  Práctica libre, **Garaje**, **Audio** y Créditos. La última configuración se recuerda en `localStorage`.
- **Garaje**: vista previa 3D giratoria con cambios en vivo. Carrocería (Cometa, Dominador, Tablón, Estallido,
  Híbrido, Mercenario; cada una con su hitbox), colores primario y secundario, 5 estilos de ruedas, 5 estelas de
  turbo, 3 explosiones de gol, antena, calcomanía y nombre. Se guarda en `localStorage`.
- **Audio**: volumen general y efectos. El audio arranca tras la primera interacción. No hay música.
- **Pausa** (`Esc`, o automática al perder el foco): Continuar, Reiniciar partida, Abandonar.
- **Repetición**: tras cada gol y 2,5 s de juego libre se reproducen ≈7 s con tres planos (seguimiento del
  goleador, órbita sobre la pelota y cámara de línea de gol). `Espacio` o clic para saltarla.
- **Resultados**: ganador, marcador, serie, tablas por equipo con MVP y botones _Revancha / Siguiente
  partido_, _Cambiar modo_ y _Menú principal_ (`R` = revancha).
- **HUD**: marcador y reloj (en prórroga `+m:ss`), turbo circular con km/h, nombres sobre los coches, barras
  de turbo de compañeros, registro de eventos (demoliciones, paradas, asistencias), avisos de puntos,
  chat rápido (`1`–`4`) y marcador completo con `Tab`.

## Modos y configuración por URL

| URL                                   | Qué hace                                        |
| ------------------------------------- | ----------------------------------------------- |
| `/`                                   | Práctica libre (pelota y coche, `R` reinicia)   |
| `/?mode=match`                        | Partida 1v1 contra un bot Pro                   |
| `/?mode=match&format=3v3&bots=legend` | 3v3 (tus compañeros y rivales son bots Leyenda) |

Parámetros (todos opcionales, valores inválidos se ignoran):

| Parámetro    | Valores                                         | Por defecto |
| ------------ | ----------------------------------------------- | ----------- |
| `format`     | `1v1`, `2v2`, `3v3`                             | `1v1`       |
| `bots`       | `rookie` (Novato), `pro`, `legend` (Leyenda)    | `pro`       |
| `team`       | `blue`, `orange` (tu equipo)                    | `blue`      |
| `duration`   | `0` (ilimitada), `3`, `5`, `10`, `20` (minutos) | `5`         |
| `goals`      | goles máximos para ganar (0 = sin límite)       | `0`         |
| `overtime`   | `0` desactiva la prórroga                       | activa      |
| `series`     | `0`, `3`, `5`, `7` (al mejor de)                | `0`         |
| `speed`      | `normal`, `slow`, `fast` (velocidad de juego)   | `normal`    |
| `ballsize`   | `default`, `small`, `large`, `giant`            | `default`   |
| `bounce`     | `default`, `low`, `high`, `super`               | `default`   |
| `weight`     | `default`, `light`, `heavy`, `superLight`       | `default`   |
| `ballspeed`  | `default`, `slow`, `fast`, `super`              | `default`   |
| `boost`      | `normal`, `none`, `unlimited`, `recharge`       | `normal`    |
| `boostpower` | `1`, `1.5`, `2`, `10`                           | `1`         |
| `gravity`    | `low`, `normal`, `high`                         | `normal`    |
| `demo`       | `normal`, `off`, `friendly`, `contact`          | `normal`    |
| `respawn`    | segundos de reaparición tras demolición         | `3`         |
| `theme`      | `day`, `night`, `neon` (temas en F5)            | `day`       |

Ejemplo: `/?mode=match&format=2v2&bots=legend&ballsize=giant&gravity=low&series=3`.
Al terminar una partida, `R` = revancha (o siguiente partido de la serie).

## Instalación y ejecución

Requisitos: Node.js ≥ 18.

```bash
npm install
npm run dev        # servidor de desarrollo (Vite)
npm run build      # typecheck + build estático en dist/
npm run preview    # sirve dist/ en local
npm test           # tests de la simulación (Vitest)
npm run lint       # ESLint
npm run format     # Prettier
```

## Ajustes, controles y novedades

- **Ajustes** (menú principal y pausa): cámara (FOV, distancia, altura, ángulo, rigidez, giro, transición y
  sacudida) y controles. Se guardan en el navegador.
- **Esquemas de control**: _Teclado_ (WASD, reasignable tecla a tecla) y **67tetitasdani**: `W` acelera,
  `S` frena y marcha atrás, el ratón gira moviéndolo a izquierda/derecha (puntero bloqueado con un clic, movimiento relativo;
  el volante se recentra solo; sensibilidad ajustable; Esc libera el ratón y pausa), clic izquierdo = turbo, clic derecho = salto. `Q/E`, `Ctrl/Z`, `C`, `V` siguen igual.
- **Cámara de pelota** configurable (Ajustes → Cámara): siempre, con tecla (`C` mantenida; por defecto), automática o nunca.
- **Ayudas de flip** (Ajustes → Controles, para cualquier esquema): _flip recto_ (sin diagonales ni croqueta si pulsas
  adelante/atrás) y, en 67tetitasdani, _el ratón no decide la dirección del flip_ (lateral con Q/E).
- **Formato 4v4** (local y online) y **9 carrocerías**: se suman _Víbora_ (cuña baja), _Titán_ (camioneta
  alta con ruedas enormes) y _Burbuja_ (microcoche con cúpula).
- **Garaje** con pestañas (coche, pintura, calcomanías, ruedas, efectos), tarjetas de carrocería con
  estadísticas, botón aleatorio, luces propias y cámara orbital (arrastrar, rueda, vistas fijas, giro automático).
  **11 calcomanías** (rayas, lunares, cuadros, llamas, rayo, estrellas, flechas, competición, tigre, panal) con color propio.
- Porterías menos profundas (560 uu) y sin carcasa que invada el campo; césped con grano y bandas, viñeta suave.
- Tras un gol la pelota desaparece con la explosión y vuelve en el saque; el fondo de las porterías es opaco.
- Física: la pelota se integra en subpasos contra el estadio a alta velocidad (menos penetración en
  esquinas y rampas). Gráficos: faros/piloto con el color del equipo y halo de la pelota que crece con la velocidad.

## Multijugador online

Menú principal → **Jugar online**: conecta al servidor, elige partida rápida (1v1/2v2/3v3; los huecos
se rellenan con bots) o crea una sala privada y comparte el **código**. En el lobby se elige equipo y el
anfitrión ajusta formato, nivel de bots y duración; el ping se muestra en el HUD. Si se cae la conexión,
el cliente reintenta durante 60 s con su token y recupera su coche; si no vuelve, un bot lo sustituye.

```bash
npm run server            # desarrollo: servidor en :8080 (ws://localhost:8080/ws)
npm run dev               # cliente en :5173; en el menú online usa ws://localhost:8080/ws
```

Producción (un solo proceso sirve el cliente y los WebSockets):

```bash
npm run build && npm run build:server
STATIC_DIR=dist PORT=8080 npm run start:server
```

| Variable          | Por defecto    | Uso                                                      |
| ----------------- | -------------- | -------------------------------------------------------- |
| `PORT` / `HOST`   | 8080 / 0.0.0.0 | Dirección de escucha                                     |
| `STATIC_DIR`      | —              | Carpeta del cliente compilado (`dist`) a servir          |
| `ALLOWED_ORIGINS` | (todos)        | Lista separada por comas de orígenes WebSocket admitidos |
| `MAX_ROOMS`       | ver código     | Salas simultáneas máximas                                |
| `MAX_PER_IP`      | ver código     | Conexiones simultáneas por IP                            |

Despliegue: `Dockerfile` (imagen única), `fly.toml` (Fly.io), `render.yaml` (Render) o cualquier VPS con
`node server.mjs` detrás de un proxy TLS (`wss://`) que reenvíe `Upgrade`. Las partidas viven en memoria:
usa una sola instancia. Si el cliente está alojado en otro dominio (p. ej. un iframe), pásale
`VITE_SERVER_URL` al compilar o escribe la URL en el menú online, y añade ese origen a `ALLOWED_ORIGINS`.

## Despliegue

`npm run build` genera `dist/` con rutas **relativas** (`base: './'`): súbelo tal cual a GitHub Pages,
Netlify, Vercel o cualquier hosting estático (sin CDN ni dependencias externas en ejecución).

Para incrustarlo en tu web:

```html
<iframe
  src="https://tu-sitio.com/turbo-arena/"
  width="960"
  height="540"
  allow="fullscreen; gamepad"
  style="border:0"
></iframe>
```

El juego sólo captura el teclado cuando tiene el foco (clic dentro) y bloquea el scroll de flechas/espacio
únicamente entonces.

## Controles (F1)

| Acción                   | Teclado                                               |
| ------------------------ | ----------------------------------------------------- |
| Acelerar / frenar        | `W`/`S` o `↑`/`↓` (en el aire: morro abajo / arriba)  |
| Girar                    | `A`/`D` o `←`/`→` (en el aire: guiñada)               |
| Saltar                   | `Espacio` (mantener = más alto)                       |
| Doble salto / flip       | `Espacio` otra vez en el aire (+ dirección = flip 8D) |
| Turbo                    | `Shift` (mantener)                                    |
| Derrape                  | `Ctrl` o `Z` (en el aire + `A`/`D`: giro aéreo)       |
| Giro aéreo               | `Q` / `E`                                             |
| Cámara de pelota / coche | `C`                                                   |
| Mirar atrás              | `V` (mantener)                                        |
| Reiniciar                | `R`                                                   |
| Marcador completo        | `Tab` (mantener)                                      |
| Chat rápido              | `1` `2` `3` `4`                                       |
| Pausa                    | `Esc`                                                 |
| Depuración               | `F3` (hitboxes, contactos de ruedas, velocidad, FPS)  |

Las teclas están en `src/config/controls.ts`.

## Estructura del proyecto

```
src/
  config/   TODAS las constantes (física, estadio, pads, carrocerías, cámara, teclas)
  sim/      simulación determinista sin DOM ni Three.js (paso fijo 120 Hz)
    ai/            bots: predicción de pelota, control, roles/rotación, habilidades
    series.ts      serie al mejor de 3/5/7
    arena.ts       SDF analítico del estadio + detección de gol
    ball.ts        pelota (rebote, fricción → giro)
    car.ts         controlador del coche (suelo/paredes/techo, salto, flip, aire, turbo)
    collisions.ts  coche↔estadio, pelota↔coche (impulso extra), coche↔coche (SAT)
    pads.ts        34 pads de turbo
    match.ts       reglas: fases, reloj, goles, prórroga, puntuación, estadísticas
    world.ts       estado, paso, eventos, snapshots (serializable)
    input.ts       CarInput: la única estructura de entrada
  render/   Three.js: estadio, gradas y público, coches, pelota, pads, partículas/efectos, post-proceso,
            cámaras (juego y cinemáticas), garaje
  input/    teclado (dirección con rampa; gas y ejes aéreos digitales)
  audio/    motor de audio WebAudio sintetizado + funciones puras (dsp.ts)
  storage/  garaje y audio en localStorage (con saneado de datos)
  core/     bucle de paso fijo con acumulador + render interpolado
  replay/   grabador circular de estados + reproductor interpolado (sin DOM)
  ui/       HUD, menús y pantallas en HTML/CSS
  game.ts   controlador: estados menú/jugando/pausa, partidas, repeticiones
tests/      Vitest sobre la simulación
docs/       arquitectura y decisiones
```

## Ajustar la sensación de juego

Todo está en `src/config/physics.ts`, con comentarios. Los más influyentes:

- `CAR.engineAccel`, `CAR.steerCurvature`, `CAR.lateralGrip`, `CAR.lateralGripHandbrake`: conducción y derrape.
- `CAR.jump.*`: impulso, empuje mantenido, ventana de flip (1,25 s), impulso y giro del flip.
- `CAR.air.*`: aceleraciones angulares y amortiguación del control aéreo.
- `CAR.hit.*`: restitución, fricción y curva del impulso extra de golpeo ("pop").
- `BALL.*`: restitución, fricción, resistencia del aire, velocidad máxima.
- `src/config/camera.ts`: FOV 110, distancia 270, altura 100, ángulo −3°, rigidez 0,45, giro 4,7, transición 1,2.

Tras cambiar constantes, `npm test` verifica que nada básico se rompe.

## Plan de fases

| Fase | Contenido                                                                          | Estado    |
| ---- | ---------------------------------------------------------------------------------- | --------- |
| F0   | Esqueleto Vite+TS+Three, bucle de paso fijo, config, entrada, modo debug           | ✅        |
| F1   | Estadio + pelota + coche (suelo, saltos, flips, aire, turbo, paredes/techo), pads  | ✅        |
| F2   | Reglas Soccar (saque, goles, reloj, prórroga, reset de pads, demoliciones, puntos) | pendiente |
| F3   | 1v1/2v2/3v3 con bots (3 niveles), equipos y partida personalizada                  | pendiente |
| F4   | Cámara completa, HUD, menús, ajustes, mando y táctil, repeticiones y resultados    | pendiente |
| F5   | Pulido gráfico, efectos, audio, garaje, temas                                      | pendiente |
| F6   | Pantalla dividida, PWA, optimización y QA                                          | pendiente |
| F7   | Multijugador online (opcional)                                                     | pendiente |

## Supuestos y problemas conocidos

Ver `docs/ARCHITECTURE.md` (sección "Supuestos") y la lista de problemas conocidos al final de ese documento.

## Ayudas visuales

Ajustes → **Ayudas** (todas activas por defecto, se guardan en el navegador): flecha a la pelota cuando no está en pantalla, flecha al pad de turbo más cercano (con poco turbo), línea de trayectoria prevista de la pelota, marcador de aterrizaje del coche en el aire y ayuda de controles más duradera. La lógica pura está en `src/render/aidsMath.ts` y el dibujado en `src/ui/aids.ts`; la trayectoria es una estimación visual (ignora coches y curvas de rampas).

## Modo fácil y menú de pausa

- **Dificultad Fácil** (Jugar → Dificultad): bots novatos, pelota más grande y que bota poco, y activa el modo fácil de conducción. Es una configuración de esa partida: no cambia tus ajustes de partida personalizada.
- **Modo fácil de conducción** (Ajustes → Ayudas, o desde la pausa): dirección más suave a gran velocidad (hasta la mitad a ≥ 2000 uu/s) y enderezado automático en el aire cuando no tocas los controles aéreos (lejos de paredes y techo). Lógica en `src/input/easyAssist.ts`; actúa sobre la entrada del jugador, así que también vale online.
- **Pausa** (Esc, o al perder el foco): marcador y tiempo, interruptor del modo fácil, ajustes, reinicio y abandono con confirmación. Online la partida sigue en marcha durante la pausa.

## Red (ping) y gráficos

- **Interpolación adaptativa**: el retardo con el que se dibujan los coches remotos pasa de 80 ms a un máximo de 250 ms según el jitter medido de los snapshots (sube rápido, baja despacio), así una conexión irregular se ve fluida en lugar de a tirones. El servidor admite hasta 12 entradas en cola (antes 8) para absorber ráfagas de paquetes sin descartar entradas del jugador.
- **Indicador de conexión**: muestra ping y jitter (`85 ms ±12`), con color según la calidad combinada y aviso de «conexión inestable».
- **Gráficos**: nivel medio con suavizado de bordes FXAA, y Ajustes → Gráficos para elegir Auto / Bajo / Medio / Alto (fijado, sólo se ajusta la resolución para sostener los FPS).
