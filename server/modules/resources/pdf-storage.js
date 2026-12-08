import { randomBytes } from 'node:crypto';
import { constants } from 'node:fs';
import { link, lstat, mkdir, open, readdir, unlink } from 'node:fs/promises';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const storageRoot = fileURLToPath(new URL('../../../storage/', import.meta.url));
const keyPattern = /^[a-f0-9]{48}\.pdf$/;

export function isPdfStorageKey(key) {
  return typeof key === 'string' && key.length === 52 && keyPattern.test(key);
}

class InvalidStoredFileError extends Error {}

export function newStorageKey() {
  return randomBytes(24).toString('hex') + '.pdf';
}

export function safePdfName(value) {
  const base = typeof value === 'string' ? value.split(/[\\/]/).at(-1) : '';
  const cleaned = base.toWellFormed().replace(/[\p{Cc}\p{Cf}]/gu, '').trim();
  if (!/\.pdf$/i.test(cleaned)) return 'document.pdf';
  const stem = [...cleaned.slice(0, -4)].slice(0, 175).join('').trim();
  return (stem || 'document') + '.pdf';
}

export function createPdfStorage(root = storageRoot) {
  const parent = resolve(root);
  const directories = { staged: join(parent, 'tmp'), final: join(parent, 'uploads') };
  const uploads = new Set();
  let acceptingUploads = true;

  function pathFor(kind, key) {
    if (!isPdfStorageKey(key)) {
      throw new Error('Invalid generated storage key.');
    }
    const directory = directories[kind];
    const path = resolve(directory, kind === 'staged' ? key + '.part' : key);
    if (dirname(path) !== directory) throw new Error('Invalid storage path.');
    return path;
  }

  const storage = {
    beginUpload() {
      if (!acceptingUploads) return null;
      const { promise, resolve } = Promise.withResolvers();
      uploads.add(promise);
      return () => {
        uploads.delete(promise);
        resolve();
      };
    },
    stopUploads() {
      acceptingUploads = false;
      return Promise.all(uploads);
    },
    async initialize() {
      for (const path of [parent, ...Object.values(directories)]) {
        await mkdir(path, { recursive: true, mode: 0o700 });
        if (!(await lstat(path)).isDirectory()) throw new Error('Invalid storage directory.');
      }
    },
    async acquireMaintenanceLock() {
      const path = join(parent, '.maintenance.lock');
      const handle = await open(path, 'wx', 0o600);
      return async () => {
        await handle.close();
        await unlink(path);
      };
    },
    stage(key) {
      return open(pathFor('staged', key), 'wx', 0o600);
    },
    promote(key) {
      // Both roots are on the same volume. A hard link never overwrites an existing key.
      return link(pathFor('staged', key), pathFor('final', key));
    },
    async openFile(kind, key) {
      const path = pathFor(kind, key);
      const initial = await lstat(path);
      if (!initial.isFile()) throw new InvalidStoredFileError('Invalid stored file.');
      const handle = await open(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
      try {
        const stat = await handle.stat();
        if (!stat.isFile() || stat.dev !== initial.dev || stat.ino !== initial.ino) {
          throw new InvalidStoredFileError('Stored file changed while opening.');
        }
        return { handle, stat };
      } catch (error) {
        await handle.close();
        throw error;
      }
    },
    async checkStoredPdf(key, expectedSize) {
      // A missing or unavailable storage root is infrastructure failure.
      if (!(await lstat(directories.final)).isDirectory()) throw new Error('PDF directory unavailable.');
      let file;
      try {
        file = await storage.openFile('final', key);
      } catch (error) {
        if (error.code === 'ENOENT') return 'missing';
        if (error instanceof InvalidStoredFileError) return 'invalid';
        throw error;
      }
      try {
        return String(file.stat.size) === String(expectedSize) ? 'ok' : 'invalid';
      } finally {
        await file.handle.close();
      }
    },
    async remove(kind, key) {
      const path = pathFor(kind, key);
      try {
        if (!(await lstat(path)).isFile()) throw new Error('Invalid stored file.');
        await unlink(path);
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
      }
    },
    async candidates(kind, cutoff) {
      const entries = await readdir(directories[kind], { withFileTypes: true });
      const keys = [];
      for (const entry of entries) {
        if (!entry.isFile()) continue;
        if (kind === 'staged' && !entry.name.endsWith('.part')) continue;
        const key = kind === 'staged' ? entry.name.slice(0, -5) : entry.name;
        if (key.length !== 52 || !keyPattern.test(key)) continue;
        const stat = await lstat(pathFor(kind, key));
        if (stat.isFile() && stat.mtimeMs < cutoff) keys.push(key);
      }
      return keys;
    }
  };
  return storage;
}

export async function removeSafely(storage, kind, key) {
  try {
    await storage.remove(kind, key);
  } catch {
    console.warn('PDF storage cleanup failed. Reconcile storage during maintenance.');
  }
}
