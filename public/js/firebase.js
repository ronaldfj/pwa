/* Infraestructura Firebase: autenticación y capa de datos ("cloud").
   Es el único módulo que habla con el SDK (cargado como módulo ES desde la
   CDN, sin bundler). Modelo de datos en CLAUDE.md:
     users/{uid}                 perfil (goals, actions, affirmations, logros, subs, theme)
     users/{uid}/logs/{yyyy-MM}  un doc por mes, con un mapa de días adentro */

import { initializeApp } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js';
import {
  getAuth, onAuthStateChanged, signOut,
  createUserWithEmailAndPassword, signInWithEmailAndPassword, sendPasswordResetEmail,
  GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult
} from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js';
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager,
  doc, setDoc, collection, getDocs, onSnapshot, getDocFromServer, getDocsFromServer,
  runTransaction, writeBatch, serverTimestamp, terminate, clearIndexedDbPersistence
} from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js';
import { localBackups } from './local-backups.js';
import { isStandalone } from './device.js';

// La config web de Firebase es pública por diseño: la seguridad la dan
// firestore.rules. Sin measurementId: la app no usa analítica.
const firebaseConfig = {
  apiKey: 'AIzaSyAiWvSl-M14yrx14UWg-Ck6Mc9pWrFQSRI',
  authDomain: 'fenix-prs.firebaseapp.com',
  projectId: 'fenix-prs',
  storageBucket: 'fenix-prs.firebasestorage.app',
  messagingSenderId: '615912391183',
  appId: '1:615912391183:web:07490a834912728595197a'
};

const app = initializeApp(firebaseConfig);
const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() })
});
const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();
// Sin esto Google reutiliza en silencio la última cuenta del navegador y no
// deja elegir otra tras cerrar sesión.
googleProvider.setCustomParameters({ prompt: 'select_account' });

/* ===== Autenticación ===== */
const AUTH_ERROR_MESSAGES = {
  'auth/email-already-in-use': 'Ya existe una cuenta con este correo. Inicia sesión.',
  'auth/invalid-email': 'Ese correo no es válido.',
  'auth/weak-password': 'La contraseña debe tener al menos 6 caracteres.',
  'auth/wrong-password': 'Contraseña incorrecta.',
  'auth/user-not-found': 'No existe una cuenta con ese correo.',
  'auth/invalid-credential': 'Correo o contraseña incorrectos.',
  'auth/too-many-requests': 'Demasiados intentos. Espera un momento e intenta de nuevo.',
  'auth/account-exists-with-different-credential':
    'Ya existe una cuenta con este correo usando otro método de inicio de sesión (prueba con tu contraseña).',
  'auth/popup-closed-by-user': 'Cerraste la ventana de Google antes de terminar. Intenta de nuevo.',
  'auth/popup-blocked': 'El navegador bloqueó la ventana emergente de Google. Habilita popups para este sitio e intenta de nuevo.',
  'auth/cancelled-popup-request': 'Intenta de nuevo — se abrió más de una ventana de Google a la vez.',
  'auth/missing-initial-state': 'No se pudo completar el inicio de sesión con Google en esta app anclada. Intenta de nuevo o usa correo y contraseña.'
};

/** Corre una operación de Auth: devuelve null si salió bien o el mensaje de error para el usuario. */
async function authAttempt(operation){
  try{ await operation(); return null; }
  catch(e){ return AUTH_ERROR_MESSAGES[e && e.code] || 'Algo salió mal. Intenta de nuevo.'; }
}

/** Única fuente de verdad de la sesión: la app no pinta nada hasta su primer disparo. */
export function watchAuth(onUser){ onAuthStateChanged(auth, onUser); }

/** Resuelve el redirect de Google al volver a la app. Llamar una vez al arrancar. */
export const processRedirectResult = () => authAttempt(() => getRedirectResult(auth));
export const signUpWithEmail = (email, password) => authAttempt(() => createUserWithEmailAndPassword(auth, email, password));
export const signInWithEmail = (email, password) => authAttempt(() => signInWithEmailAndPassword(auth, email, password));
export const resetPassword = email => authAttempt(() => sendPasswordResetEmail(auth, email));

// Popup en el navegador normal (redirect falla en Chrome con almacenamiento
// particionado). Redirect solo en la PWA anclada, donde no hay popups.
export const signInWithGoogle = () => authAttempt(() =>
  isStandalone() ? signInWithRedirect(auth, googleProvider) : signInWithPopup(auth, googleProvider));

/**
 * Cierra sesión y borra todo lo que la cuenta dejó en el dispositivo: caché de
 * Firestore y copias locales (dispositivo compartido). Recarga para arrancar
 * limpia, porque tras terminate() Firestore ya no sirve. Si otra pestaña de la
 * app está abierta, la caché no se puede borrar y queda para el próximo cierre.
 */
export async function signOutUser(){
  const steps = [
    ['cerrar la sesión de Firebase', () => signOut(auth)],
    ['limpiar la caché local de Firestore', () => clearIndexedDbPersistence(db)],
    ['cerrar la conexión de Firestore', () => terminate(db)],
    ['borrar las copias locales', () => localBackups.clearAll()]
  ];
  for(const [what, run] of steps){
    try{ await run(); }catch(e){ console.warn('No se pudo ' + what, e); }
  }
  location.reload();
}

/* ===== Datos ===== */

/** Firestore rechaza campos undefined: se quitan antes de escribir. */
function withoutUndefined(fields){
  const clean = {};
  Object.keys(fields).forEach(k => { if(fields[k] !== undefined) clean[k] = fields[k]; });
  return clean;
}

/** Agrupa días sueltos en sus buckets mensuales: {'2026-08': {'2026-08-01': {...}}}. */
function groupByMonth(days){
  const months = {};
  Object.keys(days).forEach(day => { (months[day.slice(0, 7)] ||= {})[day] = days[day]; });
  return months;
}

const profileRef = uid => doc(db, 'users', uid);
const logsRef = uid => collection(db, 'users', uid, 'logs');
const monthRef = (uid, month) => doc(db, 'users', uid, 'logs', month);

const MAX_BATCH_OPS = 400;   // límite de Firestore: 500 por lote

export const cloud = {
  uid: null,
  profile: null,
  logBuckets: {},            // { '2026-08': {...días...}, ... }
  _unsubscribers: [],
  _onRemoteChange: null,

  /**
   * Se suscribe al perfil y a los logs de la cuenta y resuelve con los primeros
   * datos (rápido incluso sin red, gracias a la caché local). Después llama a
   * onRemoteChange en cada cambio que no sea una escritura propia pendiente
   * (otro dispositivo u otra pestaña).
   *
   * Un primer snapshot vacío que viene de la caché NO prueba que la cuenta sea
   * nueva: tras cerrar sesión la caché se borra, y con red mala el SDK responde
   * desde una caché vacía. Tomarlo como cuenta nueva guardaba un perfil vacío
   * que pisaba el real al reconectar. Por eso se confirma con el servidor, y si
   * no se puede, attach() falla y la app no escribe nada.
   */
  async attach(uid, onRemoteChange){
    this.detach();
    this.uid = uid;
    let ready = false;
    const notify = () => { if(ready && this._onRemoteChange) this._onRemoteChange(); };
    this._onRemoteChange = onRemoteChange || null;
    await Promise.all([this._listenProfile(uid, notify), this._listenLogs(uid, notify)]);
    ready = true;   // antes de esto load() no ha armado el estado: avisar pintaría a medias
  },

  // onSnapshot no lanza en errores de permisos o red: los pasa al segundo
  // callback. Sin manejarlo, attach() esperaba para siempre en "Cargando…".
  _listenProfile(uid, notify){
    const ref = profileRef(uid);
    return new Promise((resolve, reject) => {
      let first = true;
      this._unsubscribers.push(onSnapshot(ref, snap => {
        if(!first){
          this.profile = snap.exists() ? snap.data() : null;
          if(!snap.metadata.hasPendingWrites) notify();
          return;
        }
        first = false;
        if(!snap.exists() && snap.metadata.fromCache){
          getDocFromServer(ref)
            .then(s => { this.profile = s.exists() ? s.data() : null; resolve(); })
            .catch(e => { e.source = 'perfil-sin-confirmar'; reject(e); });
          return;
        }
        this.profile = snap.exists() ? snap.data() : null;
        resolve();
      }, err => { if(first){ first = false; err.source = 'perfil'; reject(err); } }));
    });
  },

  _listenLogs(uid, notify){
    const ref = logsRef(uid);
    return new Promise((resolve, reject) => {
      let first = true;
      this._unsubscribers.push(onSnapshot(ref, snap => {
        if(!first){
          snap.docChanges().forEach(ch => {
            if(ch.type === 'removed') delete this.logBuckets[ch.doc.id];
            else this.logBuckets[ch.doc.id] = ch.doc.data();
          });
          if(!snap.metadata.hasPendingWrites) notify();
          return;
        }
        first = false;
        // Mismo criterio que el perfil: sin confirmar, el ritual de hoy podía
        // reemplazar el día del servidor (p. ej. la mañana hecha en otro dispositivo).
        if(snap.empty && snap.metadata.fromCache){
          getDocsFromServer(ref)
            .then(qs => { qs.forEach(d => { this.logBuckets[d.id] = d.data(); }); resolve(); })
            .catch(e => { e.source = 'logs-sin-confirmar'; reject(e); });
          return;
        }
        snap.docChanges().forEach(ch => { if(ch.type !== 'removed') this.logBuckets[ch.doc.id] = ch.doc.data(); });
        resolve();
      }, err => { if(first){ first = false; err.source = 'logs'; reject(err); } }));
    });
  },

  detach(){
    this._unsubscribers.forEach(unsubscribe => unsubscribe());
    this._unsubscribers = [];
    this.uid = null; this.profile = null; this.logBuckets = {}; this._onRemoteChange = null;
  },

  /** Todos los días de todos los meses en un solo objeto: la forma que usa el motor. */
  flatLogs(){ return Object.assign({}, ...Object.values(this.logBuckets)); },

  async saveProfile(fields){
    if(!this.uid) return;
    await setDoc(profileRef(this.uid), withoutUndefined(fields), { merge: true });
  },

  /**
   * Escribe un solo día en su bucket mensual, nunca el resto del mes. mergeFields
   * reemplaza el día entero: si se quitó `pm` o `rec`, el campo no queda "fantasma".
   */
  async saveDay(dayKey, entry){
    if(!this.uid) return;
    await setDoc(monthRef(this.uid, dayKey.slice(0, 7)), { [dayKey]: entry }, { mergeFields: [dayKey] });
  },

  /** Mientras corre fn no se avisa de cambios remotos (p. ej. para no pintar un borrado a medias). */
  async withRemoteUpdatesPaused(fn){
    const callback = this._onRemoteChange;
    this._onRemoteChange = null;
    try{ return await fn(); }
    finally{ this._onRemoteChange = callback; }
  },

  async deleteAllUserData(){
    const uid = this.uid;
    const months = await getDocs(logsRef(uid));
    const batch = writeBatch(db);
    months.forEach(d => batch.delete(d.ref));
    batch.delete(profileRef(uid));
    await batch.commit();
    this.profile = null;
    this.logBuckets = {};
  },

  /**
   * Única excepción a "solo se escribe hoy": importar un respaldo. Recibe solo
   * días que NO existían (la fusión se decide en backup.js) y los escribe con
   * mergeFields por día, sin tocar los demás días del mes.
   */
  async importMerge(profileFields, newDays){
    if(!this.uid) return;
    const uid = this.uid, months = groupByMonth(newDays);
    const ops = [b => b.set(profileRef(uid), withoutUndefined(profileFields), { merge: true })];
    Object.keys(months).forEach(m => {
      ops.push(b => b.set(monthRef(uid, m), months[m], { mergeFields: Object.keys(months[m]) }));
    });
    for(let i = 0; i < ops.length; i += MAX_BATCH_OPS){
      const batch = writeBatch(db);
      ops.slice(i, i + MAX_BATCH_OPS).forEach(op => op(batch));
      await batch.commit();
    }
  }
};

/* ===== Migración única desde localStorage (versión anterior a Firestore) =====
   Al primer login, si el dispositivo tiene datos en localStorage['fenix-v2'] y
   la cuenta aún no tiene perfil, se suben en una transacción (dos dispositivos
   a la vez no migran dos veces). La clave vieja nunca se borra: queda de respaldo. */
const LEGACY_KEY = 'fenix-v2';
const MIGRATED_MARK_PREFIX = 'fenix-migrated-uid:';

function readLegacyData(uid){
  try{
    if(localStorage.getItem(MIGRATED_MARK_PREFIX + uid)) return null;
    const raw = localStorage.getItem(LEGACY_KEY);
    const data = raw ? JSON.parse(raw) : null;
    const hasData = data && ((data.actions && data.actions.length) || (data.goals && data.goals.length)
      || (data.logs && Object.keys(data.logs).length));
    return hasData ? data : null;
  }catch(e){ return null; }
}

export async function migrateFromLocalStorage(uid){
  const legacy = readLegacyData(uid);
  if(!legacy) return;
  let migrated = false;
  try{
    await runTransaction(db, async tx => {
      const snap = await tx.get(profileRef(uid));
      if(snap.exists()) return;
      const { logs, ...profileFields } = legacy;
      tx.set(profileRef(uid), Object.assign(withoutUndefined(profileFields), { migratedFromLocalAt: serverTimestamp() }));
      migrated = true;
    });
  }catch(e){ return; }

  if(migrated && legacy.logs){
    const months = groupByMonth(legacy.logs);
    const batch = writeBatch(db);
    Object.keys(months).forEach(m => batch.set(monthRef(uid, m), months[m], { merge: true }));
    await batch.commit();
  }
  try{ localStorage.setItem(MIGRATED_MARK_PREFIX + uid, '1'); }catch(e){ /* se reintentará: la transacción lo hace seguro */ }
}
