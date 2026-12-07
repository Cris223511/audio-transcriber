// IndexedDB 'transcriptorFiles': almacén 'files' (archivos File pendientes) y 'state' (estado de la app).
// Las funciones nunca lanzan: devuelven false / null si el navegador no deja guardar.

import { addLog } from './log.js';

const DB_NAME = 'transcriptorFiles';
const DB_VERSION = 2;

const dbReady = new Promise((resolve, reject) => {
    if (!window.indexedDB) { reject(new Error('IndexedDB no disponible')); return; }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('files')) db.createObjectStore('files');
        if (!db.objectStoreNames.contains('state')) db.createObjectStore('state');
    };
    req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => db.close();
        resolve(db);
    };
    req.onerror = () => reject(req.error);
    req.onblocked = () => addLog('warning', 'Cierra las otras pestañas del transcriptor para actualizar el almacenamiento local');
});
dbReady.catch(() => { });

function run(storeName, mode, op) {
    return dbReady.then(db => new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, mode);
        const req = op(tx.objectStore(storeName));
        tx.oncomplete = () => resolve(req ? req.result : undefined);
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
    }));
}

export async function idbPut(key, value, storeName = 'files') {
    try { await run(storeName, 'readwrite', s => s.put(value, key)); return true; } catch (e) { return false; }
}

export async function idbGet(key, storeName = 'files') {
    try { return (await run(storeName, 'readonly', s => s.get(key))) || null; } catch (e) { return null; }
}

export async function idbDelete(key, storeName = 'files') {
    try { await run(storeName, 'readwrite', s => s.delete(key)); return true; } catch (e) { return false; }
}

export async function idbClear(storeName) {
    try { await run(storeName, 'readwrite', s => s.clear()); return true; } catch (e) { return false; }
}
