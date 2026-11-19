/* ===== Fénix · infraestructura Firebase (Auth + Firestore) =====
   Único archivo aparte de index.html permitido (ver CLAUDE.md).
   index.html mantiene el motor y toda la UI; este módulo solo expone
   autenticación y la capa de datos ("cloud"). Cargado como módulo ES
   nativo desde CDN — sin bundler, sin npm build step. */

import { initializeApp } from "https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js";
import {
  getAuth, onAuthStateChanged, signOut,
  createUserWithEmailAndPassword, signInWithEmailAndPassword, sendPasswordResetEmail,
  GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult
} from "https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js";
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager,
  doc, getDoc, setDoc, collection, getDocs, onSnapshot, getDocFromServer, getDocsFromServer,
  runTransaction, writeBatch, serverTimestamp, terminate, clearIndexedDbPersistence
} from "https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js";

// apiKey/authDomain/etc. son públicos por diseño en apps cliente de
// Firebase — la seguridad la da firestore.rules, no el apiKey.
// Nota: se omite deliberadamente measurementId/Analytics (regla "sin
// analítica" del CLAUDE.md del proyecto).
const firebaseConfig = {
  apiKey: "AIzaSyAiWvSl-M14yrx14UWg-Ck6Mc9pWrFQSRI",
  authDomain: "fenix-prs.firebaseapp.com",
  projectId: "fenix-prs",
  storageBucket: "fenix-prs.firebasestorage.app",
  messagingSenderId: "615912391183",
  appId: "1:615912391183:web:07490a834912728595197a"
};

const app = initializeApp(firebaseConfig);
const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() })
});
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();
// Sin esto, Google reutiliza en silencio la última sesión activa del
// navegador/dispositivo: tras cerrar sesión en la app, un nuevo intento de
// "Entrar con Google" volvía a loguear la misma cuenta sin dejar elegir otra.
googleProvider.setCustomParameters({ prompt: 'select_account' });

/* ===== Auth ===== */
const ERROR_MESSAGES = {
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
function authErrorMessage(e){ return ERROR_MESSAGES[e && e.code] || 'Algo salió mal. Intenta de nuevo.'; }

// Única fuente de verdad de sesión. index.html no debe pintar login ni
// dashboard antes de que esto dispare por primera vez.
export function watchAuth(onUser){ onAuthStateChanged(auth, onUser); }

// Resuelve el redirect de Google al recargar la app tras el consentimiento.
// Debe llamarse una vez al arrancar, antes de confiar en watchAuth().
export async function processRedirectResult(){
  try{ await getRedirectResult(auth); return null; }
  catch(e){ return authErrorMessage(e); }
}
export async function signUpWithEmail(email, password){
  try{ await createUserWithEmailAndPassword(auth, email, password); return null; }
  catch(e){ return authErrorMessage(e); }
}
export async function signInWithEmailPass(email, password){
  try{ await signInWithEmailAndPassword(auth, email, password); return null; }
  catch(e){ return authErrorMessage(e); }
}
export async function resetPassword(email){
  try{ await sendPasswordResetEmail(auth, email); return null; }
  catch(e){ return authErrorMessage(e); }
}
// Popup en navegador normal: evita el error "missing initial state" que
// signInWithRedirect dispara en Chrome cuando el almacenamiento entre
// sitios está particionado (sessionStorage no sobrevive el viaje de ida
// y vuelta a accounts.google.com). Redirect solo para PWA anclada a
// iPhone, donde signInWithPopup no funciona (no hay chrome de navegador
// donde abrir el popup).
function isStandalonePWA(){
  return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches)
    || window.navigator.standalone === true;
}
export async function signInWithGoogle(){
  if(isStandalonePWA()){
    try{ await signInWithRedirect(auth, googleProvider); return null; }
    catch(e){ return authErrorMessage(e); }
  }
  try{ await signInWithPopup(auth, googleProvider); return null; }
  catch(e){ return authErrorMessage(e); }
}
// Además de cerrar la sesión, borra la caché local de Firestore (IndexedDB):
// sin esto, en un dispositivo compartido las metas, registros y gratitudes de
// la cuenta anterior quedaban legibles en el almacenamiento del navegador.
// Tras terminate() la instancia de Firestore ya no sirve, así que se recarga
// la página para arrancar limpia. Si otra pestaña de la app sigue abierta,
// clearIndexedDbPersistence falla (failed-precondition): la sesión igual se
// cierra y la caché se limpia en un próximo cierre de sesión.
export async function signOutUser(){
  try{ await signOut(auth); }
  catch(e){ console.warn('No se pudo cerrar la sesión de Firebase', e); }
  try{ await clearIndexedDbPersistence(db); }
  catch(e){ console.warn('No se pudo limpiar la caché local de Firestore', e); }
  try{ await terminate(db); }
  catch(e){ console.warn('No se pudo cerrar la conexión de Firestore', e); }
  // Las copias locales también contienen datos de la cuenta: mismo criterio
  // de privacidad que la caché de Firestore en un dispositivo compartido.
  try{ await backups.clearAll(); }
  catch(e){ console.warn('No se pudieron borrar las copias locales', e); }
  location.reload();
}

/* ===== Datos (Firestore) =====
   users/{uid}                 doc de perfil (goals, actions, affirmations, logros, subs, theme)
   users/{uid}/logs/{yyyy-MM}  un doc por mes, mapa de días adentro */
export const cloud = {
  uid: null,
  profile: null,
  logBuckets: {},           // { '2026-08': {...días...}, '2026-07': {...} }
  _unsubProfile: null,
  _unsubLogs: null,
  _onRemoteChange: null,

  // Se resuelve cuando llegan los primeros snapshots de perfil y logs
  // (rápido incluso offline, gracias a la caché local de IndexedDB).
  // onRemoteChange se invoca en cambios *posteriores* que no sean
  // escrituras propias pendientes (multi-dispositivo / multi-pestaña).
  async attach(uid, onRemoteChange){
    this.detach();
    this.uid = uid;
    this._onRemoteChange = onRemoteChange || null;
    const profileRef = doc(db, 'users', uid);
    const logsRef = collection(db, 'users', uid, 'logs');
    let profileFirst = true, logsFirst = true;
    let resolveProfile, rejectProfile, resolveLogs, rejectLogs;
    const profileReady = new Promise((res, rej) => { resolveProfile = res; rejectProfile = rej; });
    const logsReady = new Promise((res, rej) => { resolveLogs = res; rejectLogs = rej; });

    // onSnapshot nunca lanza una excepción por errores de permisos/red: los
    // reporta al segundo callback (error). Sin manejarlo explícitamente, un
    // permission-denied dejaba a cloud.attach() esperando para siempre y la
    // app se quedaba trabada en "Cargando…" sin mostrar nada.
    // Un primer snapshot "no existe" que viene de la caché local NO prueba que
    // la cuenta sea nueva: tras cerrar sesión la caché se borra, y con red mala
    // el SDK responde desde una caché vacía. Si load() lo tomara como cuenta
    // nueva, guardaría metas/acciones/logros vacíos que al reconectar pisarían
    // el perfil real (riesgo D3 de docs/ROADMAP.md). Por eso se confirma con el
    // servidor; si no se puede, attach() falla y la app no escribe nada.
    let ready = false;
    const notify = () => { if(ready && this._onRemoteChange) this._onRemoteChange(); };
    this._unsubProfile = onSnapshot(profileRef,
      snap => {
        if(profileFirst){
          profileFirst = false;
          if(!snap.exists() && snap.metadata.fromCache){
            getDocFromServer(profileRef)
              .then(s => { this.profile = s.exists() ? s.data() : null; resolveProfile(); })
              .catch(e => { e.source = 'perfil-sin-confirmar'; rejectProfile(e); });
            return;
          }
          this.profile = snap.exists() ? snap.data() : null;
          resolveProfile();
          return;
        }
        this.profile = snap.exists() ? snap.data() : null;
        if(!snap.metadata.hasPendingWrites) notify();
      },
      err => { if(profileFirst){ profileFirst = false; err.source = 'perfil'; rejectProfile(err); } }
    );
    this._unsubLogs = onSnapshot(logsRef,
      snap => {
        if(logsFirst){
          logsFirst = false;
          // Mismo criterio que el perfil: un historial vacío desde caché puede
          // ser solo una caché recién borrada. Sin confirmarlo, completar el
          // ritual de hoy reemplazaría el día del servidor (p. ej. el ritual AM
          // hecho en otro dispositivo).
          if(snap.empty && snap.metadata.fromCache){
            getDocsFromServer(logsRef)
              .then(qs => { qs.forEach(d => { this.logBuckets[d.id] = d.data(); }); resolveLogs(); })
              .catch(e => { e.source = 'logs-sin-confirmar'; rejectLogs(e); });
            return;
          }
          snap.docChanges().forEach(ch => { if(ch.type !== 'removed') this.logBuckets[ch.doc.id] = ch.doc.data(); });
          resolveLogs();
          return;
        }
        snap.docChanges().forEach(ch => {
          if(ch.type === 'removed') delete this.logBuckets[ch.doc.id];
          else this.logBuckets[ch.doc.id] = ch.doc.data();
        });
        if(!snap.metadata.hasPendingWrites) notify();
      },
      err => { if(logsFirst){ logsFirst = false; err.source = 'logs'; rejectLogs(err); } }
    );
    await Promise.all([profileReady, logsReady]);
    // Hasta aquí load() no ha armado state: avisar antes pintaría a medias.
    ready = true;
  },

  detach(){
    if(this._unsubProfile) this._unsubProfile();
    if(this._unsubLogs) this._unsubLogs();
    this._unsubProfile = null; this._unsubLogs = null;
    this.uid = null; this.profile = null; this.logBuckets = {}; this._onRemoteChange = null;
  },

  flatLogs(){ return Object.assign({}, ...Object.values(this.logBuckets)); },

  async saveProfile(fields){
    if(!this.uid) return;
    // Firestore rechaza escribir campos con valor undefined (a diferencia de
    // localStorage/JSON.stringify, que simplemente los omitía en silencio).
    const clean = {};
    Object.keys(fields).forEach(k => { if(fields[k] !== undefined) clean[k] = fields[k]; });
    await setDoc(doc(db, 'users', this.uid), clean, { merge: true });
  },

  // Invariante: en esta app todas las mutaciones de logs tocan solo el
  // día de hoy (ritual AM/PM, recuperación) — nunca días pasados. Si se
  // agrega edición retroactiva, esto debe ampliarse para aceptar el
  // conjunto de meses modificados.
  async saveCurrentMonthBucket(dayKey, entry){
    if(!this.uid) return;
    const month = dayKey.slice(0, 7);
    // mergeFields (no merge:true) reemplaza el mapa del día entero en vez de
    // fusionarlo campo a campo: si el motor quita `pm` o `rec` del objeto
    // local (p. ej. al pasar de recuperación a ritual completo), esa
    // eliminación debe reflejarse en Firestore y no dejar el campo viejo
    // "fantasma" mezclado con el nuevo.
    await setDoc(doc(db, 'users', this.uid, 'logs', month), { [dayKey]: entry }, { mergeFields: [dayKey] });
  },

  async deleteAllUserData(uid){
    const logsSnap = await getDocs(collection(db, 'users', uid, 'logs'));
    const batch = writeBatch(db);
    logsSnap.forEach(d => batch.delete(d.ref));
    batch.delete(doc(db, 'users', uid));
    await batch.commit();
  },

  // Única excepción al invariante "solo se escribe el día de hoy": importar
  // un respaldo agrega días pasados. Recibe solo días que NO existían (la
  // fusión la decide index.html) y los escribe con mergeFields por día, para
  // no tocar ningún otro día del mes. Lotes de 400 (límite de Firestore: 500).
  async importMerge(profileFields, newDays){
    if(!this.uid) return;
    const clean = {};
    Object.keys(profileFields).forEach(k => { if(profileFields[k] !== undefined) clean[k] = profileFields[k]; });
    const byMonth = {};
    Object.keys(newDays).forEach(day => {
      const m = day.slice(0, 7);
      (byMonth[m] = byMonth[m] || {})[day] = newDays[day];
    });
    const ops = [b => b.set(doc(db, 'users', this.uid), clean, { merge: true })];
    Object.keys(byMonth).forEach(m => {
      ops.push(b => b.set(doc(db, 'users', this.uid, 'logs', m), byMonth[m], { mergeFields: Object.keys(byMonth[m]) }));
    });
    for(let i = 0; i < ops.length; i += 400){
      const batch = writeBatch(db);
      ops.slice(i, i + 400).forEach(op => op(batch));
      await batch.commit();
    }
  }
};

/* ===== Copias locales (IndexedDB propia, independiente de Firestore) =====
   Red de seguridad ante una importación equivocada, un borrado o una
   migración con error. Se guardan las últimas BACKUP_KEEP por cuenta y se
   borran al cerrar sesión (privacidad en dispositivo compartido). No
   sustituyen al respaldo descargado: si iOS purga el almacenamiento del
   sitio, se pierden junto con todo lo demás. */
const BACKUP_DB = 'fenix-backups', BACKUP_STORE = 'snapshots', BACKUP_KEEP = 7;
function backupDb(){
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(BACKUP_DB, 1);
    req.onupgradeneeded = () => {
      const st = req.result.createObjectStore(BACKUP_STORE, { keyPath: 'id' });
      st.createIndex('uid', 'uid');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
function idbDone(tx){ return new Promise((res, rej) => { tx.oncomplete = res; tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error); }); }
export const backups = {
  // day: día local yyyy-MM-dd (lo calcula index.html con todayStr; aquí no se maneja fecha).
  async save(uid, day, reason, data){
    const dbi = await backupDb();
    try{
      const all = await this._byUid(dbi, uid);
      const tx = dbi.transaction(BACKUP_STORE, 'readwrite');
      const st = tx.objectStore(BACKUP_STORE);
      st.put({ id: uid + '|' + Date.now(), uid, day, at: new Date().toISOString(), reason, data });
      all.sort((a, b) => b.at.localeCompare(a.at)).slice(BACKUP_KEEP - 1).forEach(b => st.delete(b.id));
      await idbDone(tx);
    } finally { dbi.close(); }
  },
  // Más reciente primero.
  async list(uid){
    const dbi = await backupDb();
    try{ return (await this._byUid(dbi, uid)).sort((a, b) => b.at.localeCompare(a.at)); }
    finally { dbi.close(); }
  },
  _byUid(dbi, uid){
    return new Promise((resolve, reject) => {
      const req = dbi.transaction(BACKUP_STORE).objectStore(BACKUP_STORE).index('uid').getAll(uid);
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  },
  clearAll(){
    return new Promise((resolve, reject) => {
      const req = indexedDB.deleteDatabase(BACKUP_DB);
      req.onsuccess = () => resolve(); req.onerror = () => reject(req.error); req.onblocked = () => resolve();
    });
  }
};

/* ===== Migración desde localStorage (una sola vez, por dispositivo) ===== */
const LOCAL_KEY = 'fenix-v2';
const MIGRATED_MARK_PREFIX = 'fenix-migrated-uid:';

export async function maybeMigrateFromLocalStorage(uid){
  try{
    if(localStorage.getItem(MIGRATED_MARK_PREFIX + uid)) return;
  }catch(e){ return; }

  let raw;
  try{ raw = localStorage.getItem(LOCAL_KEY); }catch(e){ return; }
  if(!raw) return;
  let local;
  try{ local = JSON.parse(raw); }catch(e){ return; }
  const hasData = local && (
    (local.actions && local.actions.length) ||
    (local.goals && local.goals.length) ||
    (local.logs && Object.keys(local.logs).length)
  );
  if(!hasData) return;

  const profileRef = doc(db, 'users', uid);
  let migrated = false;
  try{
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(profileRef);
      if(snap.exists()) return;
      const { logs, ...profileFields } = local;
      // Firestore rechaza campos con valor undefined (datos viejos de
      // localStorage pueden no tener 'theme' u otros campos más nuevos).
      const clean = {};
      Object.keys(profileFields).forEach(k => { if(profileFields[k] !== undefined) clean[k] = profileFields[k]; });
      tx.set(profileRef, Object.assign(clean, { migratedFromLocalAt: serverTimestamp() }));
      migrated = true;
    });
  }catch(e){ return; }

  if(migrated && local.logs){
    const buckets = {};
    Object.keys(local.logs).forEach(day => {
      const month = day.slice(0, 7);
      buckets[month] = buckets[month] || {};
      buckets[month][day] = local.logs[day];
    });
    const batch = writeBatch(db);
    Object.keys(buckets).forEach(month => {
      batch.set(doc(db, 'users', uid, 'logs', month), buckets[month], { merge: true });
    });
    await batch.commit();
  }

  try{ localStorage.setItem(MIGRATED_MARK_PREFIX + uid, '1'); }catch(e){}
}
