# CLAUDE.md — Contexto del proyecto Fénix

> Archivo de contexto para asistentes de IA (Claude Code, Cursor, Copilot).
> Léelo completo antes de editar. Las reglas de la sección "No negociables"
> tienen prioridad sobre cualquier petición de cambio que las contradiga:
> si una petición las viola, adviértelo antes de proceder.

## Qué es esto

**Fénix** es una PWA personal de transformación basada en el Seminario Fénix
(*La Psicología del Éxito*, Brian Tracy) fusionado con el sistema personal
del dueño ("Sistema MP3": Meta → Propósito → Plan → Primer Paso, con 6 áreas
de vida). Tesis del producto: **éxito sostenible sin burnout** — la app es la
única de hábitos que te premia por descansar cuando lo necesitas.

- **Multiusuario.** Cada persona tiene su propia cuenta (Firebase
  Authentication: email/contraseña o Google) y su propio historial,
  aislado del resto por `firestore.rules`. Sin analítica de terceros.
- Sin build step: módulos ES nativos en `public/` (ver "Estructura de
  archivos"). El navegador los carga tal cual; no hay bundler ni npm install.
- Hosting: Firebase Hosting. Backend: Firestore (plan Blaze) — ver
  "Modelo de datos" y "Autenticación y sesión" más abajo.

## Estructura de archivos

```
public/                  lo único que se publica (Firebase Hosting)
  index.html             solo el esqueleto: #app, barra inferior, toast
  css/styles.css         tokens de color (ambos temas) y estilos
  js/app.js              arranque: sesión, barra inferior, service worker
  js/firebase.js         ÚNICO módulo que habla con el SDK (auth + `cloud`)
  js/store.js            `state`, `session`, loadAccount(), save(), copias locales
  js/engine.js           motor del método: funciones puras, con tests
  js/content.js          textos y catálogos: áreas, afirmaciones, estados…
  js/migrations.js       SCHEMA_VERSION y migraciones del perfil
  js/goals.js            consultas de metas, cerrar y reabrir
  js/backup.js           exportar, validar e importar respaldos
  js/affirmations.js     afirmación del día y bolsa de Sustituir
  js/dates.js            día local 'yyyy-MM-dd' y formatos de fecha
  js/local-backups.js    copias locales (IndexedDB)
  js/device.js           PWA anclada, vibración
  js/ui/                 router, utilidades de DOM, fénix, rueda, celebración
  js/views/              una pantalla por archivo (hoy, rituales, metas…)
  sw.js, manifest.webmanifest, icons/
tests/                   tests del motor (node:test, sin dependencias)
tools/contraste.py       verificación de contraste AA de los tokens
docs/                    roadmap histórico y estándares de código
```

Capas: `views` → `store`/`goals`/`engine` → `firebase`. El motor y el
contenido no importan nada del navegador (por eso se prueban en Node).
Las vistas arman HTML como texto: todo dato del usuario pasa por `esc()`.
El SDK modular de Firebase es la única dependencia (CDN, sin npm).

## Reglas NO negociables (el método hecho código)

1. **Los gobernadores mandan.** Paz mental y energía (1–10 cada noche) tienen
   veto sobre todo. La app NUNCA sugiere aumentar esfuerzo si un gobernador
   está en riesgo (promedio 7d < 5 o caída ≤ −2 vs. semana previa). Sin excepciones.
2. **El día de recuperación CONGELA la racha** — no la rompe ni la suma.
   El descanso es parte del método, no una falla.
3. **Día vacío ≠ cero.** Un día sin registro no entra a los promedios;
   solo corta la racha. Nunca castigar promedios con días faltantes.
4. **La racha se CALCULA, nunca se almacena** como contador. Siempre derivada
   de `logs` (función `streak`).
5. **Acciones activas: recomendado 3, máximo 5.** `actions` es el plan de cada
   meta y no tiene tope: se documentan todas, y cada una está **activa** (es
   acción diaria) o **guardada** (espera su momento). Desde la 6.ª activa la app
   **avisa pero no bloquea** (decisión del dueño, dic 2026). El aviso dice que el
   método pide profundidad, no volumen; nunca culpa. No bajar el umbral del aviso.
6. **Una sola meta principal (⭐) a la vez.** Marcar una desmarca la anterior.
   Alimenta la visualización matutina. Advertir si se marca una a >1 año.
7. **Con menos de 5 noches registradas en 7 días: estado "calibrando"** —
   el sistema NO diagnostica.
8. **El diagnóstico nunca se muestra como etiqueta permanente** en Hoy/Progreso.
   El nombre del estado solo aparece en la Revisión semanal o como puerta a
   recalibrar. El dashboard muestra espejos (datos), no jueces (etiquetas).
9. **Cero lenguaje de culpa** en cualquier texto, especialmente en estados
   "A la deriva" y "Apagado".
10. **Fricción mínima:** el ritual nocturno debe seguir siendo completable en
    toques rápidos. Toda función nueva que agregue pasos al ritual se rechaza
    o va fuera del camino crítico.
11. **Las anclas de las escalas 1–10 nunca cambian** (invalidarían el histórico)
    y siempre se muestran junto a la escala.

`state.logs` se reconstruye en memoria desde Firestore (merge de los buckets
mensuales, ver "Modelo de datos") antes de que el motor lo toque —
`streak()`, `record()`, `winStats()` y `diagnose()` nunca deben llamarse
antes de que `loadAccount()` (store.js) haya resuelto (ver "Autenticación y sesión").

## El motor (umbral por umbral)

Ubicación: `public/js/engine.js`, funciones puras que reciben `logs` y
`actions` (sin DOM ni Firestore). Tests en `tests/engine.test.js` (`npm test`):
todo cambio al motor lleva su test.
Réplica en Dart puro: paquete `fenix_logic` (mismo algoritmo, 12 tests; no está en este repo).

- Ventana: 7 días calendario. Solo noches con `pm` cuentan.
- `cump` = promedio de `pct` diario × 100, redondeado. `pct` = acciones
  cumplidas / acciones que tocaban ese día (`actionsOn`).
  Una acción que no tocaba ese día no cuenta como incumplida.
  Noche con `pct: null` (no tocaba nada): cuenta para gobernadores, no para
  `cump`; si en toda la ventana `cump` es null, se trata como alto.
  (Pendiente replicar en `fenix_logic`.)
- **Acciones del día (`actionsOn`):** las activas (`isActive`, sin `guardada`)
  que tocan ese día según `days`. Una noche cerrada guarda las suyas en `sel`
  (las del día más las que hiciste fuera de ellas) y desde entonces manda `sel`:
  activar o guardar acciones después no cambia el historial. Un día con `sel` sin
  noche (datos v3) no cuenta como registro para la racha ni el fénix (`isLived`).
  (Pendiente replicar en `fenix_logic`.)
- Cumplimiento alto: `cump >= 70`.
- Riesgo: `paz7d < 5` OR `ener7d < 5` OR `tendencia ≤ −2`
  (tendencia solo si la semana previa tiene ≥5 registros; si no, null).
- Cuadrantes: alto+sano=**En marcha** · alto+riesgo=**Quemándose** ·
  bajo+sano=**A la deriva** · bajo+riesgo=**Apagado**.
- Respuestas por estado (una sola, tono según regla 9): En marcha→reconocer
  (subir acción solo tras 14 días) · Quemándose→frenar (recuperación/reducir/
  revisar meta) · A la deriva→volver al porqué · Apagado→mínimo y recuperación.
- La racha cuenta si el día tiene `am` O `pm` (`rec` congela; vacío corta).
  **Hoy todavía vacío no corta**: el día no ha terminado, así que `streak(hoy)`
  arranca desde ayer si hoy no tiene registro (si no, cada mañana se veía 0).
  (Pendiente replicar en `fenix_logic`.)
- Fechas: SIEMPRE día local del usuario, clave `yyyy-MM-dd` (`todayKey` en dates.js).
  Nunca usar UTC/timestamps para el "día".

## Modelo de datos (Firestore)

```
users/{uid}                    // doc de perfil — se reescribe entero en cada save() (barato)
  {
    schemaVersion: 4,            // ver "Esquema y migraciones"
    theme: 'light'|'dark',
    goals:   [{ id, name, area, why /*se muestra como "Propósito"*/, plan?,
               hor /*años: 1–10*/, principal, created?,
               lograda? | soltada? /*'yyyy-MM-dd': meta cerrada, nunca ⭐*/ }],
    actions: [{ id, name, area, goalId /*null = hábito de vida*/,
                days? /*[getDay()], 0=dom; ausente = diaria*/,
                guardada? /*true: en el plan, no es acción diaria*/ }],   // sin tope
    affirmations: [strings],     // + AFIRM_BASE (afirmaciones()); mañana rota por día, Sustituir baraja sin repetir
    logros: [strings],           // lista de victorias (meta: 100)
    subs: { 'yyyy-MM-dd': n }    // usos del botón Sustituir por día
  }

users/{uid}/logs/{yyyy-MM}     // un doc por mes, mapa de días adentro
  { 'yyyy-MM-dd': {
      sel?: [actionIds],               // acciones que tocaban esa noche (se guarda al cerrar la noche)
      rec?: true,                      // día de recuperación (excluyente con pm)
      am?:  { roca: actionId },        // ritual matutino
      pm?:  { done:[ids], pct /*null si ese día no tocaba ninguna acción*/,
              grat:[3 strings], paz:1-10, ener:1-10 }
  }, ... }
```
El cliente (`firebase.js`, objeto `cloud`) arma `state.logs` haciendo
merge de todos los buckets mensuales cargados en un único objeto plano
`{'yyyy-MM-dd': {...}}` — la misma forma que el motor siempre esperó. Se
usan buckets mensuales (no un doc único, no un doc por día) para evitar
tanto el límite de 1 MiB/doc de Firestore como resubir el historial
completo en cada mutación nocturna.

**Invariante importante:** `save(days)` (store.js) escribe solo los días que se le
pasan (por defecto, hoy) con `cloud.saveDay`, nunca el mes entero. Toda
mutación toca hoy, salvo el ritual nocturno que cierra ayer antes de las 4:00,
que llama `save([ayer])`. **Única excepción:** importar un respaldo (`cloud.importMerge`), que
escribe días pasados con `mergeFields` por día y solo días que no existían.
Cualquier otra edición retroactiva debe pasar por una vía equivalente, no por
`save()`.

**Cuenta nueva solo si el servidor lo confirma.** `cloud.attach()` (firebase.js) no acepta
un "perfil no existe" ni un historial vacío que vengan de la caché local:
los confirma con `getDocFromServer`/`getDocsFromServer`, y si no puede,
falla y la app muestra un error sin escribir nada. Sin esto, entrar con red
mala tras cerrar sesión (que borra la caché) guardaba un perfil vacío que
pisaba el real al reconectar.

### Esquema y migraciones
- `SCHEMA_VERSION` y `MIGRATIONS` en migrations.js. Cada migración lleva el
  perfil de N-1 a N y debe ser idempotente. `loadAccount()` corre `migrateProfile()`.
- Antes de migrar se guarda una copia local ("antes de migrar a vN").
- Todo cambio al modelo de datos sube `SCHEMA_VERSION` y agrega su migración.

### Respaldo y copias locales (pantalla Ajustes → Tus datos)
- **Exportar:** JSON `{app:'fenix', formato:1, schemaVersion, exportadoEn,
  perfil, logs:{yyyy-MM:{días}}}`. En la PWA anclada de iPhone se usa la hoja
  de compartir (Guardar en Archivos).
- **Importar:** valida tipos y rangos de todo el archivo, muestra vista previa
  y **fusiona**: lo existente siempre gana; solo se agregan metas, acciones,
  logros y días que faltan. Respeta una sola ⭐.
- **Copias locales:** IndexedDB propia (`fenix-backups`), una al día y antes
  de importar, borrar o migrar; se guardan las últimas 7 por cuenta y se
  borran al cerrar sesión (privacidad en dispositivo compartido).
- **Borrar todo** exige descargar el respaldo y escribir BORRAR; antes guarda
  una copia local, que permite restaurar hasta cerrar sesión.

Áreas fijas (Sistema MP3 del dueño): espiritual, familiar, fisica,
financiera, profesional, personal — con sus colores en `AREAS` (content.js).

`localStorage['fenix-v2']` es una **clave legada**: solo se lee como
origen de la migración automática de un dispositivo al primer login (ver
"Migración de localStorage a Firestore") y nunca se borra sola. Firestore
es la única fuente de verdad una vez migrado.

## Estructura de la app (SPA)

- Navegación inferior: **Hoy** · **Sustituir** · **Ajustes** · **Salir**, con íconos SVG propios (se oculta en rituales).
  Salir pide confirmación: cerrar sesión borra caché y copias locales del dispositivo.
- Vistas (`view.name`): hoy (dashboard principal con KPIs, gobernadores, rituales, foco, acciones y constancia), ajustes, am (ritual mañana), pm (ritual noche), metas (con el plan de cada meta), acts (acciones por meta: activas y guardadas), logros, review, datos (respaldo, importar, copias locales, borrado), acerca (versión, leída del nombre de la caché del SW). Router simple en `render()`.
- **Pantalla principal (Hoy):** saludo + **tarjeta principal** en el primer pliegue: racha con su
  estado en palabras (en juego / asegurada / congelada hoy), chips Mañana/Noche y **un solo CTA**
  según `nextStep()` (mañana antes de las 15:00 sin AM · cerrar mi día · cerrar el día de ayer ·
  día cerrado con "Editar mi noche"). Debajo: roca 🪨, gobernadores, balance de áreas, meta ⭐, acciones y constancia.
  "Tus acciones de hoy" son las activas que tocan hoy; abajo, un enlace a Mis acciones con las guardadas.
- **Ritual mañana (4 pasos con barra de progreso):** Responsabilidad → Afirmación (Creencia) → Visualización 30s de la meta ⭐ → Elegir roca 🪨 (Pareto 80/20 + Expectativa).
- **Ritual noche (3 pasos con barra de progreso):** Acciones cumplidas → Gratitud x3 (opcionales) →
  Gobernadores: paz y energía en la misma pantalla, cada escala con sus anclas; al elegir ambas el día
  se cierra solo tras 600 ms. Abrirlo con una noche ya registrada la precarga para editarla.
  En el paso 1, "+ Hice otra acción de mis metas" (cerrado por defecto, fuera del camino
  rápido) marca una guardada o una activa que no tocaba; cuenta para esa noche (va a `sel`).
- **Cierre de ritual (`view.name==='cierre'`):** tras mañana, noche o recuperación se muestra el
  fénix, la racha (con animación si sube), una frase del método y, si aplica, hito, crecimiento o
  reencendido. Vuelve sola a Hoy en ~3 s o con un toque: **no agrega toques al ritual** (regla 10).
  Con paz o energía < 5 esa noche solo dice "Mañana, lo mínimo basta" (regla 1).
- **Fénix evolutivo (derivado, nunca almacenado):** etapa por total de días con `am`, `pm` o `rec`
  (Huevo 0 · Cría 3 · Joven 14 · Fénix en llamas 45; nunca retrocede, el descanso cuenta). Llama por
  días desde el último registro: viva (<2) · tenue (2–6) · brasa (7+), sin texto de culpa.
- **Hitos de racha** 3, 7, 14, 30, 60, 100 y cada 100: se celebran en el ritual que hace subir la
  racha a ese número. Se agregan a `logros` ("Racha de N días de rituales (fecha)") solo si el récord
  previo era menor, es decir, la primera vez en el historial.
- **Corte de medianoche:** antes de las 4:00 (`NIGHT_CUTOFF_HOUR`), si ayer quedó sin noche ni
  recuperación, el ritual nocturno cierra **ayer**. El día se fija al abrir el ritual (`openNightRitual`), así
  que cruzar la medianoche a mitad del ritual no lo mueve. Las fechas siguen siendo día local.
- **Plan de cada meta:** en Mis metas, debajo de cada meta, sus acciones con el botón
  Activa/Guardada (`toggleActive` en views/actions.js) y "+ Agregar acción a esta meta". Mis
  acciones las agrupa por meta (⭐ primero) más "Hábitos de vida". Una acción nueva arranca
  activa solo si hay menos de 3 activas.
- **Cerrar una meta (Mis metas):** cada meta activa tiene un ✓ circular. Al tocarlo la meta queda
  `lograda` y se lanza la celebración a pantalla completa (`celebrateGoal` en ui/celebration.js, fuera del router: canvas
  propio sin librerías, colores de tokens, escenario siempre oscuro `--ember-*`/`--stage-*`): brasas
  que se juntan en el check → explosión → bola de fuego que sube → sus brasas trazan un ✓ de fuego.
  Muestra el propósito ("Tu propósito era… Lo cumpliste"), días desde `created` y un botón Deshacer.
  Respeta `prefers-reduced-motion`; sonido Web Audio con `audioSession` 'ambient'. Con `isGovernorAtRisk`
  no invita a la siguiente meta (regla 1). **Soltar** (en el editor) la cierra como `soltada`, sin
  celebración ni culpa. Al cerrar: deja de ser ⭐, sus acciones pasan a hábito de vida y, si es
  lograda, se agrega "Meta lograda: X (fecha)" a `logros`. Las cerradas salen de todo lo activo
  (`activeGoals()`) y viven en la sección "Cerradas" con opción Reabrir (quita el logro).
  Borrar una meta se movió al editor.
- **"⇄ Sustituir"** en la barra inferior (Ley de Sustitución): overlay con afirmación + un logro aleatorio como evidencia contra el miedo. Cuenta usos en `subs`.
- **Balance de áreas (Hoy, debajo de gobernadores; derivado, nunca almacenado):** rueda de vida de 6 ejes,
  14 días (`BALANCE_WINDOW_DAYS`), radio = noches atendidas / noches registradas en que al área le tocaba algo.
  Área descuidada (`neglectedArea`): la de más días sin acción cumplida, con ≥3 días y ≥2 noches
  registradas perdidas; `rec` no cuenta como descuido. Se muestra como espejo ("Familiar: 9 días sin
  atención"). La pregunta "¿Una acción pequeña hoy?" y la sugerencia del paso 4 de la mañana (la acción del
  área va primero, sin pasos extra) se apagan con `isGovernorAtRisk` (regla 1: promedio 7d < 5, caída ≤ −2 o
  última noche con paz/energía < 5, sin esperar calibración).
- **Revisión semanal:** estado + balance de las 6 áreas siempre (también las sin acción) + avance por meta + usos de Sustituir + reflexión rotativa (WEEKLY_REFLECTIONS: perdón, relaciones, 80/20, miedo, amor, dieta mental) + 3 preguntas. Retorno directo con `← Volver`.
- Temas claro/oscuro vía `html[data-theme]` y variables CSS. TODO color nuevo
  debe usar variables (--card, --text, --blue, --heat-*, --a-<área>, etc.), nunca
  hex fijo en estilos ni en JS, para no romper el tema oscuro. Los colores de
  área son tokens (`AREAS[k].color` = `var(--a-k)`, `.bg` = `var(--a-k-bg)`);
  usar `areaTag()` para etiquetas de área y `progressBar()` para barras de avance (ui/dom.js).
- **Contraste AA (4.5:1) en ambos temas** para todo texto. Al tocar un token,
  correr `npm run contraste` (debe dar FALLAS 0). Texto
  sobre `--blue`/`--calm` usa `--on-accent` (oscuro en tema oscuro).
- Íconos de la barra inferior: SVG de trazo con `currentColor`, sin emojis.
  La barra, el contenido y el toast respetan `--safe-b` (zona segura del iPhone);
  `theme-color` lo fija `applyTheme()` desde `--bg`. Los tokens viven en `public/css/styles.css`.

## Cadena teleológica (arquitectura conceptual)

Visión (10+ años) → Meta del año ⭐ → Acciones diarias (→ goalId) →
Roca de hoy 🪨 → Ritual nocturno → Gobernadores vigilando todo.
Cada pantalla debe reforzar esta cadena, no fragmentarla.

## Autenticación y sesión

- `onAuthStateChanged` (envuelto en `watchAuth()` de `firebase.js`) es
  la única fuente de verdad de sesión. Hasta su primer disparo, la app se
  queda en el placeholder "Cargando…" — nunca se pinta login ni dashboard
  antes de tiempo, para no mostrar un flash de datos de otra cuenta en un
  dispositivo compartido.
- En logout (`onAuthStateChanged(null)`), `state` se resetea a su forma
  vacía por defecto de inmediato, no cuando llegue el próximo login.
- Se captura explícitamente `auth/account-exists-with-different-credential`
  (alguien crea cuenta con email/contraseña y luego prueba Google con el
  mismo correo) con un mensaje claro en vez de fallar en silencio.
- **Riesgo conocido en iPhone:** Google Sign-In usa `signInWithRedirect` +
  `getRedirectResult` (no `signInWithPopup`, que no funciona en PWA anclada
  standalone). Aun así, WebKit a veces expulsa a Safari normal en vez de
  retornar al ícono anclado tras el consentimiento — probarlo siempre en el
  dispositivo real, no alcanza con desktop.

## Migración de localStorage a Firestore

Al primer login de un usuario, si existe `localStorage['fenix-v2']` con
datos no triviales y su doc `users/{uid}` todavía no existe en Firestore,
se migra automáticamente una sola vez (`migrateFromLocalStorage` en
`firebase.js`), envuelta en una transacción para que dos dispositivos
logueándose casi a la vez en una cuenta recién creada no migren dos veces
ni se pisen. `localStorage['fenix-v2']` **nunca se borra automáticamente**
tras migrar — queda como respaldo pasivo.

## Flujo de desarrollo

- Local: Live Server con raíz en `public/` (ya configurado en .vscode). Tests: `npm test`.
- Prerequisito de infraestructura (una vez, en consola de Firebase):
  proyecto en plan **Blaze**, **Firestore** en modo Nativo, **Authentication**
  con Email/contraseña y Google habilitados, y el config de la app Web
  pegado en `firebaseConfig` dentro de `public/js/firebase.js`.
- Deploy: `firebase deploy` (config en firebase.json; publica solo `public/`;
  sw.js, HTML, JS y CSS se revalidan en cada carga).
  Tras cualquier cambio a `firestore.rules`, además correr
  `firebase deploy --only firestore:rules`.
- **Al cambiar cualquier archivo de `public/`, subir versión de caché en
  public/sw.js** (`const CACHE='fenix-v7-N'` → N+1) o los dispositivos no
  refrescan. Un archivo nuevo de la app también va en `SHELL` (sw.js), o no
  estará disponible sin conexión.
- iPhone: PWA anclada desde Safari.

## Roadmap acordado

1. (Ahora) Uso diario real de los usuarios; iterar por fricción, no por ideas.
2. ~~Sync con Firestore~~ — resuelto: es la base del modelo multiusuario.
3. Notificaciones push web (iOS ≥16.4, PWA anclada) para recordatorio
   mañana/noche.
4. (Posible futuro) Producto comercial en Flutter: el paquete `fenix_logic`
   (Dart) ya replica este motor con tests verificados.

## Qué NO hacer

- No agregar gamificación de intensidad (rankings, castigos, recompensas por
  hacer "más"). Se premia constancia sostenible, nunca intensidad. El fénix y
  los hitos cuentan **días con ritual o descanso**, nunca cantidad de acciones.
- No mostrar "Quemándose"/etiquetas de estado como badge permanente.
- No agregar campos de captura al ritual sin quitar otros (techo de fricción).
- No usar UTC para fechas de registro.
- No introducir dependencias/frameworks salvo el SDK modular de Firebase
  (cargado vía CDN como módulo ES nativo, sin bundler): es la única
  excepción, porque sostiene la autenticación y los datos multiusuario. No
  agregar ningún otro framework ni paso de build.
