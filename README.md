# Fénix

PWA de hábitos basada en el Seminario Fénix (*La Psicología del Éxito*, Brian Tracy) y el
Sistema MP3 (Meta → Propósito → Plan → Primer Paso). Tesis: éxito sostenible sin burnout.
La paz mental y la energía de cada noche mandan sobre todo lo demás, y el descanso congela
la racha en vez de romperla.

Las reglas del método, el modelo de datos y las decisiones de diseño están en
[CLAUDE.md](CLAUDE.md). Léelo antes de cambiar el motor o los datos.

## Cómo está hecho

- JavaScript con módulos ES nativos, sin framework, sin bundler y sin `npm install`.
- Firebase Authentication (correo/contraseña y Google) y Firestore. El SDK se carga desde la CDN.
- Firebase Hosting sirve solo la carpeta `public/`.

```
public/      la app (index.html, css/, js/, sw.js, manifest, icons/)
tests/       tests del motor (node:test)
tools/       verificación de contraste de colores
docs/        roadmap histórico y estándares de código
```

Dentro de `public/js/`, las pantallas de `views/` usan `store.js` (estado y guardado),
`engine.js` (reglas del método, funciones puras) y `goals.js`. Solo `firebase.js`
habla con Firebase.

## Desarrollo local

1. Abre la carpeta en VS Code y usa **Live Server**. Ya está configurado para servir `public/`.
   Cualquier servidor estático sirve: `python3 -m http.server -d public 5500`.
2. Inicia sesión con una cuenta de prueba. La app local usa el proyecto real de Firebase.

```bash
npm test                # tests del motor (requiere Node 18+)
npm run contraste       # contraste AA de los colores; debe terminar en FALLAS 0
```

## Desplegar

Requisitos: Node y `npm install -g firebase-tools`, y luego `firebase login`.

1. Sube la versión de caché en `public/sw.js` (`fenix-v7-N` → `N+1`). Si no lo haces,
   los teléfonos siguen mostrando la versión anterior.
2. Si agregaste un archivo a la app, súmalo a `SHELL` en `public/sw.js`.
3. Despliega con `npm run deploy` (equivale a `firebase deploy`: hosting, reglas e índices de Firestore).

Configuración inicial del proyecto, una sola vez en la consola de Firebase: plan **Blaze**,
Firestore en modo **Nativo**, y Authentication con **Email/contraseña** y **Google**
habilitados. El config web de la app está en `public/js/firebase.js`. Es público por
diseño: la seguridad la dan las reglas de `firestore.rules`.

## Instalar en iPhone

1. Abre la URL en **Safari**.
2. Toca Compartir y luego **Agregar a pantalla de inicio**.

Después de un deploy, si el ícono anclado sigue mostrando la versión anterior, cierra la
app y vuelve a abrirla. El inicio de sesión con Google en la app anclada usa redirect,
así que pruébalo siempre en el teléfono real.
