/* Dibujo del fénix (SVG) según su etapa y su llama (engine.fenixState).
   Colores siempre de tokens (--fire*, --fx-*), nunca hex fijo. */

import { esc } from './dom.js';

let gradientSeq = 0;   // ids únicos de degradados: puede haber varios fénix en pantalla

/** Llama con la base en (x, y), apuntando hacia arriba y rotada `angle` grados. */
function flame(x, y, w, h, angle, color, k){
  // La rotación va en el <g> para que la animación CSS (en el path) no la pise.
  const delay = ((k || 0) * 0.37 % 1.6).toFixed(2);
  return '<g transform="translate(' + x + ' ' + y + ') rotate(' + angle + ')"><path class="fl" style="fill:' + color + '; animation-delay:-' + delay + 's" d="M0 0 C' + (w / 2) + ' ' + (-h * .35) + ' ' + (w * .35) + ' ' + (-h * .75) + ' 0 ' + (-h) +
    ' C' + (-w * .35) + ' ' + (-h * .75) + ' ' + (-w / 2) + ' ' + (-h * .35) + ' 0 0Z"/></g>';
}

/** Ícono pequeño de llama (racha). */
export function flameIcon(size){
  return '<svg viewBox="0 0 24 30" width="' + Math.round(size * .8) + '" height="' + size + '"><path d="M12 1c4 4.8 9 9.4 9 16a9 9 0 0 1-18 0c0-3.6 1.7-6.2 3.6-8 .3 2.9 1.7 4.6 3.4 5.4C9.4 9.5 10.4 5 12 1z" style="fill:var(--fire2)"/>' +
    '<path d="M12 13c2.2 2.6 4.5 4.7 4.5 8a4.5 4.5 0 0 1-9 0c0-2.2 1.2-3.7 2.3-4.6.2 1.3.8 2 1.6 2.4-.4-2 0-4 .6-5.8z" style="fill:var(--fire3)"/></svg>';
}

const F1 = 'var(--fire1)', F2 = 'var(--fire2)', F3 = 'var(--fire3)';
const eye = (x, y, r) => '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" style="fill:var(--fx-eye)"/><circle cx="' + (x + r * .35) + '" cy="' + (y - r * .35) + '" r="' + (r * .35) + '" style="fill:var(--fire3)"/>';
const chest = (cx, cy, rx, ry) => '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + rx + '" ry="' + ry + '" style="fill:var(--fire3); opacity:.55"/>';
const beak = (x, y, s) => '<path d="M' + x + ' ' + y + ' l' + (9 * s) + ' ' + (2.5 * s) + ' l' + (-9 * s) + ' ' + (3.5 * s) + 'z" style="fill:var(--fx-beak)"/>';

function drawEgg(days, body){
  let g = '<ellipse cx="60" cy="68" rx="28" ry="36" style="fill:' + body + '"/>' +
    flame(50, 74, 9, 14, -12, F1, 1) + flame(69, 60, 7, 11, 14, F2, 2) + flame(62, 90, 6, 9, 0, F1, 3);
  if(days >= 2) g += '<path d="M42 52 l6 5 l5 -6 l6 6 l5 -5 l6 5 l6 -5" style="fill:none; stroke:var(--fire2); stroke-width:2; stroke-linecap:round; stroke-linejoin:round"/>';
  return g;
}

function drawChick(body, wing){
  return flame(53, 54, 8, 14, -22, F1, 1) + flame(60, 52, 9, 19, 0, F2, 2) + flame(67, 54, 8, 14, 22, F1, 3) +
    '<ellipse cx="36" cy="80" rx="9" ry="14" transform="rotate(25 36 80)" style="fill:' + wing + '"/>' +
    '<ellipse cx="84" cy="80" rx="9" ry="14" transform="rotate(-25 84 80)" style="fill:' + wing + '"/>' +
    '<circle cx="60" cy="78" r="26" style="fill:' + body + '"/>' + chest(57, 86, 14, 12) + eye(68, 72, 3.6) + beak(76, 77, 1) +
    '<path d="M52 103 v6 M68 103 v6" style="stroke:var(--fx-beak); stroke-width:3; stroke-linecap:round"/>';
}

function drawYoung(body){
  let g = '';
  [160, 180, 200].forEach((a, k) => { g += flame(60, 94, 10, 24 - (k === 1 ? 0 : 5), a, k === 1 ? F2 : F1, k); });
  [-62, -42, -22].forEach((a, k) => { g += flame(47, 72, 11, 32 - k * 5, a, k % 2 ? F1 : F2, k + 3); });
  [62, 42, 22].forEach((a, k) => { g += flame(73, 72, 11, 32 - k * 5, a, k % 2 ? F1 : F2, k + 6); });
  g += flame(49, 74, 7, 18, -48, F3, 11) + flame(71, 74, 7, 18, 48, F3, 12);
  return g + '<ellipse cx="60" cy="76" rx="19" ry="23" style="fill:' + body + '"/>' + chest(58, 83, 10, 12) +
    flame(58, 36, 7, 12, -18, F2, 9) + flame(64, 35, 7, 14, 8, F1, 10) +
    '<circle cx="63" cy="48" r="13" style="fill:' + body + '"/>' + eye(68, 46, 2.9) + beak(75, 48, .95);
}

function drawFenix(body){
  let g = '';
  // Cola acotada a la caja de 120: más larga se salía y tapaba la etiqueta.
  [148, 164, 180, 196, 212].forEach((a, k) => { g += flame(60, 90, 11, 22 + (k === 2 ? 8 : k % 2 ? 4 : 0), a, k % 2 ? F1 : F2, k); });
  [-104, -84, -64, -44, -26].forEach((a, k) => { g += flame(50, 66, 12, 44 - Math.abs(k - 1) * 5, a, k % 2 ? F1 : F2, k + 5); });
  [104, 84, 64, 44, 26].forEach((a, k) => { g += flame(70, 66, 12, 44 - Math.abs(k - 1) * 5, a, k % 2 ? F1 : F2, k + 10); });
  [-80, -50].forEach((a, k) => { g += flame(52, 68, 8, 26 - k * 4, a, F3, k + 18); });
  [80, 50].forEach((a, k) => { g += flame(68, 68, 8, 26 - k * 4, a, F3, k + 20); });
  return g + '<ellipse cx="60" cy="72" rx="16" ry="22" style="fill:' + body + '"/>' + chest(58, 79, 9, 11) +
    flame(55, 32, 7, 15, -22, F2, 15) + flame(61, 30, 8, 19, 0, F1, 16) + flame(67, 32, 7, 15, 22, F2, 17) +
    '<circle cx="62" cy="43" r="12" style="fill:' + body + '"/>' + eye(67, 41, 2.8) + beak(73, 43, .95);
}

/** El fénix completo. fenix = resultado de engine.fenixState(). */
export function fenixSVG(fenix, size){
  const id = 'fx' + (++gradientSeq), body = 'url(#' + id + 'b)', wing = 'url(#' + id + 'w)';
  const drawings = { huevo: () => drawEgg(fenix.days, body), cria: () => drawChick(body, wing), joven: () => drawYoung(body), fenix: () => drawFenix(body) };
  return '<svg class="fx ' + fenix.flame + '" viewBox="0 0 120 120" width="' + size + '" height="' + size + '" role="img" aria-label="Tu fénix: ' + esc(fenix.stage.nom) + '">' +
    '<defs><linearGradient id="' + id + 'b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:' + F3 + '"/><stop offset="1" style="stop-color:' + F1 + '"/></linearGradient>' +
    '<linearGradient id="' + id + 'w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:' + F1 + '"/><stop offset="1" style="stop-color:' + F2 + '"/></linearGradient>' +
    '<radialGradient id="' + id + 'g"><stop offset="0" style="stop-color:' + F3 + '; stop-opacity:.55"/><stop offset="1" style="stop-color:' + F3 + '; stop-opacity:0"/></radialGradient></defs>' +
    '<circle class="glow" cx="60" cy="66" r="54" style="fill:url(#' + id + 'g)"/>' +
    '<g class="cuerpo">' + drawings[fenix.stage.id]() + '</g>' +
    (fenix.flame === 'brasa' ? '<circle class="ember" cx="60" cy="108" r="4" style="fill:var(--fire2)"/>' : '') +
    '</svg>';
}
