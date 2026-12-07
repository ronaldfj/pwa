/* Rueda de vida (Hoy): 6 ejes, radio = noches atendidas / noches en que le
   tocaba algo al área (engine.areaBalance). Un área sin acciones se dibuja
   punteada y en gris: visible, sin reproche. */

import { esc } from './dom.js';
import { AREAS, AREA_KEYS } from '../content.js';
import { BALANCE_WINDOW_DAYS } from '../engine.js';

const WIDTH = 320, HEIGHT = 196, CX = WIDTH / 2, CY = HEIGHT / 2, RADIUS = 66;
const MIN_VISIBLE_RATIO = .04;   // un área atendida poco igual se ve, no queda en el centro

const point = (i, f) => {
  const a = (-90 + 60 * i) * Math.PI / 180;
  return [CX + Math.cos(a) * RADIUS * f, CY + Math.sin(a) * RADIUS * f];
};
const fmt = ([x, y]) => x.toFixed(1) + ',' + y.toFixed(1);
const polygon = factorOf => AREA_KEYS.map((k, i) => fmt(point(i, factorOf(i)))).join(' ');

/** neglected: el área destacada (engine.neglectedArea) o null. */
export function areaWheelSVG(balance, neglected){
  const values = AREA_KEYS.map(k => balance[k].ratio === null ? 0 : Math.max(balance[k].ratio, MIN_VISIBLE_RATIO));
  let svg = '<polygon points="' + polygon(() => 1) + '" fill="none" stroke="var(--line)"/><polygon points="' + polygon(() => .5) + '" fill="none" stroke="var(--line)"/>';
  AREA_KEYS.forEach((k, i) => {
    const [x, y] = point(i, 1), withoutActions = !balance[k].actions.length;
    svg += '<line x1="' + CX + '" y1="' + CY + '" x2="' + x.toFixed(1) + '" y2="' + y.toFixed(1) + '" stroke="var(--line)"' + (withoutActions ? ' stroke-dasharray="3 3"' : '') + '/>';
  });
  svg += '<polygon points="' + polygon(i => values[i]) + '" fill="var(--blue)" fill-opacity=".16" stroke="var(--blue)" stroke-width="1.5" stroke-linejoin="round"/>';
  AREA_KEYS.forEach((k, i) => { svg += dotAndLabel(k, i, balance[k], values[i], neglected && neglected.key === k); });
  const summary = AREA_KEYS.map(k => AREAS[k].nom + ': ' + (balance[k].actions.length
    ? (balance[k].scheduledNights ? balance[k].attendedNights + ' de ' + balance[k].scheduledNights + ' noches' : 'sin noches registradas')
    : 'sin acción')).join('; ');
  return '<svg class="rueda" viewBox="0 0 ' + WIDTH + ' ' + HEIGHT + '" role="img" aria-label="Rueda de vida, ' + BALANCE_WINDOW_DAYS + ' días. ' + esc(summary) + '">' + svg + '</svg>';
}

function dotAndLabel(key, i, area, value, highlighted){
  const A = AREAS[key], withoutActions = !area.actions.length;
  let svg = '';
  if(!withoutActions){
    const [x, y] = point(i, value);
    svg += '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="3.2" fill="' + A.color + '"/>';
  }
  const [lx, ly] = point(i, 1.14);
  const anchor = Math.abs(lx - CX) < 4 ? 'middle' : (lx > CX ? 'start' : 'end');
  const dy = i === 0 ? -4 : (i === 3 ? 12 : 4);
  return svg + '<text x="' + lx.toFixed(1) + '" y="' + (ly + dy).toFixed(1) + '" text-anchor="' + anchor + '" font-size="11" font-weight="' + (highlighted ? 700 : 600) + '" fill="' + (withoutActions ? 'var(--muted)' : A.color) + '">' +
    (highlighted ? '● ' : '') + A.nom + '</text>';
}
