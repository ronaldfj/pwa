/* Fechas. El "día" de Fénix es SIEMPRE el día local del usuario, con clave
   'yyyy-MM-dd'. Nunca se usa UTC para decidir a qué día pertenece algo. */

export const MONTHS_SHORT = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
export const WEEKDAY_NAMES = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];   // índice = Date.getDay()
export const WEEKDAY_FULL_NAMES = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
export const WEEKDAY_LETTERS = ['D', 'L', 'M', 'X', 'J', 'V', 'S'];
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];   // la semana se muestra de lunes a domingo

const MS_PER_DAY = 86400000;

function parts(key){ return key.split('-').map(Number); }

/** Clave local 'yyyy-MM-dd' de una fecha (por defecto, ahora). */
export function todayKey(date = new Date()){
  return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0');
}

export function addDays(key, n){
  const [y, m, d] = parts(key);
  return todayKey(new Date(y, m - 1, d + n));
}

/** Días de `from` a `to`. Date.UTC es solo aritmética sobre la clave: inmune a cambios de horario. */
export function daysBetween(from, to){
  const [y1, m1, d1] = parts(from), [y2, m2, d2] = parts(to);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / MS_PER_DAY);
}

/** Número de día desde 1970 para una fecha local: sirve para rotar contenido día a día. */
export function dayNumber(date = new Date()){
  return Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / MS_PER_DAY);
}

export function weekdayOf(key){
  const [y, m, d] = parts(key);
  return new Date(y, m - 1, d).getDay();
}

/** '7 dic 2026' */
export function formatDayShort(key){
  const [y, m, d] = parts(key);
  return d + ' ' + MONTHS_SHORT[m - 1] + ' ' + y;
}

/** '7 dic 2026 · 09:05' a partir de un ISO. */
export function formatMoment(iso){
  const d = new Date(iso);
  return formatDayShort(todayKey(d)) + ' · ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
}

function monthsSince(key, now = new Date()){
  const [y, m, d] = parts(key);
  let months = (now.getFullYear() - y) * 12 + (now.getMonth() - (m - 1));
  if(now.getDate() < d) months--;
  return Math.max(0, months);
}

/** 'esta semana', 'hace 3 meses', 'hace 1 año 2m'. */
export function elapsedText(key){
  const m = monthsSince(key);
  if(m < 1) return 'esta semana';
  if(m < 12) return 'hace ' + m + ' ' + (m === 1 ? 'mes' : 'meses');
  const years = Math.floor(m / 12), rest = m % 12;
  return 'hace ' + years + (years === 1 ? ' año' : ' años') + (rest ? ' ' + rest + 'm' : '');
}
