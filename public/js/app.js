/* Punto de entrada: registra el service worker, la barra inferior y la sesión.
   onAuthStateChanged (watchAuth) es la única fuente de verdad de la sesión:
   hasta su primer disparo se queda el "Cargando…" del HTML, para no mostrar
   datos de otra cuenta en un dispositivo compartido. */

import { watchAuth, processRedirectResult, cloud } from './firebase.js';
import { state, session, loadAccount, resetState } from './store.js';
import { clearSubstituteBag } from './affirmations.js';
import { applyTheme } from './ui/dom.js';
import { go, render, view } from './ui/router.js';
import { setRetryLoad } from './views/login.js';
import { confirmSignOut } from './views/settings.js';
import { openSubstitute } from './views/substitute.js';

if('serviceWorker' in navigator){
  navigator.serviceWorker.register('./sw.js').catch(() => { /* sin SW la app funciona, solo sin modo offline */ });
}

document.getElementById('nv-hoy').onclick = () => go('hoy');
document.getElementById('nv-aj').onclick = () => go('ajustes');
document.getElementById('nv-su').onclick = openSubstitute;
document.getElementById('nv-so').onclick = confirmSignOut;

let authResolved = false;

async function onAuthChange(user){
  authResolved = true;
  if(!user) return showSignedOut();
  session.user = user;
  try{
    const { isNewAccount } = await loadAccount(render);
    applyTheme(state.theme);
    if(isNewAccount) go('onboarding', { step: 1 });
    else go('hoy');
  }catch(e){
    // En pantalla, un mensaje claro y el código; el detalle técnico va a la consola.
    console.error('No se pudo cargar la cuenta', e && e.source, e);
    const unconfirmed = e && /sin-confirmar/.test(e.source || '');
    session.dataError = (unconfirmed
      ? 'No pudimos confirmar tus datos con el servidor. Para no arriesgar tu historial, Fénix no guarda nada en este dispositivo hasta conectarse. Revisa tu conexión e intenta de nuevo.'
      : 'No pudimos conectar con tus datos. Revisa tu conexión e intenta de nuevo.') +
      (e && e.code ? ' (código: ' + e.code + ')' : '');
    go('login');
  }
}

// Al cerrar sesión el estado se vacía de inmediato, no cuando llegue el próximo login.
function showSignedOut(){
  session.user = null;
  cloud.detach();
  clearSubstituteBag();
  resetState();
  go('login');
}

setRetryLoad(() => onAuthChange(session.user));
watchAuth(onAuthChange);

// Error del redirect de Google: solo se muestra si ya se pintó el acceso.
processRedirectResult().then(error => {
  if(!error) return;
  session.authError = error;
  if(authResolved && !session.user && view.name === 'login') render();
});
