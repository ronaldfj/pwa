/* Router: qué pantalla se ve. `view` describe la pantalla actual
   ({name, ...estado de esa pantalla}); go() cambia de pantalla y render()
   la vuelve a pintar entera. */

import { appRoot } from './dom.js';
import { closeCelebration } from './celebration.js';
import { renderLogin } from '../views/login.js';
import { renderOnboarding } from '../views/onboarding.js';
import { renderToday } from '../views/today.js';
import { renderChooseActions } from '../views/choose-actions.js';
import { renderMorning } from '../views/morning-ritual.js';
import { renderNight } from '../views/night-ritual.js';
import { renderRitualClose } from '../views/ritual-close.js';
import { renderSettings } from '../views/settings.js';
import { renderGoals } from '../views/goals.js';
import { renderActions } from '../views/actions.js';
import { renderAchievements } from '../views/achievements.js';
import { renderWeeklyReview } from '../views/weekly-review.js';
import { renderYourData } from '../views/your-data.js';
import { renderAbout } from '../views/about.js';

const SCREENS = {
  login: renderLogin, onboarding: renderOnboarding,
  hoy: renderToday, elegir: renderChooseActions, am: renderMorning, pm: renderNight, cierre: renderRitualClose,
  ajustes: renderSettings, metas: renderGoals, acts: renderActions, logros: renderAchievements,
  review: renderWeeklyReview, datos: renderYourData, acerca: renderAbout
};
// Pantallas sin barra inferior: acceso, bienvenida y rituales (foco total).
const WITHOUT_NAV = ['login', 'onboarding', 'am', 'pm', 'cierre'];
// Qué pestaña de la barra se marca en cada pantalla.
const TODAY_TAB_SCREENS = ['hoy', 'elegir', 'am', 'pm', 'review'];

export let view = { name: 'login' };

export function go(name, props = {}){
  view = { name, ...props };
  render();
}

// Temporizador de la pantalla actual (visualización, cierre automático):
// se cancela al cambiar de pantalla. clearTimeout también cancela intervalos.
let screenTimer = null;
export function setScreenTimer(id){ screenTimer = id; }
export function clearScreenTimer(){ clearTimeout(screenTimer); screenTimer = null; }

export function render(){
  clearScreenTimer();
  if(view.name === 'login') closeCelebration();   // al cerrar sesión no queda nada de la cuenta en pantalla
  appRoot().innerHTML = '';
  updateNav();
  SCREENS[view.name]();
  window.scrollTo(0, 0);
}

function updateNav(){
  document.getElementById('nav').style.display = WITHOUT_NAV.includes(view.name) ? 'none' : 'flex';
  if(view.name === 'login' || view.name === 'onboarding') return;
  const todayTab = TODAY_TAB_SCREENS.includes(view.name);
  document.getElementById('nv-hoy').className = todayTab ? 'on' : '';
  document.getElementById('nv-aj').className = todayTab ? '' : 'on';
}
