/* Metas: consultas y cierre. Una meta se cierra como `lograda` (con
   celebración) o `soltada` (sin culpa); las cerradas quedan en el historial
   pero salen de todo lo activo: ⭐, selector de metas, listas por horizonte. */

import { state } from './store.js';
import { todayKey, formatDayShort } from './dates.js';

export const isActiveGoal = g => !g.lograda && !g.soltada;
export const activeGoals = () => (state.goals || []).filter(isActiveGoal);
export const goalById = id => (state.goals || []).find(g => g.id === id) || null;
export const goalByName = name => activeGoals().find(g => g.name === name) || null;
/** La meta principal ⭐ (regla 6: una sola a la vez), o null. */
export const mainGoal = () => activeGoals().find(g => g.principal) || null;

const achievementOf = g => 'Meta lograda: ' + g.name + ' (' + formatDayShort(g.lograda) + ')';

/**
 * Cierra la meta (how = 'lograda' | 'soltada'): deja de ser ⭐ y sus acciones
 * pasan a hábito de vida. Devuelve los ids de esas acciones, para poder deshacer.
 */
export function closeGoal(goal, how){
  goal[how] = todayKey();
  goal.principal = false;
  const actionIds = state.actions.filter(a => a.goalId === goal.id).map(a => a.id);
  state.actions.forEach(a => { if(a.goalId === goal.id) a.goalId = null; });
  if(how === 'lograda') state.logros.push(achievementOf(goal));
  return actionIds;
}

/** Vuelve a abrir una meta cerrada; si era lograda, quita su logro. */
export function reopenGoal(goal){
  if(goal.lograda){
    const i = state.logros.lastIndexOf(achievementOf(goal));
    if(i >= 0) state.logros.splice(i, 1);
  }
  delete goal.lograda;
  delete goal.soltada;
}
