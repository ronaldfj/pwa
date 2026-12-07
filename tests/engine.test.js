// Tests del motor del método (reglas de CLAUDE.md). Correr con: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  streak, record, winStats, diagnose, isGovernorAtRisk, nightDay, nextStep, weekProgress,
  areaBalance, neglectedArea, fenixState, isMilestone, frequencyText, isScheduled,
  actionsOn, isActive, isLived, firstLogDay
} from '../public/js/engine.js';
import { addDays, daysBetween, todayKey } from '../public/js/dates.js';
import { affirmationPool, affirmationOfDay } from '../public/js/affirmations.js';
import { migrateProfile, SCHEMA_VERSION } from '../public/js/migrations.js';
import { AFFIRMATIONS } from '../public/js/content.js';

const TODAY = '2026-12-07';   // lunes
const night = (paz = 7, ener = 7, pct = 1, done = []) => ({ pm: { done, pct, grat: [], paz, ener } });
/** n noches seguidas terminando en `end` (inclusive). */
function nights(n, end, make = () => night()){
  const logs = {};
  for(let i = 0; i < n; i++) logs[addDays(end, -i)] = make(i);
  return logs;
}

test('racha: ritual suma, recuperación congela, día vacío corta (reglas 2–4)', () => {
  const logs = { '2026-12-01': night(), '2026-12-02': { rec: true }, '2026-12-03': { am: { roca: null } } };
  assert.equal(streak(logs, '2026-12-03'), 2);
  logs['2026-12-05'] = night();   // 04 vacío
  assert.equal(streak(logs, '2026-12-05'), 1);
  assert.equal(record(logs, '2026-12-05'), 2);
});

test('racha: hoy todavía vacío no corta', () => {
  const logs = nights(3, addDays(TODAY, -1));
  assert.equal(streak(logs, TODAY), 3);
  assert.equal(streak({}, TODAY), 0);
});

test('promedios: días vacíos no cuentan y pct null no entra al cumplimiento (regla 3)', () => {
  const logs = { [TODAY]: night(8, 6, 0.5), [addDays(TODAY, -2)]: night(6, 4, null) };
  assert.deepEqual(winStats(logs, TODAY), { n: 2, cump: 50, paz: 7, ener: 5 });
});

test('diagnóstico: calibrando con menos de 5 noches (regla 7)', () => {
  assert.equal(diagnose(nights(4, TODAY), TODAY).state, 'calibrando');
});

test('diagnóstico: los cuatro cuadrantes', () => {
  assert.equal(diagnose(nights(7, TODAY, () => night(8, 8, 1)), TODAY).state, 'enmarcha');
  assert.equal(diagnose(nights(7, TODAY, () => night(4, 8, 1)), TODAY).state, 'quemandose');
  assert.equal(diagnose(nights(7, TODAY, () => night(8, 8, 0.2)), TODAY).state, 'aladeriva');
  assert.equal(diagnose(nights(7, TODAY, () => night(4, 4, 0.2)), TODAY).state, 'apagado');
});

test('diagnóstico: caída de 2 puntos vs. la semana previa es riesgo', () => {
  const logs = nights(14, TODAY, i => i < 7 ? night(7, 8) : night(9, 8));
  const d = diagnose(logs, TODAY);
  assert.equal(d.trendPaz, -2);
  assert.equal(d.state, 'quemandose');
});

test('veto de gobernadores: basta la última noche bajo 5 (regla 1)', () => {
  assert.equal(isGovernorAtRisk({ [TODAY]: night(9, 4) }, TODAY), true);
  assert.equal(isGovernorAtRisk({ [addDays(TODAY, -1)]: night(8, 8) }, TODAY), false);
});

test('corte de medianoche: antes de las 4:00 la noche cierra ayer', () => {
  const at = h => new Date(2026, 11, 7, h);
  assert.equal(nightDay({}, at(2)), '2026-12-06');
  assert.equal(nextStep({}, at(2)), 'pm-ayer');
  assert.equal(nightDay({ '2026-12-06': night() }, at(2)), TODAY);
  assert.equal(nextStep({}, at(9)), 'am');
  assert.equal(nextStep({}, at(16)), 'pm');
  assert.equal(nextStep({ [TODAY]: night() }, at(22)), 'cerrado');
  assert.equal(nextStep({ [TODAY]: { rec: true } }, at(22)), 'rec');
});

test('acciones semanales: solo cuentan los días que les tocan', () => {
  const weekly = { id: 'a', days: [1] };   // lunes
  assert.equal(isScheduled(weekly, TODAY), true);
  assert.equal(isScheduled(weekly, addDays(TODAY, 1)), false);
  assert.equal(frequencyText(weekly), 'semanal · lun');
  assert.equal(frequencyText({ days: [1, 3, 5] }), '3× semana · lun, mié, vie');
  const logs = { [TODAY]: night(7, 7, 1, ['a']), [addDays(TODAY, -1)]: night() };
  assert.deepEqual(weekProgress(logs, [weekly], TODAY), { done: 1, total: 1 });
});

test('acciones del día: las activas que tocan ese día; las guardadas no (regla 5)', () => {
  const plan = [{ id: 'a' }, { id: 'b', guardada: true }, { id: 'm', days: [1] }, { id: 'c' }, { id: 'd' }, { id: 'e' }, { id: 'f' }];
  const ids = list => list.map(a => a.id).join('');
  assert.equal(ids(actionsOn(plan, TODAY)), 'amcdef');   // lunes; más de 5 activas se permite (solo se avisa)
  assert.equal(ids(actionsOn(plan, addDays(TODAY, 1))), 'acdef');
  assert.equal(isActive(plan[1]), false);
});

test('una noche cerrada conserva sus acciones aunque después se activen o guarden otras', () => {
  const plan = [{ id: 'a', guardada: true }, { id: 'b' }];
  const logs = { [TODAY]: { sel: ['a'], ...night(7, 7, 1, ['a']) }, [addDays(TODAY, -1)]: { sel: ['a'] } };
  assert.equal(actionsOn(plan, TODAY, logs).map(a => a.id).join(''), 'a');
  assert.equal(actionsOn(plan, addDays(TODAY, -1), logs).map(a => a.id).join(''), 'b');   // sin noche, `sel` no cuenta
});

test('migración v4: la última elección diaria pasa a ser las activas', () => {
  const profile = { schemaVersion: 3, actions: [{ id: 'a' }, { id: 'b' }, { id: 'c', guardada: true }],
    logs: { '2026-12-01': { sel: ['b'] }, '2026-12-05': { sel: ['a', 'c'] } } };
  migrateProfile(profile);
  assert.deepEqual(profile.actions.map(isActive), [true, false, true]);
});

test('un día con solo la elección de acciones no es un registro', () => {
  const logs = nights(3, addDays(TODAY, -1));
  logs[TODAY] = { sel: ['a'] };
  assert.equal(streak(logs, TODAY), 3);
  assert.equal(isLived(logs[TODAY]), false);
  assert.equal(firstLogDay({ [addDays(TODAY, -9)]: { sel: ['a'] }, [TODAY]: night() }), TODAY);
});

test('avance de la semana: cuenta contra las acciones de cada noche', () => {
  const menu = [{ id: 'a', goalId: 'g' }, { id: 'b', goalId: 'g' }, { id: 'c' }];
  const logs = { [TODAY]: { sel: ['a', 'c'], ...night(7, 7, 1, ['a', 'c']) } };
  assert.deepEqual(weekProgress(logs, menu, TODAY, a => a.goalId === 'g'), { done: 1, total: 1 });
});

test('balance: el área sin atención se nombra; la recuperación no es descuido', () => {
  const actions = [{ id: 'f', area: 'fisica' }, { id: 'p', area: 'personal' }];
  const logs = nights(5, TODAY, () => night(7, 7, 0.5, ['p']));
  const neglected = neglectedArea(areaBalance(logs, actions, TODAY));
  assert.equal(neglected.key, 'fisica');
  assert.equal(neglected.daysWithout, 5);
  const resting = nights(5, TODAY, () => ({ rec: true }));
  assert.equal(neglectedArea(areaBalance(resting, actions, TODAY)), null);
});

test('fénix: la etapa crece con los días vividos y la llama se apaga sin registros', () => {
  assert.equal(fenixState({}, TODAY).stage.id, 'huevo');
  assert.equal(fenixState(nights(14, TODAY), TODAY).stage.id, 'joven');
  const old = nights(3, addDays(TODAY, -10));
  assert.equal(fenixState(old, TODAY).flame, 'brasa');
  assert.equal(fenixState(old, TODAY).stage.id, 'cria');   // nunca retrocede
});

test('hitos de racha', () => {
  assert.deepEqual([3, 7, 14, 30, 60, 100, 200, 5, 150].map(isMilestone), [true, true, true, true, true, true, true, false, false]);
});

test('fechas: día local, sin UTC', () => {
  assert.equal(todayKey(new Date(2026, 0, 5, 23, 59)), '2026-01-05');
  assert.equal(addDays('2026-03-01', -1), '2026-02-28');
  assert.equal(daysBetween('2026-11-01', '2026-11-08'), 7);   // cruza el cambio de horario en EE. UU.
});

test('afirmaciones: la frase vieja se traduce y no se duplica; rotación diaria completa', () => {
  const pool = affirmationPool(['Me quiero a mí mismo.', 'Propia']);
  assert.equal(pool.filter(a => a === 'Me quiero y me respeto.').length, 1);
  assert.ok(!pool.includes('Me quiero a mí mismo.'));
  assert.equal(pool.length, AFFIRMATIONS.length + 1);
  const seen = new Set(Array.from({ length: pool.length }, (_, i) => affirmationOfDay(pool, new Date(2026, 0, 1 + i))));
  assert.equal(seen.size, pool.length);
});

test('migraciones: llevan un perfil v0 a la versión actual y son idempotentes', () => {
  const profile = { goals: [{ id: 'g', name: 'Ponerme en forma', lograda: '2026-01-01', principal: true }, { id: 'h', name: 'X', hor: 20 }],
    actions: [{ id: 'a', name: 'Caminata de 30 minutos' }] };
  assert.equal(migrateProfile(profile), true);
  assert.equal(profile.schemaVersion, SCHEMA_VERSION);
  assert.equal(profile.goals[0].hor, 1);
  assert.equal(profile.goals[0].principal, false);
  assert.equal(profile.goals[1].hor, 10);
  assert.equal(profile.actions[0].goalId, 'g');
  const snapshot = JSON.stringify(profile);
  assert.equal(migrateProfile(profile), false);
  assert.equal(JSON.stringify(profile), snapshot);
});
