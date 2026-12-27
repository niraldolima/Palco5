import {
  type Block,
  type RepertoireBackup,
  type Song,
  type StorageStats,
} from '../types/repertoire';

const DB_NAME = 'palco5_db';
const DB_VERSION = 1;
const STORE_BLOCKS = 'blocks';
const STORE_SONGS = 'songs';
const STORE_BLOBS = 'audioBlobs';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_BLOCKS)) {
        const blockStore = db.createObjectStore(STORE_BLOCKS, { keyPath: 'id' });
        blockStore.createIndex('order', 'order', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_SONGS)) {
        const songStore = db.createObjectStore(STORE_SONGS, { keyPath: 'id' });
        songStore.createIndex('blockId', 'blockId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_BLOBS)) {
        db.createObjectStore(STORE_BLOBS, { keyPath: 'songId' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      dbPromise = null;
      reject(request.error ?? new Error('Falha ao abrir banco offline.'));
    };
  });

  return dbPromise;
}

function reqToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Erro no IndexedDB.'));
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Transação IndexedDB falhou.'));
    tx.onabort = () => reject(tx.error ?? new Error('Transação IndexedDB abortada.'));
  });
}

export async function loadAllData(): Promise<{ blocks: Block[]; songs: Song[] }> {
  const db = await openDb();
  const tx = db.transaction([STORE_BLOCKS, STORE_SONGS], 'readonly');
  const [blocks, songs] = await Promise.all([
    reqToPromise<Block[]>(tx.objectStore(STORE_BLOCKS).getAll()),
    reqToPromise<Song[]>(tx.objectStore(STORE_SONGS).getAll()),
  ]);
  await txDone(tx);

  blocks.sort((a, b) => a.order - b.order || a.createdAt - b.createdAt);
  songs.sort((a, b) => a.order - b.order || a.createdAt - b.createdAt);
  return { blocks, songs };
}

export async function saveBlock(block: Block): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE_BLOCKS, 'readwrite');
  tx.objectStore(STORE_BLOCKS).put(block);
  await txDone(tx);
}

export async function saveBlocksBulk(blocks: Block[]): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE_BLOCKS, 'readwrite');
  const store = tx.objectStore(STORE_BLOCKS);
  for (const block of blocks) {
    store.put(block);
  }
  await txDone(tx);
}

export async function deleteBlockCascade(blockId: string, songIds: string[]): Promise<void> {
  const db = await openDb();
  const tx = db.transaction([STORE_BLOCKS, STORE_SONGS, STORE_BLOBS], 'readwrite');
  tx.objectStore(STORE_BLOCKS).delete(blockId);
  const songStore = tx.objectStore(STORE_SONGS);
  const blobStore = tx.objectStore(STORE_BLOBS);
  for (const songId of songIds) {
    songStore.delete(songId);
    blobStore.delete(songId);
  }
  await txDone(tx);
}

export async function saveSong(song: Song, audioBlob?: Blob): Promise<void> {
  const db = await openDb();
  const stores = audioBlob ? [STORE_SONGS, STORE_BLOBS] : [STORE_SONGS];
  const tx = db.transaction(stores, 'readwrite');
  tx.objectStore(STORE_SONGS).put(song);
  if (audioBlob) {
    tx.objectStore(STORE_BLOBS).put({ songId: song.id, blob: audioBlob });
  }
  await txDone(tx);
}

export async function saveSongsBulk(songs: Song[]): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE_SONGS, 'readwrite');
  const store = tx.objectStore(STORE_SONGS);
  for (const song of songs) {
    store.put(song);
  }
  await txDone(tx);
}

export async function deleteSong(songId: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction([STORE_SONGS, STORE_BLOBS], 'readwrite');
  tx.objectStore(STORE_SONGS).delete(songId);
  tx.objectStore(STORE_BLOBS).delete(songId);
  await txDone(tx);
}

export async function deleteAudioBlob(songId: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE_BLOBS, 'readwrite');
  tx.objectStore(STORE_BLOBS).delete(songId);
  await txDone(tx);
}

export async function saveBatch(
  newBlocks: Block[],
  entries: Array<{ song: Song; audioBlob?: Blob }>,
): Promise<void> {
  const db = await openDb();
  const tx = db.transaction([STORE_BLOCKS, STORE_SONGS, STORE_BLOBS], 'readwrite');
  const blockStore = tx.objectStore(STORE_BLOCKS);
  const songStore = tx.objectStore(STORE_SONGS);
  const blobStore = tx.objectStore(STORE_BLOBS);

  for (const block of newBlocks) {
    blockStore.put(block);
  }
  for (const entry of entries) {
    songStore.put(entry.song);
    if (entry.audioBlob) {
      blobStore.put({ songId: entry.song.id, blob: entry.audioBlob });
    }
  }
  await txDone(tx);
}

export async function getAudioBlob(songId: string): Promise<Blob | null> {
  const db = await openDb();
  const tx = db.transaction(STORE_BLOBS, 'readonly');
  const record = await reqToPromise<{ songId: string; blob: Blob } | undefined>(
    tx.objectStore(STORE_BLOBS).get(songId),
  );
  await txDone(tx);
  return record?.blob ?? null;
}

export async function getStorageStats(songs: Song[]): Promise<StorageStats> {
  const localSongs = songs.filter((s) => s.sourceType === 'local');
  const localAudioBytes = localSongs.reduce((acc, s) => acc + (s.fileSize ?? 0), 0);

  let usageBytes = localAudioBytes;
  let quotaBytes = 0;
  let isPersisted = false;

  if (typeof navigator !== 'undefined' && navigator.storage) {
    try {
      const estimate = await navigator.storage.estimate();
      if (typeof estimate.usage === 'number') usageBytes = Math.max(estimate.usage, localAudioBytes);
      if (typeof estimate.quota === 'number') quotaBytes = estimate.quota;
    } catch {
      // Silencioso em navegadores sem suporte
    }
    try {
      if (navigator.storage.persisted) {
        isPersisted = await navigator.storage.persisted();
      }
    } catch {
      // Ignora erro
    }
  }

  return {
    usageBytes,
    quotaBytes,
    localAudioBytes,
    localSongCount: localSongs.length,
    isPersisted,
  };
}

export async function requestPersistentStorage(): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.persist) {
    try {
      return await navigator.storage.persist();
    } catch {
      return false;
    }
  }
  return false;
}

export function buildBackupJson(blocks: Block[], songs: Song[]): string {
  const payload: RepertoireBackup = {
    app: 'Palco5',
    version: 1,
    exportedAt: new Date().toISOString(),
    blocks,
    songs,
  };
  return JSON.stringify(payload, null, 2);
}

export function parseBackupJson(raw: string): { blocks: Block[]; songs: Song[] } {
  const data = JSON.parse(raw) as Partial<RepertoireBackup>;
  if (!Array.isArray(data.blocks) || !Array.isArray(data.songs)) {
    throw new Error('Arquivo de backup inválido.');
  }
  return {
    blocks: data.blocks,
    songs: data.songs,
  };
}
