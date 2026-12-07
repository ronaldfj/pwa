/* Copias locales: IndexedDB propia, independiente de Firestore.
   Red de seguridad ante una importación equivocada, un borrado o una migración
   con error. Se guardan las últimas KEEP por cuenta y se borran al cerrar
   sesión (privacidad en un dispositivo compartido). No reemplazan al respaldo
   descargado: si iOS purga el almacenamiento del sitio, se pierden también. */

const DB_NAME = 'fenix-backups', STORE = 'snapshots', KEEP = 7;

function openDb(){
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const store = req.result.createObjectStore(STORE, { keyPath: 'id' });
      store.createIndex('uid', 'uid');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function transactionDone(tx){
  return new Promise((resolve, reject) => {
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

function allForUser(db, uid){
  return new Promise((resolve, reject) => {
    const req = db.transaction(STORE).objectStore(STORE).index('uid').getAll(uid);
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

const newestFirst = (a, b) => b.at.localeCompare(a.at);

export const localBackups = {
  /** day: día local 'yyyy-MM-dd' (lo decide quien llama). */
  async save(uid, day, reason, data){
    const db = await openDb();
    try{
      const existing = await allForUser(db, uid);
      const tx = db.transaction(STORE, 'readwrite');
      const store = tx.objectStore(STORE);
      store.put({ id: uid + '|' + Date.now(), uid, day, at: new Date().toISOString(), reason, data });
      existing.sort(newestFirst).slice(KEEP - 1).forEach(b => store.delete(b.id));
      await transactionDone(tx);
    }finally{ db.close(); }
  },

  /** Más reciente primero. */
  async list(uid){
    const db = await openDb();
    try{ return (await allForUser(db, uid)).sort(newestFirst); }
    finally{ db.close(); }
  },

  clearAll(){
    return new Promise((resolve, reject) => {
      const req = indexedDB.deleteDatabase(DB_NAME);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
      req.onblocked = () => resolve();
    });
  }
};
