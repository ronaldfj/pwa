/* Motor del método. Funciones puras: reciben `logs` ({'yyyy-MM-dd': día}) y
   `actions` y no tocan ni el DOM ni Firestore, así que se prueban en Node
   (tests/engine.test.js). Las reglas que implementan están en CLAUDE.md. */

import { addDays, daysBetween, todayKey, weekdayOf, WEEK_ORDER, WEEKDAY_NAMES } from './dates.js';
import { AREA_KEYS } from './content.js';

/* ----- Umbrales (regla 1: los gobernadores mandan) ----- */
const MIN_NIGHTS_TO_DIAGNOSE = 5;   // <5 noches en 7 días = "calibrando" (regla 7)
export const GOVERNOR_RISK = 5;            // paz o energía por debajo = riesgo
export const GOVERNOR_WARNING = 6.5;       // por debajo, sin llegar a riesgo = alerta visual
export const TREND_RISK = -2;              // caída vs. semana previa que dispara riesgo
export const TREND_WARNING = -1;           // caída menor: solo alerta visual
const HIGH_COMPLETION = 70;         // % de cumplimiento en 7 días que cuenta como alto
export const MAX_ACTIONS_PER_DAY = 5;      // regla 5: acciones de un mismo día (el menú no tiene tope)

/* ----- Acciones de cada día ----- */
// state.actions es el menú: no tiene tope. Cada día tocan hasta 5 (regla 5):
// las elegidas ese día (`sel` del día); si no eligió, las de su última
// elección; si nunca eligió, las primeras 5 que tocan por sus días.

// action.days: días en que está disponible (numeración de Date.getDay, 0 = domingo).
// Ausente = diaria; así las acciones creadas antes de este campo siguen igual.
export function isScheduled(action, day){
  return !action.days || action.days.includes(weekdayOf(day));
}
/** Acciones del menú disponibles ese día según sus días. */
export function availableOn(actions, day){
  return actions.filter(a => isScheduled(a, day));
}
/** La elección más reciente en o antes de `day` ([ids]), o null si nunca eligió. */
function lastSelection(logs, day){
  let latest = null;
  for(const d in logs) if(d <= day && logs[d].sel && (!latest || d > latest)) latest = d;
  return latest ? logs[latest].sel : null;
}
/** Acciones que tocan ese día: el denominador de todo cumplimiento. */
export function actionsOn(actions, day, logs = {}){
  const chosen = logs[day] && logs[day].sel;
  if(chosen) return actions.filter(a => chosen.includes(a.id)).slice(0, MAX_ACTIONS_PER_DAY);
  const available = availableOn(actions, day), last = lastSelection(logs, day);
  const repeated = last ? available.filter(a => last.includes(a.id)) : [];
  return (repeated.length ? repeated : available).slice(0, MAX_ACTIONS_PER_DAY);
}
/** 'diaria', 'semanal · lun' o '3× semana · lun, mié, vie'. */
export function frequencyText(action){
  if(!action.days) return 'diaria';
  const names = WEEK_ORDER.filter(d => action.days.includes(d)).map(d => WEEKDAY_NAMES[d]).join(', ');
  return (action.days.length === 1 ? 'semanal' : action.days.length + '× semana') + ' · ' + names;
}

/* ----- Racha (regla 4: se calcula, nunca se guarda) ----- */
export function firstLogDay(logs){
  const days = Object.keys(logs).filter(d => isLived(logs[d])).sort();
  return days.length ? days[0] : null;
}
function hasRitual(day){ return !!day && !!(day.am || day.pm); }
/** Día con ritual o recuperación. Un día con solo la elección de acciones no cuenta. */
export function isLived(day){ return !!(day && (day.am || day.pm || day.rec)); }

// Recorre el historial: recuperación congela, ritual suma, día vacío corta (reglas 2 y 3).
function walkStreak(logs, from, to){
  let current = 0, best = 0;
  for(let d = from; d <= to; d = addDays(d, 1)){
    const day = logs[d];
    if(day && day.rec) continue;
    if(hasRitual(day)){ current++; best = Math.max(best, current); }
    else current = 0;
  }
  return { current, best };
}

/** Racha actual. Si `upTo` (hoy) sigue vacío no corta: el día no ha terminado. */
export function streak(logs, upTo){
  const start = firstLogDay(logs);
  if(!start) return 0;
  const end = (!isLived(logs[upTo]) && upTo > start) ? addDays(upTo, -1) : upTo;
  return walkStreak(logs, start, end).current;
}
/** Racha más larga del historial hasta `upTo`. */
export function record(logs, upTo){
  const start = firstLogDay(logs);
  return start ? walkStreak(logs, start, upTo).best : 0;
}

/* ----- Ventana de 7 días y diagnóstico ----- */
// Promedios de los 7 días que terminan en (endDay - offset). Solo cuentan las
// noches registradas (regla 3). Una noche con pct null (no tocaba ninguna
// acción) cuenta para los gobernadores pero no para el cumplimiento.
export function winStats(logs, endDay, offset = 0){
  let nights = 0, withCompletion = 0, completion = 0, paz = 0, ener = 0;
  for(let i = 0; i < 7; i++){
    const day = logs[addDays(endDay, -offset - i)];
    if(!(day && day.pm)) continue;
    nights++; paz += day.pm.paz; ener += day.pm.ener;
    if(typeof day.pm.pct === 'number'){ withCompletion++; completion += day.pm.pct; }
  }
  if(!nights) return { n: 0 };
  return {
    n: nights,
    cump: withCompletion ? Math.round(completion / withCompletion * 100) : null,
    paz: round1(paz / nights),
    ener: round1(ener / nights)
  };
}
function round1(x){ return Math.round(x * 10) / 10; }
function trend(current, previous){ return round1(current - previous); }

/**
 * Estado de la semana: calibrando | enmarcha | quemandose | aladeriva | apagado.
 * La tendencia solo se calcula si la semana previa también tiene datos suficientes.
 */
export function diagnose(logs, endDay){
  const week = winStats(logs, endDay, 0);
  if(week.n < MIN_NIGHTS_TO_DIAGNOSE) return { state: 'calibrando', week, trendPaz: null, trendEner: null };
  const prev = winStats(logs, endDay, 7);
  const hasTrend = prev.n >= MIN_NIGHTS_TO_DIAGNOSE;
  const trendPaz = hasTrend ? trend(week.paz, prev.paz) : null;
  const trendEner = hasTrend ? trend(week.ener, prev.ener) : null;
  const atRisk = week.paz < GOVERNOR_RISK || week.ener < GOVERNOR_RISK
    || (hasTrend && (trendPaz <= TREND_RISK || trendEner <= TREND_RISK));
  // cump null: en toda la semana no tocaba nada, no hubo nada que incumplir.
  const high = week.cump === null || week.cump >= HIGH_COMPLETION;
  const state = high ? (atRisk ? 'quemandose' : 'enmarcha') : (atRisk ? 'apagado' : 'aladeriva');
  return { state, week, trendPaz, trendEner };
}

/**
 * Veto de los gobernadores para cualquier sugerencia (regla 1). Más conservador
 * que diagnose(): no espera calibración, y basta una última noche bajo el umbral.
 */
export function isGovernorAtRisk(logs, today){
  const week = winStats(logs, today, 0);
  if(week.n){
    if(week.paz < GOVERNOR_RISK || week.ener < GOVERNOR_RISK) return true;
    const prev = winStats(logs, today, 7);
    if(prev.n >= MIN_NIGHTS_TO_DIAGNOSE
      && (trend(week.paz, prev.paz) <= TREND_RISK || trend(week.ener, prev.ener) <= TREND_RISK)) return true;
  }
  for(let i = 0; i < 2; i++){
    const day = logs[addDays(today, -i)];
    if(day && day.pm) return day.pm.paz < GOVERNOR_RISK || day.pm.ener < GOVERNOR_RISK;
  }
  return false;
}

/**
 * Acciones cumplidas / que tocaban en las noches registradas de los últimos 7
 * días. `include` limita la cuenta (p. ej. a las acciones de una meta).
 */
export function weekProgress(logs, actions, endDay, include = () => true){
  let done = 0, total = 0;
  for(let i = 0; i < 7; i++){
    const d = addDays(endDay, -i), day = logs[d];
    if(!(day && day.pm)) continue;
    actionsOn(actions, d, logs).filter(include).forEach(a => {
      total++;
      if(day.pm.done && day.pm.done.includes(a.id)) done++;
    });
  }
  return { done, total };
}

/* ----- Siguiente paso del día ----- */
// Antes de esta hora, el ritual nocturno cierra el día anterior si quedó sin
// noche: quien se acuesta a la 1:00 sigue viviendo "su" día.
export const NIGHT_CUTOFF_HOUR = 4;
// Hasta esta hora, sin mañana registrada, el paso principal es el ritual de mañana.
const MORNING_END_HOUR = 15;

const isClosed = day => !!(day && (day.pm || day.rec));

/** Día que cierra el ritual nocturno abierto en `now`: hoy, o ayer antes de las 4:00. */
export function nightDay(logs, now = new Date()){
  const today = todayKey(now);
  if(now.getHours() < NIGHT_CUTOFF_HOUR){
    const yesterday = addDays(today, -1);
    if(!isClosed(logs[yesterday]) && !isClosed(logs[today])) return yesterday;
  }
  return today;
}
/** 'am' | 'pm' | 'pm-ayer' | 'cerrado' | 'rec' */
export function nextStep(logs, now = new Date()){
  const today = todayKey(now), day = logs[today] || {};
  if(day.pm) return 'cerrado';
  if(day.rec) return 'rec';
  if(nightDay(logs, now) !== today) return 'pm-ayer';
  if(!day.am && now.getHours() < MORNING_END_HOUR) return 'am';
  return 'pm';
}

/* ----- Balance de áreas (espejo, no juez) ----- */
export const BALANCE_WINDOW_DAYS = 14;
const MIN_DAYS_NEGLECTED = 3;        // desde aquí un área se nombra como la más descuidada
const MIN_MISSED_NIGHTS = 2;         // noches registradas en que le tocaba y no se hizo
const MAX_DAYS_BACK = 400;           // tope del recorrido hacia atrás

/**
 * Por área: en cuántas noches registradas de la ventana tocaba algo y en cuántas
 * se atendió, y cuántos días lleva sin atención. La recuperación no es descuido.
 */
export function areaBalance(logs, actions, today){
  const result = {};
  AREA_KEYS.forEach(key => {
    const areaActions = actions.filter(a => a.area === key);
    result[key] = { key, actions: areaActions, ids: new Set(areaActions.map(a => a.id)),
      scheduledNights: 0, attendedNights: 0, lastDone: null, daysWithout: 0, missedNights: 0, ratio: null };
  });
  const withActions = AREA_KEYS.map(k => result[k]).filter(r => r.actions.length);
  const attended = (r, day) => (day.pm.done || []).some(id => r.ids.has(id));
  const dayActions = new Map();   // día → ids que tocaban (se calcula una vez por día)
  const hadSomething = (r, d) => {
    if(!dayActions.has(d)) dayActions.set(d, new Set(actionsOn(actions, d, logs).map(a => a.id)));
    return r.actions.some(a => dayActions.get(d).has(a.id));
  };

  for(let i = 0; i < BALANCE_WINDOW_DAYS; i++){
    const d = addDays(today, -i), day = logs[d];
    if(!(day && day.pm)) continue;
    withActions.forEach(r => {
      const done = attended(r, day);
      if(done || hadSomething(r, d)){ r.scheduledNights++; if(done) r.attendedNights++; }
    });
  }

  // Días desde la última acción cumplida. Hoy solo cuenta si ya se cerró la noche.
  const start = firstLogDay(logs);
  if(start) withActions.forEach(r => {
    for(let i = 0, d = today; i < MAX_DAYS_BACK && d >= start; i++, d = addDays(d, -1)){
      const day = logs[d];
      if(day && day.pm && attended(r, day)){ r.lastDone = d; break; }
      if(d === today && !(day && day.pm)) continue;
      if(!(day && day.rec)) r.daysWithout++;
      if(day && day.pm && hadSomething(r, d)) r.missedNights++;
    }
  });
  AREA_KEYS.forEach(k => { const r = result[k]; r.ratio = r.scheduledNights ? r.attendedNights / r.scheduledNights : null; });
  return result;
}

/** El área con acciones que lleva más días sin atención, o null. Empate: orden de AREAS. */
export function neglectedArea(balance){
  const candidates = AREA_KEYS.map(k => balance[k]).filter(r =>
    r.actions.length && r.daysWithout >= MIN_DAYS_NEGLECTED && r.missedNights >= MIN_MISSED_NIGHTS);
  candidates.sort((x, y) => y.daysWithout - x.daysWithout || y.missedNights - x.missedNights);
  return candidates[0] || null;
}
export function neglectText(r){
  return (r.lastDone === null || r.daysWithout > BALANCE_WINDOW_DAYS)
    ? 'sin atención en los últimos ' + BALANCE_WINDOW_DAYS + ' días'
    : r.daysWithout + ' días sin atención';
}

/* ----- Fénix evolutivo (derivado, nunca guardado) ----- */
// Etapa: total de días con ritual o recuperación (nunca retrocede; el descanso cuenta).
// Llama: días desde el último registro; se apaga a brasa sin culpa.
const FENIX_STAGES = [
  { min: 0, id: 'huevo', nom: 'Huevo' },
  { min: 3, id: 'cria', nom: 'Cría' },
  { min: 14, id: 'joven', nom: 'Joven' },
  { min: 45, id: 'fenix', nom: 'Fénix en llamas' }
];
const FLAME_DIM_DAYS = 2, FLAME_EMBER_DAYS = 7;
const STREAK_MILESTONES = [3, 7, 14, 30, 60, 100];


export function fenixState(logs, today){
  const lived = Object.keys(logs).filter(d => d <= today && isLived(logs[d])).sort();
  const days = lived.length;
  let stageIndex = 0;
  FENIX_STAGES.forEach((s, i) => { if(days >= s.min) stageIndex = i; });
  const gap = days ? daysBetween(lived[days - 1], today) : null;
  const flame = gap === null || gap < FLAME_DIM_DAYS ? 'viva' : gap < FLAME_EMBER_DAYS ? 'tenue' : 'brasa';
  const next = FENIX_STAGES[stageIndex + 1] || null;
  return { days, stageIndex, stage: FENIX_STAGES[stageIndex], flame, next, daysToNext: next ? next.min - days : 0 };
}

/** Hitos de racha: 3, 7, 14, 30, 60, 100 y cada 100. */
export function isMilestone(n){
  return STREAK_MILESTONES.includes(n) || (n > 100 && n % 100 === 0);
}
