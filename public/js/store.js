/* Estado de la cuenta en memoria y su persistencia.
   `state` es el perfil más `logs` (todos los días, ya fusionados desde los
   buckets mensuales). Es un único objeto que se modifica en sitio: los
   módulos lo importan y siempre ven el valor actual. Nada del motor debe
   correr antes de que loadAccount() haya resuelto. */

import { cloud, migrateFromLocalStorage } from './firebase.js';
import { localBackups } from './local-backups.js';
import { AFFIRMATIONS } from './content.js';
import { todayKey } from './dates.js';
import { SCHEMA_VERSION, migrateProfile, ensureGoalList } from './migrations.js';
import { toast } from './ui/dom.js';

function emptyState(){
  return { theme: 'light', actions: [], logs: {}, affirmations: AFFIRMATIONS.slice(), logros: [], goals: null, subs: {} };
}

export const state = emptyState();

/** Sesión actual y errores pendientes de mostrar en la pantalla de acceso. */
export const session = { user: null, authError: null, dataError: null };

/** Vacía el estado (al cerrar sesión o tras borrar todo) y aplica `fields`. */
export function resetState(fields = {}){
  Object.keys(state).forEach(k => delete state[k]);
  Object.assign(state, emptyState(), fields);
}

/* ----- Carga ----- */

/**
 * Carga la cuenta de session.user desde Firestore, aplica migraciones y guarda
 * si hizo falta. Devuelve { isNewAccount }. onRemoteChange se llama cuando otro
 * dispositivo cambia los datos.
 */
export async function loadAccount(onRemoteChange){
  const uid = session.user.uid;
  await migrateFromLocalStorage(uid);
  await cloud.attach(uid, () => { applyCloudData(); onRemoteChange(); });
  // Sin perfil en el servidor (attach lo confirma): cuenta recién creada.
  const isNewAccount = !cloud.profile;
  applyCloudData();
  if(!isNewAccount) await dailyLocalCopy();
  const goalListAdded = ensureGoalList(state);
  let migrated = true;
  if(isNewAccount) state.schemaVersion = SCHEMA_VERSION;   // nace en la versión actual
  else migrated = migrateProfile(state);
  if(migrated || goalListAdded) await save();
  return { isNewAccount };
}

function applyCloudData(){
  Object.assign(state, cloud.profile || {});
  state.logs = cloud.flatLogs();
}

/* ----- Guardado ----- */
let saveQueue = Promise.resolve();

/** Resuelve cuando terminan los guardados en curso. */
export function whenSaved(){ return saveQueue; }

/**
 * Único punto de escritura normal hacia Firestore: el perfil completo y solo los
 * días indicados (por defecto, hoy). El ritual nocturno pasa [ayer] cuando cierra
 * el día anterior. Las escrituras van en cola para no cruzarse. Si fallan, se
 * avisa en vez de dejar la pantalla como "guardada".
 */
export function save(days = [todayKey()]){
  if(!session.user) return;
  const write = async () => {
    try{
      await cloud.saveProfile({
        theme: state.theme, goals: state.goals, actions: state.actions,
        affirmations: state.affirmations, logros: state.logros, subs: state.subs,
        schemaVersion: state.schemaVersion
      });
      for(const day of days){
        if(state.logs[day] !== undefined) await cloud.saveDay(day, state.logs[day]);
      }
    }catch(e){
      toast('No se pudo guardar en la nube. Revisa tu conexión e intenta de nuevo.');
    }
  };
  saveQueue = saveQueue.then(write, write);
  return saveQueue;
}

/* ----- Formato de respaldo y copias locales ----- */
export const BACKUP_FORMAT = 1;

// Firestore devuelve Timestamps (p. ej. migratedFromLocalAt): se pasan a ISO
// para que el JSON sea legible y se pueda volver a importar.
function toPlain(value){
  if(value && typeof value.toDate === 'function') return value.toDate().toISOString();
  if(Array.isArray(value)) return value.map(toPlain);
  if(value && typeof value === 'object'){
    const out = {};
    Object.keys(value).forEach(k => { if(value[k] !== undefined) out[k] = toPlain(value[k]); });
    return out;
  }
  return value;
}

/** Respaldo completo de la cuenta: {app, formato, schemaVersion, exportadoEn, perfil, logs:{yyyy-MM:{días}}}. */
export function buildExport(){
  const profile = toPlain(Object.assign({}, state));
  delete profile.logs;
  const logs = {};
  Object.keys(state.logs).sort().forEach(d => { (logs[d.slice(0, 7)] ||= {})[d] = toPlain(state.logs[d]); });
  return { app: 'fenix', formato: BACKUP_FORMAT, schemaVersion: profile.schemaVersion || 0,
    exportadoEn: new Date().toISOString(), perfil: profile, logs };
}

/** Guarda una copia local del estado actual. Devuelve false si no se pudo. */
export async function saveLocalCopy(reason){
  try{ await localBackups.save(session.user.uid, todayKey(), reason, buildExport()); return true; }
  catch(e){ console.warn('No se pudo guardar la copia local', e); return false; }
}

// Una copia al día, y siempre una antes de migrar a un esquema nuevo.
async function dailyLocalCopy(){
  try{
    const previous = await localBackups.list(session.user.uid);
    if((state.schemaVersion || 0) < SCHEMA_VERSION) await saveLocalCopy('antes de migrar a v' + SCHEMA_VERSION);
    else if(!previous.length || previous[0].day !== todayKey()) await saveLocalCopy('diaria');
  }catch(e){ console.warn('Copia local no disponible', e); }
}
