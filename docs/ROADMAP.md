> Documento histórico (noviembre 2026): describe la estructura anterior, con toda la app en un solo `index.html`.
> La estructura actual está en CLAUDE.md, sección "Estructura de archivos".

# Fénix · Scorecard y roadmap hacia calidad comercial

> Fecha: 2026-11-18 · Base: `main` @ `17963bd` + cambios sin commitear en `index.html` y `firebase-init.js`.
> Estado: **Iteraciones 1 a 4 aprobadas. Iteración 5 terminada en la rama `iteracion-5-visual`, pendiente de tu OK.**

---

## Fase 1 · Cómo funciona hoy

**Método de descubrimiento.** Lectura completa de `index.html` (1.373 líneas), `firebase-init.js`, `sw.js`,
`firestore.rules`, `firebase.json` y `manifest.webmanifest`. Recorrido real de la UI en Chromium headless
(viewport 390×844, táctil) usando una copia en un directorio temporal con `firebase-init.js` simulado y
40 días de historial ficticio. **No se tocó Firebase de producción ni se creó ninguna cuenta.**
Cero errores de consola en todo el recorrido.

1. **Stack.** Vanilla JS sin build. `index.html` contiene CSS, motor, router y todas las vistas.
   `firebase-init.js` encapsula Auth y Firestore (SDK 12.19.0 vía CDN). Firebase Hosting.
2. **Modelo de datos.** `users/{uid}` (perfil: metas, acciones, afirmaciones, logros, `subs`, tema) y
   `users/{uid}/logs/{yyyy-MM}` (un doc por mes con mapa de días `am`/`pm`/`rec`). Reglas por `uid` correctas.
3. **Áreas.** 6 fijas: espiritual, familiar, física, financiera, profesional, personal (`AREAS`).
4. **Persistencia.** Firestore con caché offline en IndexedDB (`persistentLocalCache`). `localStorage['fenix-v2']`
   es solo origen de una migración única y nunca se borra.
5. **Service worker.** Network-first para el HTML, cache-first para shell y SDK. Versión manual (`fenix-v6-33`).
   No intercepta Firestore ni Auth. Correcto y conservador.
6. **Manifest.** Mínimo: sin `id`, `description`, `screenshots` ni `shortcuts`. El ícono 512 declara
   `"any maskable"` a la vez, lo que suele recortar mal en Android.
7. **Primer uso.** Login → bienvenida (texto largo) → primera meta → elegir 1–5 acciones sugeridas → "Todo listo".
8. **Ritual de mañana.** 5 taps: abrir, "Lo acepto", "Hecho", visualización con temporizador de 30 s
   (el botón funciona aunque se vea deshabilitado), elegir roca. Cierra con un toast.
9. **Ritual de noche.** 8 taps con 3 acciones, más escribir hasta 3 gratitudes. Paz y energía avanzan solas
   al tocar el número. Cierra con un toast que queda tapado por el botón flotante.
10. **Hoy.** Racha/récord/cumplimiento, medidores de gobernadores, botones de ritual, meta ⭐, roca,
    acciones, heatmap de 4 semanas y enlace a revisión. Es largo: el primer pliegue no responde "¿qué hago ahora?"
    con un solo botón dominante.
11. **Metas y acciones** viven dentro de Ajustes, a 2 taps de Hoy. Logros también.
12. **Revisión semanal** se abre a demanda. Muestra el estado, balance **solo de las áreas con acciones**,
    avance por meta, gratitud con fechas crudas `2026-11-17`, reflexión y 3 preguntas sin campo de respuesta.
13. **Tests.** No hay en este repo. El paquete `fenix_logic` (Dart) que cita CLAUDE.md no está aquí ni en
    `~/proyectos`.

### Hallazgos de comportamiento (confirmados en el recorrido)

- **La racha marca 0 cada mañana.** `streak(hoy)` cuenta el día de hoy, aún vacío, y lo trata como corte.
  Con 7 días seguidos registrados, Hoy muestra 🔥 0 hasta completar un ritual. Es el peor mensaje posible
  al abrir la app y contradice la regla 9 (cero culpa).
- **El área descuidada es invisible.** Un área sin acciones no aparece en el balance, así que nunca se ve
  que está a 0.
- **"Parcial" y "vacío" casi no se distinguen** en el heatmap claro. El color de día malo no está en la leyenda.
- **Modo oscuro:** el botón primario queda azul claro con texto blanco, con bajo contraste.
- **Toques pequeños:** "← Volver" (16 px de alto), ✎ y ✕ en metas (~18 px) y la ⭐ (29 px) están bajo el mínimo de 44 px.
- **El botón flotante "Sustituir" tapa** la lista de acciones y el toast de cierre.

### Riesgo de pérdida de datos (lo más importante)

| # | Riesgo | Severidad | Evidencia |
|---|---|---|---|
| D1 | **No existe export ni backup.** Si algo sale mal, no hay copia fuera de Firestore. No se pudo verificar desde aquí si el proyecto tiene PITR o exportaciones programadas activas. | Alta | No hay función de export en ningún archivo |
| D2 | **"Borrar todos mis datos" es un solo `confirm()`** y borra perfil y todos los meses sin copia previa. | Alta | `renderAjustes`, botón al final de Ajustes |
| D3 | **Falsa "cuenta nueva" sin red.** `load()` decide cuenta nueva si el primer snapshot del perfil no existe. Tras cerrar sesión, la caché local se borra. Si luego entras con red mala, el primer snapshot puede venir de una caché vacía. Entonces `save()` escribe `goals:[]`, `actions:[]` y `logros:[]` con merge, y al reconectar **pisa tu perfil real**. Los logs mensuales no se tocan. *Plausible, hay que confirmarlo con el emulador.* | Alta | `load()` en `index.html`, `attach()` en `firebase-init.js` |
| D4 | **El perfil se reescribe entero en cada guardado.** Si dos dispositivos editan metas, acciones o logros con estado desfasado, el último en escribir borra lo del otro. | Media | `save()` envía todos los arreglos del perfil |
| D5 | **Migraciones silenciosas sin versión.** `load()` normaliza `hor`, `goalId` y afirmaciones y guarda, sin `schemaVersion` ni copia previa. | Media | `load()` |
| D6 | **Ritual nocturno después de medianoche** se guarda en el día nuevo y deja el anterior vacío. Eso corta la racha. | Baja | `renderPM` recalcula `todayStr()` en cada paso |
| D7 | **Dos métodos de login con el mismo correo** pueden crear dos cuentas. Se percibe como "perdí mi historial". | Baja | Ya mitigado con mensaje de error |

### Deuda técnica

- Un solo archivo de 1.373 líneas con HTML en strings y `innerHTML` (bien escapado con `esc()`).
- Colores hex fijos en estilos inline y en `META_E`/`govColor`, contra la regla de usar variables CSS.
- Versión de caché manual en `sw.js`: fácil de olvidar, y entonces el iPhone queda con versión vieja.
- Sin tests del motor en este repo.
- **Cambios sin commitear:** cola de guardado (`saveQueue`), `ensureViewState` y reorden de `signOutUser`
  son mejoras. Pero el nuevo `render()` en `boot()` pinta login antes de que dispare `onAuthStateChanged`.
  Eso contradice CLAUDE.md, que prohíbe pintar login o dashboard antes de tiempo. Hay que corregirlo antes del commit de checkpoint.

---

## Fase 2 · Scorecard

Comparado contra Duolingo, Finch, Habitica, Streaks y Headspace. 5 = nivel comercial.

| # | Dimensión | Pts | Evidencia | Brecha frente a nivel comercial |
|---|---|---|---|---|
| 1 | Loop diario | **3** | Mañana: 5 taps. Noche: 8 taps más texto. Ambos caben en menos de 2 min. | Hoy no tiene una sola acción dominante. El cierre es un toast de 2 s. Duolingo y Finch cierran con una pantalla de recompensa. |
| 2 | Rachas y constancia | **2** | Racha calculada, récord y recuperación que congela. Heatmap de 4 semanas. | **Muestra 0 cada mañana.** Sin hitos celebrados (7, 30, 100). Sin estado "racha en juego hoy". |
| 3 | Balance de 6 áreas | **1** | Barras por área solo dentro de la revisión, y solo para áreas con acciones. | Sin rueda de vida. Sin "área más descuidada". Sin nudge. |
| 4 | Metas | **3** | Cadena meta → acción → roca → noche bien modelada. Avance semanal de la ⭐ en Hoy. | Las metas viven en Ajustes. No hay progreso acumulado ni "próximo paso" del Plan. |
| 5 | Feedback y delight | **1** | Escala con `scale(1.06)`, toasts. | Sin animaciones, hápticos, sonido ni celebración. Estados vacíos solo con texto. |
| 6 | Identidad visual | **2** | Tokens de color, tipografía Inter, buen modo oscuro en general. Ícono propio del fénix. | Se ve como template de tarjetas. Emojis como íconos. El fénix no aparece en la app. |
| 7 | Usabilidad móvil | **3** | Max-width 430, navegación inferior, modo oscuro completo. | Varios toques bajo 44 px. El botón flotante tapa contenido. Contraste bajo del primario en oscuro. Falta probar safe-area del iPhone. |
| 8 | Calidad PWA | **3** | Instalable, offline real (shell + caché de Firestore), headers de seguridad. | Sin push. Manifest mínimo. Bump de caché manual. Lighthouse no medido aquí. |
| 9 | Confiabilidad de datos | **2** | Firestore multi-dispositivo, reglas por `uid`, migración transaccional desde localStorage. | Sin export/import ni backup. Riesgos D2 y D3. Sin `schemaVersion`. |

**Promedio: 2,2 / 5.** El método está bien codificado. Lo que falta es blindaje, recompensa y balance visible.

### Top 5 de cambios por impacto/esfuerzo

1. **Racha que no "se cae" en la mañana** (S). Hoy cuenta solo si ya tiene registro. Si no, se muestra
   "racha 7 · en juego hoy". Arregla el peor mensaje del día con un cambio de pocas líneas en `streak()`.
2. **Export JSON + backup antes de borrar** (S). Botón en Ajustes y descarga obligatoria antes de "Borrar todo".
3. **Arreglar D3, la falsa cuenta nueva** (S). No tratar como cuenta nueva un snapshot `fromCache` vacío.
   Esperar al servidor o no escribir nada.
4. **Pantalla de cierre del ritual** (M). Fénix, racha +1, "mañana/noche ✓" y háptico donde exista.
   Sustituye el toast.
5. **Rueda de 6 áreas en Hoy con el área más descuidada** (M). Muestra las 6 áreas siempre, incluidas las
   que no tienen acciones.

---

## Fase 3 · Roadmap de iteraciones

El orden sugerido se mantiene. La evidencia solo cambia una cosa: el arreglo de la racha se mueve a la
iteración 1 porque es un bug de pocas líneas con alto impacto.

### Tensiones con las reglas de CLAUDE.md (decisiones tuyas)

- **"Días de gracia" o "llama de reserva" automática** choca con la regla 3: un día vacío corta la racha.
  Propuesta compatible: la racha no cae hasta que termina el día. Si un día queda vacío, al volver se ofrece
  marcarlo como recuperación retroactiva, como máximo 1 por semana. Esto rompe el invariante de "solo se
  escribe hoy", así que requiere ampliar `save()`.
- **XP y niveles** chocan con "no gamificación de intensidad". Propuesta compatible: el fénix evoluciona por
  **rituales completados y días de recuperación**, nunca por número de acciones. Sin rankings.
- **"Quitar lo que no alimenta el loop"**: Logros y Sustituir son parte del método. Propongo moverlos de
  lugar, no eliminarlos.

### Iteración 1 · Blindaje de datos y racha justa — S · riesgo bajo

- **Export JSON** de perfil y todos los meses, con `schemaVersion` y fecha. Vive en `firebase-init.js`, con botón en Ajustes.
- **Import JSON** con vista previa y modo "fusionar" (nunca reemplazar a ciegas). Se hace backup automático antes de importar.
- **Backup automático local**: copia JSON en IndexedDB propia una vez al día, con las últimas 7 copias.
- **"Borrar todo"** exige descargar el export antes y escribir "BORRAR".
- **Arreglo D3**: `attach()` expone `fromCache`. `load()` no siembra ni guarda si el perfil vacío viene de caché.
- **Campo `schemaVersion: 1`** en el perfil. Las migraciones de `load()` pasan a una función versionada.
- **Racha**: `streak()` no corta por el día de hoy si aún está vacío.
- Corregir el `render()` prematuro en `boot()` del cambio pendiente.
- **Recomendado, en la consola de Firebase**: activar PITR de 7 días en Firestore. Es barato en Blaze. Lo decides tú.
- **Terminado cuando:** el export de una cuenta de prueba reimporta idéntico. La racha no baja a 0 en la mañana.
  El escenario D3, reproducido en el emulador de Firestore, no pisa datos.

### Iteración 2 · Loop diario — M · riesgo bajo

- **Hoy con un solo CTA dominante** según la hora y el estado: "Ritual de mañana", "Ritual de noche" o "Día cerrado ✓".
  El resto baja de jerarquía.
- **Racha visible con estado** "en juego hoy" o "asegurada". La recuperación sigue explicada como congelamiento.
- **Ritual nocturno compacto**: gratitud en un paso con un campo obligatorio y dos opcionales. Paz y energía en
  una sola pantalla con dos escalas. Las anclas no cambian. Pasa de 8 a unos 6 taps sin perder datos.
- **Manejo de medianoche**: si el ritual nocturno empezó antes de las 00:00 o se abre antes de las 4:00,
  se registra en el día anterior.
- Toques de al menos 44 px. El botón flotante no tapa contenido.
- **Terminado cuando:** con cronómetro en iPhone, mañana y noche toman menos de 2 min cada uno, y el CTA es
  lo primero que se lee en Hoy.

### Iteración 3 · Recompensa — M · riesgo medio (diseño)

- **Pantalla de cierre** del ritual: animación corta en CSS, racha +1, frase del método. Vibración con
  `navigator.vibrate` en Android. iOS no la soporta, así que ahí se usa el feedback visual.
- **Hitos de racha** a los 3, 7, 14, 30, 60 y 100 días, con celebración una sola vez y registro en Logros.
- **Fénix evolutivo original en SVG inline**: huevo → cría → joven → fénix en llamas, según rituales de los
  últimos 30 días. Se "apaga" a brasa si no hay registros, y vuelve a encenderse al primer ritual con
  mensaje de bienvenida. El estado se deriva de `logs` y nunca se almacena, igual que la racha.
- Respeta `prefers-reduced-motion`.
- **Terminado cuando:** cada cierre de ritual muestra recompensa. El fénix se ve en Hoy. No aparece ningún
  texto de culpa al volver tras días vacíos.

### Iteración 4 · Balance de áreas — M · riesgo bajo

- **Rueda de vida** de 6 ejes en SVG inline en Hoy, con atención de los últimos 14 días por área.
- **Área más descuidada**: la que lleva más días sin una acción cumplida. Se muestra como espejo, no juez.
  "Familiar: 9 días sin atención. ¿Una acción pequeña?"
- **Nudge** en el paso 4 de la mañana: sugerir como roca una acción del área descuidada, si existe.
  Si los gobernadores están en riesgo, no se sugiere nada (regla 1).
- La revisión muestra siempre las 6 áreas.
- **Terminado cuando:** en Hoy se identifica el área descuidada en menos de 3 s, y el nudge respeta el veto
  de los gobernadores.

### Iteración 5 · Sistema visual — M · riesgo medio (regresiones visuales)

- **Tokens completos**: espaciado, radios, tipografía y colores de área como variables CSS, con variante oscura.
  Se eliminan los hex inline de `META_E`, `govColor` y los atags.
- **Componentes consistentes**: tarjeta, botón, chip, fila y barra. Íconos SVG propios en lugar de emojis en la navegación.
- **Identidad Fénix**: paleta cálida de brasa a llama para acentos de racha, el fénix como protagonista y
  `theme-color` acorde al tema.
- Contraste AA en ambos temas. Safe-area del iPhone en la navegación inferior.
- **Terminado cuando:** no queda ningún hex fijo en estilos inline, el contraste es AA en ambos temas y las
  capturas antes/después están en este documento.

### Iteración 6 · Revisión semanal y notificaciones — L · riesgo alto (iOS)

- **Revisión dominical** guiada: resumen, área descuidada, avance por meta y un ajuste propuesto.
  Las 3 preguntas pasan a respuestas opcionales de una línea, fuera del ritual diario.
- **Push web** para recordatorios de mañana y noche a tus horas. En iOS solo funciona en la PWA anclada
  (iOS 16.4 o superior) y requiere permiso explícito. Necesita Cloud Functions o Cloud Scheduler más FCM:
  sería el **primer código de servidor** del proyecto. Te lo consulto antes.
- Alternativa sin servidor: recordatorio dentro de la app y un evento de calendario `.ics` descargable.
- **Terminado cuando:** recibes el recordatorio en tu iPhone anclado a la hora configurada y lo puedes desactivar.

---

## Preguntas abiertas para ti

1. **Uso real.** El prompt traía marcadores sin llenar: qué usas más y qué abandonaste. No puedo leer tu
   Firestore desde aquí. Eso puede reordenar las iteraciones 2 a 4.
2. **Días de gracia.** ¿Mantener la regla 3 tal cual o aprobar la recuperación retroactiva limitada?
3. **PITR de Firestore.** ¿Lo activas en la consola? Tiene costo pequeño en Blaze.
4. **Push con servidor.** ¿Aceptas Cloud Functions para la iteración 6?
5. **Cambios sin commitear.** ¿Los incluyo en el commit de checkpoint, con el arreglo del `render()` prematuro?

---

## Registro de iteraciones

| Iteración | Estado | Puntajes que suben | Commit |
|---|---|---|---|
| 1 · Blindaje de datos | **Aprobada** | 9: 2→4 · 2: 2→3 | `ed26049` |
| 2 · Loop diario | **Aprobada** | 1: 3→4 · 7: 3→4 | `d1d63d0` |
| 3 · Recompensa | Aprobada | 5: 1→4 · 2: 3→4 · 6: 2→3 | `57dcb4f` |
| 4 · Balance de áreas | Aprobada | 3: 1→4 | `4e54939` |
| 5 · Sistema visual | **Hecha, pendiente de OK** | 6: 3→4 · 7: 4→5 | ver abajo |
| 6 · Revisión y notificaciones | Propuesta | 8: 3→4 · 4: 3→4 | — |

---

## Iteración 1 · Cierre (2026-11-19)

**Qué cambió**

| Antes | Después |
|---|---|
| Sin forma de sacar tus datos | Ajustes → Tus datos → "Descargar mi respaldo" (JSON completo, hoja de compartir en iPhone) |
| Sin importación | Importar con validación, vista previa y fusión que nunca borra ni pisa lo existente |
| Sin copias | Copia local diaria y antes de importar, borrar o migrar; últimas 7; restaurables |
| "Borrar todo" con un `confirm()` | Exige respaldo descargado y escribir BORRAR; la copia previa permite deshacer |
| D3: perfil vacío podía pisar el real | Se confirma con el servidor; si no se puede, error claro y cero escrituras |
| Migraciones sueltas sin versión | `schemaVersion: 1`, migraciones versionadas e idempotentes, copia previa |
| 🔥 0 cada mañana | La racha de ayer se mantiene "en juego" hasta que termina el día |
| `boot()` pintaba login antes del auth | Se queda en "Cargando…" hasta que dispara `onAuthStateChanged` |

**Verificación.** 37 comprobaciones automáticas en Chromium móvil (390×844) contra una copia con
`firebase-init.js` simulado, todas en verde: migración, racha, export, reimportación idempotente,
fusión con día inválido, sexta acción y segunda ⭐, archivos ajenos o de versión futura, borrado
protegido, restauración desde la copia "antes de borrar", D3 y cuenta nueva. Sin errores de consola.
Service worker subido a `fenix-v6-34`.

**No verificado todavía**

- **D3 con el SDK real.** La lógica de `cloud.attach()` se revisó a mano, pero el emulador de Firestore
  necesita Java 21 y la máquina solo tiene Java 8. Hay que probarlo con el emulador o en el iPhone:
  cerrar sesión, activar modo avión con señal mínima y volver a entrar.
- **Hoja de compartir en el iPhone anclado.** Probar que "Descargar mi respaldo" ofrece Guardar en Archivos.
- **Tus datos reales.** La migración a v1 corre sobre tu perfil al primer arranque. Guarda copia local antes,
  pero conviene descargar un respaldo apenas despliegues.

**Pendiente fuera del código.** Activar PITR de Firestore en la consola (decisión tuya).
D4, la escritura de último en ganar entre dispositivos, sigue abierto y queda para una iteración posterior.

**Sigue:** iteración 2, loop diario.

---

## Iteración 2 · Cierre (2026-11-19)

**Qué cambió**

| Antes | Después |
|---|---|
| Hoy abría con 3 KPIs y dos botones de ritual a la par | Saludo y tarjeta principal: racha con estado, chips Mañana/Noche y **un solo CTA** según la hora |
| La racha era un número sin contexto | "en juego hoy", "asegurada hoy" o "congelada hoy", y bienvenida sin culpa si se cortó |
| Noche en 4 pantallas | Noche en 3: paz y energía juntas, con sus anclas intactas, y cierre automático |
| Ritual a las 0:30 se guardaba en el día nuevo | Antes de las 4:00 cierra ayer, y el día se fija al abrir el ritual |
| Reabrir la noche empezaba en blanco | "Editar mi noche" precarga lo registrado |
| Botón flotante Sustituir tapaba contenido | Sustituir vive en la barra inferior |
| "Salir" sin confirmación, a un toque | Pide confirmación porque borra caché y copias locales |
| Toques de 16 a 39 px en Volver, ✎, ✕, ⭐ y secundarios | Todos de 44 px o más |

**Toques medidos.** Mañana: 5, sin cambio. Noche: 5 más uno por acción marcada, igual que antes y con
una pantalla menos. **La estimación de "~6 toques" del roadmap era optimista.** Bajar de ahí exige quitar
un paso del método o marcar acciones por adelantado, y ninguna de las dos cosas la propongo.

**Verificación.** 29 comprobaciones nuevas en Chromium móvil con el reloj simulado: 8:00, 21:00, 1:30 y
un ritual que empieza a las 23:59 y termina a las 0:01. También salir antes del cierre automático, toques
de 44 px en Hoy, metas y acciones, Sustituir y Salir. La suite de la iteración 1 sigue en verde.
Sin errores de consola. Service worker subido a `fenix-v6-35`.

**No verificado todavía.** El tiempo real con cronómetro en tu iPhone. Ese es el criterio de terminado:
menos de 2 min por ritual.

**Sigue:** iteración 3, recompensa.

---

## Iteración 3 · Cierre (2026-11-19)

**Qué cambió**

| Antes | Después |
|---|---|
| Terminar un ritual mostraba un toast de 2 s | Pantalla de cierre: el fénix aparece, la racha sube con animación y una frase del método |
| Ninguna celebración | Hitos a los 3, 7, 14, 30, 60 y 100 días. La primera vez en tu historia pasan a Logros |
| El fénix solo estaba en el ícono | Fénix original en SVG en Hoy y en el cierre, en 4 etapas: Huevo, Cría, Joven y Fénix en llamas |
| Volver tras días sin registro no tenía bienvenida | La llama se apaga a brasa y "vuelve a encenderse" con el primer ritual |
| Sin hápticos | Vibración corta en Android. iOS no la permite en web |

**Decisiones de diseño**
- **Nada nuevo en el modelo de datos.** Etapa, llama e hitos se derivan de `logs`, así que no hubo
  migración ni subió `schemaVersion`.
- **La etapa nunca retrocede.** Cuenta días con ritual o recuperación en todo el historial. Lo que
  refleja tu ritmo reciente es la llama, sin castigar el progreso acumulado.
- **El cierre no suma toques.** Vuelve solo a Hoy, así que el conteo de la iteración 2 se mantiene.
- **Regla 1.** Si esa noche paz o energía están por debajo de 5, el cierre solo dice "Mañana, lo mínimo basta".

**Verificación.** 26 comprobaciones nuevas en Chromium móvil: etapas, hitos con y sin logro, hito no
repetido el mismo día, logro sin duplicar, brasa y reencendido, recuperación, gobernador bajo, huevo
en el onboarding y movimiento reducido. Las suites de las iteraciones 1 y 2 siguen en verde.
Sin errores de consola. Service worker subido a `fenix-v6-36`.

**Bug encontrado en el camino.** La clase `.star` de los botones ⭐ de metas aplicaba gris y 40 % de opacidad
a cualquier elemento con esa clase. Las notas del cierre la usaban sin querer y ya no la usan.

**No verificado todavía.** Cómo se siente la animación en tu iPhone, y si te gusta el fénix. El
dibujo es simple y se puede pulir en la iteración 5, de sistema visual.

**Sigue:** iteración 4, balance de áreas.

---

## Iteración 4 · Cierre (2026-11-19)

**Qué cambió**

| Antes | Después |
|---|---|
| El balance solo existía dentro de la revisión semanal | Tarjeta "Balance de tus áreas · 14 días" en Hoy, justo debajo de los gobernadores |
| Un área sin acciones no aparecía nunca | Rueda de vida de 6 ejes en SVG. Un área sin acción se dibuja punteada y en gris, y se nombra sin reproche |
| Nadie te decía qué área se estaba quedando atrás | Primera línea de la tarjeta: "Espiritual: sin atención en los últimos 14 días. ¿Una acción pequeña hoy?" |
| El paso 4 de la mañana ordenaba solo por la meta ⭐ | Si el área descuidada tiene una acción que toca hoy, va primero con una sugerencia suave. Sigue siendo un toque |
| La revisión mostraba solo las áreas con acciones | La revisión muestra siempre las 6 áreas, con el mismo espejo del área descuidada |

**Cómo se calcula (todo derivado de `logs`, sin cambio de modelo ni migración)**
- **Radio de cada eje:** noches atendidas sobre noches registradas en que al área le tocaba algo. Un día
  vacío no entra (regla 3).
- **Área descuidada:** el área con acciones que lleva más días sin una acción cumplida. Necesita al
  menos 3 días y al menos 2 noches registradas en que le tocaba y no se hizo. Así, una ausencia larga sin
  registros no acusa a ninguna área. Los días de recuperación no cuentan como descuido (regla 2).
- **Veto de los gobernadores (regla 1):** nueva función `govEnRiesgo`. Es más conservadora que el
  diagnóstico: no espera la calibración, y basta con que la última noche haya quedado con paz o energía
  bajo 5. Con veto, Hoy muestra solo el dato, sin la pregunta, y la mañana no sugiere nada.

**Verificación.** 24 comprobaciones nuevas en Chromium móvil:
- El área descuidada se lee en el primer pliegue sin scroll.
- La rueda tiene 6 ejes, y Personal, sin acción, aparece en gris.
- La sugerencia aparece en la mañana, y elegir otra roca sigue siendo un toque.
- El veto con paz 3 anoche funciona en Hoy y en la mañana.
- Si el área descuidada no tiene acción hoy, no se sugiere nada.
- Con todo atendido, el espejo es positivo.
- Sin noches en 14 días, no se nombra ningún área.
- La revisión muestra las 6 áreas.
- Hay modo oscuro.

Las suites de las iteraciones 1, 2 y 3 siguen en verde. La de la iteración 3 ahora elige la roca por
nombre, porque la acción sugerida va primero. Sin errores de consola. Service worker subido a `fenix-v6-37`.

**No verificado todavía.** Si en tu historial real el área que se nombra te parece justa.

**Sigue:** iteración 5, sistema visual. Ahí los colores de área pasan a variables CSS.

---

## Iteración 5 · Cierre (2026-11-19)

**Qué cambió**

| Antes | Después |
|---|---|
| 24 colores escritos a mano en el código: áreas, estados, gobernadores y textos blancos | Cero. Todo color sale de un token del tema, con su variante oscura |
| De 13 pares texto/fondo medidos, fallaban AA 11 en claro y 1 en oscuro. El gris secundario medía 3,5:1 | Los 62 pares medidos, 31 por tema e incluidas las 6 áreas, cumplen 4,5:1, según `docs/contraste.py` |
| En oscuro, el botón principal era blanco sobre azul claro, 2,9:1 | Texto oscuro sobre azul claro, 6,4:1 |
| En oscuro, el aviso flotante era texto blanco sobre fondo casi blanco | Usa el color de fondo del tema como texto, así que se lee en ambos |
| Navegación con emojis ☀️ ⇄ ⚙️ 🚪 | Íconos SVG propios de trazo, que toman el color del tema |
| La barra inferior no respetaba la zona del gesto de inicio del iPhone | `viewport-fit=cover` y relleno de zona segura en la barra, el contenido y el aviso |
| `theme-color` fijo en azul | La barra del sistema toma el fondo del tema y cambia al alternar claro u oscuro |
| Racha en negro junto a un emoji 🔥 | Número en tono de llama con una llama SVG propia, en Hoy y en el cierre |
| Fénix plano de 64 px | Fénix de 76 px en Hoy, con pecho iluminado y plumas interiores claras en las alas |

**Sistema**
- **Tokens** en el `:root` de `index.html`:
  - Superficies y texto.
  - Estados.
  - Fénix.
  - Las 6 áreas, con texto y fondo de etiqueta.
  - Radios.
  - Espaciado.
  - Tamaños de texto.
  - Toque mínimo de 44 px.
  - Zona segura.
- **Componentes únicos:** `atag()` para la etiqueta de área y `pbar()` para las barras de avance. Antes había 7
  copias de la etiqueta y 3 de la barra.
- **Medición repetible:** `python3 docs/contraste.py index.html` recorre los pares de tokens en ambos temas.
- **`docs/` excluido del hosting** en `firebase.json`, para que capturas y script no se publiquen.

**Capturas antes/después** en `docs/capturas/it5/`. Son Hoy, Revisión y Noche, cada una en claro y oscuro,
con el mismo fixture y la misma hora.

**Verificación.** Una suite nueva recorre 18 pantallas en ambos temas: Hoy, Hoy con veto, revisión,
ajustes, metas, acciones, logros, datos, los 4 pasos de la mañana, el cierre, los 3 pasos de la noche,
onboarding y login.
- No queda ningún color fijo en estilos ni atributos del DOM.
- Cada texto visible cumple 4,5:1 contra su fondo real, calculado en el navegador.
- Exentos por WCAG: el botón Borrar deshabilitado y Continuar atenuado durante los 30 s de visualización.
- La barra tiene 4 íconos SVG con toques de 44 px.
- `theme-color` sigue al tema.
- El aviso flotante se lee en modo oscuro.

Las suites de las iteraciones 1 a 4 siguen en verde. Sin errores de consola. Service worker subido a
`fenix-v6-38`.

**Puntajes.** 6, identidad visual, de 3 a 4. 7, usabilidad móvil, de 4 a 5, si la zona segura se ve
bien en tu iPhone.

**No verificado todavía.**
- La zona segura y el color de la barra de estado en el iPhone real.
- El simulador de escritorio no tiene la zona del gesto de inicio.

**Sigue:** iteración 6, revisión semanal y notificaciones. Antes de empezar necesito tu decisión sobre el
servidor para push.
