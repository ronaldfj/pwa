/* Qué afirmación se muestra en el ritual de mañana y en Sustituir. */

import { AFFIRMATIONS, RENAMED_AFFIRMATIONS } from './content.js';
import { dayNumber } from './dates.js';

const SUBSTITUTE_BAG_KEY = 'fenix-sust-bolsa';

/**
 * Todas las afirmaciones disponibles: las del perfil (pueden incluir propias
 * importadas) más la base. Se arma al leer, así las frases nuevas llegan a
 * perfiles viejos sin migración.
 */
export function affirmationPool(profileAffirmations){
  const pool = [];
  (profileAffirmations || []).concat(AFFIRMATIONS).forEach(a => {
    a = RENAMED_AFFIRMATIONS[a] || a;
    if(a && !pool.includes(a)) pool.push(a);
  });
  return pool;
}

/** La del día: recorre todo el pool antes de repetir; el mismo día da la misma. */
export function affirmationOfDay(pool, date = new Date()){
  return pool[dayNumber(date) % pool.length];
}

/**
 * Sustituir: saca de una bolsa barajada guardada en el dispositivo, así no se
 * repite hasta mostrar todas. Evita la del día (ya se dijo tres veces).
 */
export function nextSubstituteAffirmation(pool){
  const todays = affirmationOfDay(pool);
  let bag = readBag().filter(a => pool.includes(a));
  if(!bag.length) bag = shuffle(pool.filter(a => a !== todays));
  let i = bag.findIndex(a => a !== todays);
  if(i < 0) i = 0;
  const [affirmation] = bag.splice(i, 1);
  try{ localStorage.setItem(SUBSTITUTE_BAG_KEY, JSON.stringify(bag)); }catch(e){ /* sin almacenamiento: solo se pierde el orden */ }
  return affirmation;
}

/** Al cerrar sesión: el orden de la bolsa es del usuario anterior. */
export function clearSubstituteBag(){
  try{ localStorage.removeItem(SUBSTITUTE_BAG_KEY); }catch(e){ /* nada que borrar */ }
}

function readBag(){
  try{ return JSON.parse(localStorage.getItem(SUBSTITUTE_BAG_KEY) || '[]'); }catch(e){ return []; }
}

function shuffle(list){
  for(let i = list.length - 1; i > 0; i--){
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}
