/* Acerca de: qué es Fénix y qué versión tienes. La versión sale del nombre de
   la caché del service worker ('fenix-v7-3' → '7.3'): es la que sirve la app,
   y así no hay un segundo número que mantener a mano (ver sw.js). */

import { append, backButton } from '../ui/dom.js';
import { go } from '../ui/router.js';

const CACHE_PATTERN = /^fenix-v(\d+)-(\d+)$/;

/** '7.3', o null si no hay service worker (p. ej. en desarrollo). */
async function installedVersion(){
  if(!('caches' in window)) return null;
  const match = (await caches.keys()).map(k => k.match(CACHE_PATTERN)).find(Boolean);
  return match ? match[1] + '.' + match[2] : null;
}

export function renderAbout(){
  backButton(() => go('ajustes'));
  const card = append('<div class="card"><h1 style="margin-bottom:2px;">Fénix</h1>' +
    '<div class="sub" style="margin:0;">Versión <b id="ver">…</b></div>' +
    '<div style="font-size:13.5px; line-height:1.5; margin-top:12px;">Éxito sostenible sin burnout: el hábito que también te premia por descansar cuando lo necesitas.</div>' +
    '<div class="sub" style="margin-top:10px;">Basado en el Seminario Fénix (<i>La Psicología del Éxito</i>, Brian Tracy) y el Sistema MP3: Meta → Propósito → Plan → Primer Paso.</div>' +
    '<div class="sub" style="margin-top:10px;">Tus datos viven solo en tu cuenta. Sin analítica de terceros.</div></div>');
  installedVersion()
    .then(version => { card.querySelector('#ver').textContent = version || 'de desarrollo'; })
    .catch(() => { card.querySelector('#ver').textContent = 'desconocida'; });
}
