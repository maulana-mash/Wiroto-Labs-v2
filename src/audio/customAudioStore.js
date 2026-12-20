// src/audio/customAudioStore.js
// Penyimpanan audio latar kustom milik pengguna secara offline via IndexedDB (aman untuk file MP3/WAV/M4A di HP & PC).

const DB_NAME = 'wiroto_custom_audio_v1';
const STORE_NAME = 'tracks';
const DB_VERSION = 1;

export const MAX_CUSTOM_AUDIO_BYTES = 25 * 1024 * 1024; // 25 MB per berkas

function hasIndexedDb() {
  return typeof indexedDB !== 'undefined';
}

function openDb() {
  if (!hasIndexedDb()) {
    return Promise.reject(new Error('Penyimpanan audio kustom tidak tersedia di lingkungan ini.'));
  }
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Gagal membuka IndexedDB audio kustom.'));
  });
}

function stripExtension(filename) {
  const clean = String(filename || 'Suara Kustom').trim();
  const base = clean.replace(/\.[^.]+$/, '').trim();
  return (base || clean).slice(0, 64);
}

export async function listCustomTracks() {
  if (!hasIndexedDb()) return [];
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const items = (req.result || [])
          .map(({ id, name, mime, size, addedAt }) => ({ id, name, mime, size, addedAt }))
          .sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0));
        resolve(items);
      };
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => db.close();
    });
  } catch {
    return [];
  }
}

export async function getCustomTrackRecord(id) {
  if (!hasIndexedDb() || !id) return null;
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => db.close();
    });
  } catch {
    return null;
  }
}

export async function saveCustomTrack(file) {
  if (!file) throw new Error('Berkas audio tidak ditemukan.');
  const mime = String(file.type || '');
  const looksAudio = mime.startsWith('audio/') || /\.(mp3|wav|m4a|aac|flac|webm|opus|ogg)$/i.test(file.name || '');
  if (!looksAudio) {
    throw new Error('Format berkas tidak didukung. Pilih berkas audio (MP3, WAV, M4A, atau lainnya).');
  }
  if (file.size > MAX_CUSTOM_AUDIO_BYTES) {
    throw new Error('Ukuran berkas melebihi batas 25 MB.');
  }
  if (file.size < 128) {
    throw new Error('Berkas audio tampak kosong atau rusak.');
  }

  const db = await openDb();
  const id = `usr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const record = {
    id,
    name: stripExtension(file.name),
    mime: mime || 'audio/mpeg',
    size: file.size,
    addedAt: Date.now(),
    blob: file,
  };

  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error('Gagal menyimpan berkas audio.'));
    };
  });

  return {
    id: record.id,
    name: record.name,
    mime: record.mime,
    size: record.size,
    addedAt: record.addedAt,
  };
}

export async function deleteCustomTrack(id) {
  if (!hasIndexedDb() || !id) return false;
  const db = await openDb();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error('Gagal menghapus berkas audio.'));
    };
  });
  return true;
}
