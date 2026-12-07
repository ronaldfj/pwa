/* Pantalla de acceso: iniciar sesión, crear cuenta, Google, recuperar
   contraseña, y el error de carga de datos con su "Reintentar". */

import { append, esc, toast } from '../ui/dom.js';
import { go, view, render } from '../ui/router.js';
import { session } from '../store.js';
import { signUpWithEmail, signInWithEmail, resetPassword, signInWithGoogle, signOutUser } from '../firebase.js';

/** Lo define app.js: vuelve a intentar cargar la cuenta. */
let retryLoad = () => {};
export function setRetryLoad(fn){ retryLoad = fn; }

export function renderLogin(){
  append('<div style="margin-top:30px; margin-bottom:14px; text-align:center;"><h1>Fénix</h1><div class="sub">Tu potencial, sin quemarte.</div></div>');
  if(session.user && session.dataError) renderDataError();
  else renderAuthForm(view.mode || 'login');
}

function renderDataError(){
  const card = append('<div class="card">' +
    '<div class="q">No pudimos cargar tus datos</div>' +
    '<div class="msgbox" style="color:var(--risk); margin-top:8px;">' + esc(session.dataError) + '</div>' +
    '<button class="btn primary" id="retry">Reintentar</button>' +
    '<button class="btn ghost" id="so">Cerrar sesión</button></div>');
  card.querySelector('#retry').onclick = () => { session.dataError = null; retryLoad(); };
  card.querySelector('#so').onclick = async () => { session.dataError = null; await signOutUser(); };
}

function renderAuthForm(mode){
  const signup = mode === 'signup';
  const error = session.authError;
  session.authError = null;
  const card = append('<div class="card">' +
    '<div class="q">' + (signup ? 'Crear cuenta' : 'Iniciar sesión') + '</div>' +
    (error ? '<div class="msgbox" style="color:var(--risk); margin-top:8px;">' + esc(error) + '</div>' : '') +
    '<label for="em" style="display:block; margin-top:10px;">Correo</label>' +
    '<input type="email" id="em" placeholder="tucorreo@ejemplo.com" autocomplete="email">' +
    '<label for="pw" style="display:block; margin-top:8px;">Contraseña</label>' +
    '<input type="password" id="pw" placeholder="Mínimo 6 caracteres" autocomplete="' + (signup ? 'new-password' : 'current-password') + '">' +
    '<button class="btn primary" id="go">' + (signup ? 'Crear cuenta' : 'Entrar') + '</button>' +
    '<button class="btn" id="google" style="text-align:center;">Continuar con Google</button>' +
    (signup ? '' : '<button class="btn ghost" id="forgot">¿Olvidaste tu contraseña?</button>') +
    '<button class="btn ghost" id="toggle">' + (signup ? 'Ya tengo cuenta' : 'Crear una cuenta nueva') + '</button>' +
    '</div>');
  const email = () => card.querySelector('#em').value.trim();
  // Si falla, se repinta con el error; si sale bien, onAuthStateChanged lleva a la app.
  const showError = message => { if(message){ session.authError = message; render(); } };

  const submit = async () => {
    const password = card.querySelector('#pw').value;
    if(!email() || !password){ toast('Completa correo y contraseña.'); return; }
    showError(await (signup ? signUpWithEmail : signInWithEmail)(email(), password));
  };
  card.querySelector('#go').onclick = submit;
  card.querySelector('#pw').onkeydown = ev => { if(ev.key === 'Enter') submit(); };
  card.querySelector('#google').onclick = async () => showError(await signInWithGoogle());
  if(!signup) card.querySelector('#forgot').onclick = async () => {
    if(!email()){ toast('Escribe tu correo primero, arriba.'); return; }
    const error = await resetPassword(email());
    if(error) showError(error);
    else toast('Te enviamos un correo para restablecer tu contraseña.');
  };
  card.querySelector('#toggle').onclick = () => go('login', { mode: signup ? 'login' : 'signup' });
}
