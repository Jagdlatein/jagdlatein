import { validFieldDay } from './revier-inspection';
import { REVIER_PHOTO_MAX_SAVED_BYTES } from './revier-photo-storage';

const storeName = 'finds';
export const trackLimit = 30;

// One device-local collection per account. Keys are never put into the URL.
// Use compound database keys so clearing a single find never affects a sibling.
function validScope(account, territory) {
  return typeof account === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(account) &&
    typeof territory === 'string' && /^[a-z0-9][a-z0-9_-]{0,63}$/i.test(territory);
}

export function validTrack(track) {
  return !!track && typeof track.id === 'string' && /^[a-z0-9_-]{1,64}$/i.test(track.id) &&
    validFieldDay(track.day) && typeof track.label === 'string' && !!track.label.trim() && track.label.length <= 80 &&
    !/[\u0000-\u001f\u007f]/.test(track.label) && typeof track.note === 'string' && track.note.length <= 240 &&
    Array.isArray(track.position) && track.position.length === 2 && track.position.every(Number.isFinite) &&
    Math.abs(track.position[0]) <= 180 && Math.abs(track.position[1]) <= 90 &&
    (track.photo === null || track.photo instanceof Blob && track.photo.type === 'image/jpeg' &&
      track.photo.size > 0 && track.photo.size <= REVIER_PHOTO_MAX_SAVED_BYTES);
}

export async function localTracks(account, territory, current, operation='read', track=null) {
  const stopped = 'Revier gewechselt. Bitte erneut öffnen.';
  const errorText = 'Lokaler Speicher nicht verfügbar. Bitte Website-Speicher und freien Platz prüfen.';
  if (!validScope(account, territory) || !current()) throw Error(stopped);
  if (track && operation !== 'read') {
    const {id, day, label, note, photo, position} = track;
    track = {id, day, label, note, photo, position: Array.isArray(position) ? [...position] : null};
  }
  if (!['read','add','remove'].includes(operation) || operation !== 'read' && !validTrack(track)) throw Error('Bitte Angaben zum Fund prüfen.');
  const db = await new Promise((resolve, reject) => {
    let failed = false;
    try {
      const open = window.indexedDB.open('jagdlatein-spuren-v1', 1);
      open.onupgradeneeded = () => {
        if (!current() || failed) { open.transaction.abort(); return; }
        open.result.createObjectStore(storeName, { keyPath: ['account','territory','id'] });
      };
      open.onblocked = open.onerror = () => { failed = true; reject(Error(errorText)); };
      open.onsuccess = () => failed ? open.result.close() : resolve(open.result);
    } catch { reject(Error(errorText)); }
  });
  try {
    if (!current()) throw Error(stopped);
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, operation === 'read' ? 'readonly' : 'readwrite');
      const store = tx.objectStore(storeName);
      const range = IDBKeyRange.bound([account, territory, ''], [account, territory, '\uffff']);
      let result, error = errorText;
      tx.onabort = tx.onerror = () => reject(Error(error));
      tx.oncomplete = () => current() ? resolve(result) : reject(Error(stopped));
      const records = store.getAll(range, trackLimit + 1);
      records.onsuccess = () => {
        if (!current()) { error = stopped; tx.abort(); return; }
        const rows = records.result;
        if (rows.length > trackLimit || !rows.every(row => row.account === account && row.territory === territory && validTrack(row))) {
          error = 'Lokale Funde konnten nicht sicher gelesen werden.'; tx.abort(); return;
        }
        if (operation === 'add') {
          if (rows.length >= trackLimit) { error = '30 Funde im Revier. Bitte zuerst einen alten Fund entfernen.'; tx.abort(); return; }
          const {id, day, label, note, photo, position} = track;
          const entry = {id, day, label, note, photo, position, account, territory};
          store.add(entry); rows.push(entry);
        }
        if (operation === 'remove') store.delete([account,territory,track.id]);
        result = rows.filter(row => operation !== 'remove' || row.id !== track.id)
          .sort((a,b) => b.day.localeCompare(a.day) || b.id.localeCompare(a.id));
      };
    });
  } finally { db.close(); }
}
