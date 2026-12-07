/* Esquema del perfil y sus migraciones.
   schemaVersion vive en users/{uid}. Cada migración lleva el perfil de la
   versión N-1 a N y debe ser idempotente. Antes de migrar se guarda una copia
   local (store.js). Todo cambio al modelo de datos sube SCHEMA_VERSION y
   agrega aquí su migración. */

import { AFFIRMATIONS, MAX_HORIZON_YEARS, SUGGESTED_ACTIONS } from './content.js';

export const SCHEMA_VERSION = 4;

// Metas con las que nació la app: v1 les recupera el horizonte por nombre.
const SEED_GOAL_HORIZONS = {
  'Emprender un negocio que genere Q10,000 mensuales': 10,
  'Mejorar mi inglés para plazas internacionales': 2,
  'Ponerme en forma': 1,
  'Leer 6 libros al año': 1,
  'Dedicar tiempo a buscar la voluntad de Dios': 1,
  'Estar doblemente enamorados con mi esposa': 1,
  'Sacar un MBA en el INCAE': 5,
  'Comprar la casa de Vientos del Valle': 10,
  'Pasar más tiempo con mi mamá': 1,
  'Paseo mensual con toda la familia': 1
};
// Primera lista de afirmaciones: si un perfil la conserva intacta, se reemplaza por la actual.
const FIRST_AFFIRMATIONS = [
  'Me quiero a mí mismo y me acepto incondicionalmente.',
  'Soy responsable: soy el arquitecto de mi propio destino.',
  'Soy capaz de lograr lo que me propongo, con paz y con energía.'
];

const MIGRATIONS = {
  // v0 → v1: horizonte de las metas, goalId de las acciones y afirmaciones viejas.
  1(profile){
    const goals = profile.goals || [];
    goals.forEach(g => { if(g.hor == null) g.hor = SEED_GOAL_HORIZONS[g.name] || 1; });
    goals.forEach(g => { if(g.hor > MAX_HORIZON_YEARS) g.hor = MAX_HORIZON_YEARS; });   // antes se permitían 15 y 20 años
    (profile.actions || []).forEach(a => {
      if(a.goalId !== undefined) return;
      const suggested = SUGGESTED_ACTIONS.find(s => s.name === a.name);
      const goal = suggested && suggested.goal ? goals.find(g => g.name === suggested.goal) : null;
      a.goalId = goal ? goal.id : null;
    });
    if(!profile.affirmations || JSON.stringify(profile.affirmations) === JSON.stringify(FIRST_AFFIRMATIONS)){
      profile.affirmations = AFFIRMATIONS.slice();
    }
  },
  // v1 → v2: metas cerradas (`lograda` / `soltada`). Una meta cerrada nunca es la ⭐.
  2(profile){
    (profile.goals || []).forEach(g => { if(g.lograda || g.soltada) g.principal = false; });
  },
  // v2 → v3: las acciones son un menú sin tope y cada día guarda su elección
  // (`sel` en el día, hasta 5). El perfil no cambia.
  3(){},
  // v3 → v4: en vez de elegir cada día, cada acción está activa o guardada.
  // La última elección diaria pasa a ser el conjunto de activas. Lee los días
  // del estado (loadAccount migra `state`, que ya los trae).
  4(profile){
    const logs = profile.logs || {};
    const last = Object.keys(logs).filter(d => Array.isArray(logs[d].sel) && logs[d].sel.length).sort().pop();
    if(!last) return;
    (profile.actions || []).forEach(a => {
      if(logs[last].sel.includes(a.id)) delete a.guardada;
      else a.guardada = true;
    });
  }
};

/** Lleva el perfil a SCHEMA_VERSION. Devuelve true si cambió algo y hay que guardar. */
export function migrateProfile(profile){
  const from = profile.schemaVersion || 0;
  for(let v = from + 1; v <= SCHEMA_VERSION; v++) MIGRATIONS[v](profile);
  profile.schemaVersion = SCHEMA_VERSION;
  return from !== SCHEMA_VERSION;
}

/**
 * Perfiles anteriores a las metas múltiples tenían un solo campo `meta`.
 * Devuelve true si el perfil no tenía lista de metas (hay que guardar).
 */
export function ensureGoalList(profile){
  if(profile.goals) return false;
  profile.goals = [];
  if(profile.meta) profile.goals.unshift({ id: 'gm', name: profile.meta, area: 'personal', why: profile.porque || '', hor: 1, principal: true });
  return true;
}
