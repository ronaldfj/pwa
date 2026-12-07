/* Respaldo: descargar, validar e importar (fusionando).
   Importar nunca borra ni cambia lo existente: solo agrega lo que falta,
   respetando una sola meta ⭐. */

import { state, BACKUP_FORMAT, buildExport, saveLocalCopy, whenSaved } from './store.js';
import { cloud } from './firebase.js';
import { AREAS, MAX_HORIZON_YEARS } from './content.js';
import { isLived } from './engine.js';
import { SCHEMA_VERSION } from './migrations.js';
import { todayKey } from './dates.js';
import { isStandalone } from './device.js';
import { toast } from './ui/dom.js';

export const MAX_BACKUP_BYTES = 5 * 1024 * 1024;
const MAX_TEXT = 2000, MAX_ID = 64, MAX_DAY_ACTIONS = 100;
const DAY_KEY = /^20[2-9][0-9]-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/;

/* ----- Descargar ----- */

/**
 * Descarga un JSON. En la PWA anclada de iPhone, <a download> no guarda el
 * archivo: ahí se usa la hoja de compartir ("Guardar en Archivos"). Llamar
 * dentro del toque del usuario, sin awaits previos, o Safari rechaza share().
 * Devuelve false si el usuario canceló.
 */
export async function downloadJSON(data, fileName){
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  if(isStandalone() && navigator.canShare){
    const file = new File([blob], fileName, { type: 'application/json' });
    if(navigator.canShare({ files: [file] })){
      try{ await navigator.share({ files: [file], title: 'Respaldo de Fénix' }); return true; }
      catch(e){ if(e && e.name === 'AbortError') return false; }
    }
  }
  const url = URL.createObjectURL(blob), link = document.createElement('a');
  link.href = url; link.download = fileName;
  document.body.appendChild(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return true;
}

export function downloadBackup(){
  return downloadJSON(buildExport(), 'fenix-respaldo-' + todayKey() + '.json');
}

/* ----- Validar ----- */
const text = v => typeof v === 'string' ? v.slice(0, MAX_TEXT) : '';
const texts = v => (Array.isArray(v) ? v : []).filter(x => typeof x === 'string' && x.trim()).map(x => x.slice(0, MAX_TEXT));
const area = v => AREAS[v] ? v : 'personal';
const isDay = v => typeof v === 'string' && DAY_KEY.test(v);
const isScale = v => Number.isInteger(v) && v >= 1 && v <= 10;

function validGoal(g){
  const goal = { id: g.id.slice(0, MAX_ID), name: text(g.name), area: area(g.area), why: text(g.why),
    hor: Math.min(MAX_HORIZON_YEARS, Math.max(1, parseInt(g.hor) || 1)), principal: g.principal === true };
  if(typeof g.plan === 'string') goal.plan = text(g.plan);
  if(isDay(g.created)) goal.created = g.created;
  if(isDay(g.lograda)) goal.lograda = g.lograda;
  else if(isDay(g.soltada)) goal.soltada = g.soltada;
  if(goal.lograda || goal.soltada) goal.principal = false;
  return goal;
}

function validAction(a){
  const action = { id: a.id.slice(0, MAX_ID), name: text(a.name), area: area(a.area), goalId: typeof a.goalId === 'string' ? a.goalId : null };
  if(a.guardada === true) action.guardada = true;
  if(Array.isArray(a.days)){
    const days = [...new Set(a.days.filter(x => Number.isInteger(x) && x >= 0 && x <= 6))].sort();
    if(days.length && days.length < 7) action.days = days;
  }
  return action;
}

/** Un día del respaldo, normalizado, o null si es ilegible. */
function validDay(log){
  const day = {};
  if(log.rec === true) day.rec = true;
  if(log.am && typeof log.am === 'object') day.am = { roca: typeof log.am.roca === 'string' ? log.am.roca : null };
  if(log.pm && typeof log.pm === 'object' && !day.rec){
    const pm = log.pm;
    if(!isScale(pm.paz) || !isScale(pm.ener)) return null;
    day.pm = { done: texts(pm.done), pct: (typeof pm.pct === 'number' && pm.pct >= 0 && pm.pct <= 1) ? pm.pct : null,
      grat: texts(pm.grat).slice(0, 3), paz: pm.paz, ener: pm.ener };
    // Las acciones que tocaban esa noche (`sel`): solo tienen sentido con la noche.
    if(Array.isArray(log.sel)) day.sel = texts(log.sel).map(id => id.slice(0, MAX_ID)).slice(0, MAX_DAY_ACTIONS);
  }
  return (day.rec || day.am || day.pm) ? day : null;
}

const withIdAndName = x => x && typeof x.id === 'string' && typeof x.name === 'string';

/**
 * Valida y normaliza un respaldo sin confiar en nada del archivo: cada campo se
 * revisa por tipo y rango antes de llegar a Firestore.
 * Devuelve {error} o {profile, days, discarded}.
 */
export function validateBackup(data){
  if(!data || data.app !== 'fenix' || typeof data.perfil !== 'object' || !data.perfil) return { error: 'Este archivo no es un respaldo de Fénix.' };
  if(data.formato !== BACKUP_FORMAT) return { error: 'Formato de respaldo desconocido.' };
  if((data.schemaVersion || 0) > SCHEMA_VERSION) return { error: 'El respaldo viene de una versión más nueva de Fénix. Actualiza la app e intenta de nuevo.' };
  const p = data.perfil;
  const subs = {};
  if(p.subs && typeof p.subs === 'object') Object.keys(p.subs).forEach(d => {
    const n = p.subs[d];
    if(DAY_KEY.test(d) && Number.isInteger(n) && n > 0) subs[d] = Math.min(n, 999);
  });
  const days = {};
  let discarded = 0;
  const months = data.logs && typeof data.logs === 'object' ? data.logs : {};
  Object.keys(months).forEach(month => {
    const entries = months[month];
    if(!entries || typeof entries !== 'object') return;
    Object.keys(entries).forEach(d => {
      const log = entries[d];
      const day = (DAY_KEY.test(d) && d.slice(0, 7) === month && log && typeof log === 'object') ? validDay(log) : null;
      if(day) days[d] = day; else discarded++;
    });
  });
  return {
    profile: {
      goals: (Array.isArray(p.goals) ? p.goals : []).filter(withIdAndName).map(validGoal),
      actions: (Array.isArray(p.actions) ? p.actions : []).filter(withIdAndName).map(validAction),
      logros: texts(p.logros), affirmations: texts(p.affirmations), subs
    },
    days, discarded
  };
}

/* ----- Fusionar ----- */

/**
 * Calcula la fusión sin aplicarla: lo que ya está en la cuenta siempre gana.
 * Devuelve {profile, newDays, report} para mostrar la vista previa.
 */
export function mergeBackup(backup){
  const report = { metas: 0, acciones: 0, logros: 0, dias: 0, diasConservados: 0 };
  const goals = (state.goals || []).slice(), goalIds = new Set(goals.map(g => g.id));
  let hasMain = goals.some(g => g.principal);
  backup.profile.goals.forEach(g => {
    if(goalIds.has(g.id)) return;
    const goal = Object.assign({}, g);
    if(goal.principal){ if(hasMain) goal.principal = false; else hasMain = true; }   // regla 6
    goals.push(goal); goalIds.add(goal.id); report.metas++;
  });
  const actions = state.actions.slice(), actionIds = new Set(actions.map(a => a.id));
  backup.profile.actions.forEach(a => {
    if(actionIds.has(a.id)) return;
    const action = Object.assign({}, a);
    if(action.goalId && !goalIds.has(action.goalId)) action.goalId = null;
    actions.push(action); actionIds.add(action.id); report.acciones++;
  });
  const logros = state.logros.slice();
  backup.profile.logros.forEach(l => { if(!logros.includes(l)){ logros.push(l); report.logros++; } });
  const affirmations = state.affirmations.slice();
  backup.profile.affirmations.forEach(a => { if(!affirmations.includes(a)) affirmations.push(a); });
  const subs = Object.assign({}, state.subs);
  Object.keys(backup.profile.subs).forEach(d => { subs[d] = Math.max(subs[d] || 0, backup.profile.subs[d]); });
  const newDays = {};
  Object.keys(backup.days).forEach(d => {
    if(isLived(state.logs[d])) report.diasConservados++;   // un día con solo la elección de acciones (v3) cede
    else { newDays[d] = backup.days[d]; report.dias++; }
  });
  return { profile: { goals, actions, logros, affirmations, subs }, newDays, report };
}

/** Escribe la fusión (con copia local previa) y la aplica al estado. Devuelve true si se importó. */
export async function applyMerge(merge){
  if(!await saveLocalCopy('antes de importar')){
    if(!confirm('No se pudo guardar la copia local previa. ¿Importar de todos modos? Lo existente no se borra.')) return false;
  }
  await whenSaved();   // que no se cruce con un guardado en curso
  try{ await cloud.importMerge(Object.assign({}, merge.profile, { schemaVersion: SCHEMA_VERSION }), merge.newDays); }
  catch(e){ console.error('importMerge falló', e); toast('No se pudo importar. Revisa tu conexión e intenta de nuevo.'); return false; }
  Object.assign(state, merge.profile);
  Object.assign(state.logs, merge.newDays);
  return true;
}
