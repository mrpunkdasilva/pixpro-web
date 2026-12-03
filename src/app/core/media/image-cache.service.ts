import { Injectable } from '@angular/core';

import type { CloudinaryTransform } from './cloudinary';
import { cloudinaryOptimizedUrl, isHttpUrl } from './cloudinary';

export interface ImageCacheOptions {
  width?: number;
  transform?: CloudinaryTransform;
  ttlMs?: number;
}

interface CachedImage {
  key: string;
  blob: Blob;
  expiresAt: number;
  createdAt: number;
  bytes: number;
}

const DB_NAME = 'pixpro-media-cache';
const DB_VERSION = 1;
const STORE_NAME = 'images';
const DEFAULT_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MEMORY_LIMIT = 120;

@Injectable({ providedIn: 'root' })
export class ImageCacheService {
  private readonly memory = new Map<string, string>();
  private readonly inFlight = new Map<string, Promise<void>>();
  private database: Promise<IDBDatabase | null> | null = null;

  resolve(url: string, options: ImageCacheOptions = {}): string {
    if (!isHttpUrl(url)) {
      return url;
    }

    const optimized = cloudinaryOptimizedUrl(url, { ...options.transform, width: options.width });
    const cached = this.memory.get(optimized);

    if (cached) {
      this.touch(optimized, cached);
      return cached;
    }

    void this.cache(optimized, options.ttlMs ?? DEFAULT_TTL_MS);
    return optimized;
  }

  prefetch(url: string, options: ImageCacheOptions = {}): Promise<void> {
    if (!isHttpUrl(url)) {
      return Promise.resolve();
    }
    const optimized = cloudinaryOptimizedUrl(url, { ...options.transform, width: options.width });
    return this.cache(optimized, options.ttlMs ?? DEFAULT_TTL_MS);
  }

  clearMemory(): void {
    if (typeof URL.revokeObjectURL === 'function') {
      for (const objectUrl of this.memory.values()) {
        URL.revokeObjectURL(objectUrl);
      }
    }
    this.memory.clear();
  }

  async clear(): Promise<void> {
    this.clearMemory();
    const database = await this.openDatabase();
    if (!database) {
      return;
    }
    await runTransaction(database, 'readwrite', (store) => store.clear());
  }

  private cache(url: string, ttlMs: number): Promise<void> {
    const existing = this.inFlight.get(url);
    if (existing) {
      return existing;
    }

    const request = this.cacheRemote(url, ttlMs).finally(() => this.inFlight.delete(url));
    this.inFlight.set(url, request);
    return request;
  }

  private async cacheRemote(url: string, ttlMs: number): Promise<void> {
    const database = await this.openDatabase();
    if (!database) {
      return;
    }

    const cached = await readCached(database, url);
    if (cached && cached.expiresAt > Date.now()) {
      this.remember(url, cached.blob);
      return;
    }

    if (typeof fetch !== 'function') {
      return;
    }

    try {
      const response = await fetch(url, { mode: 'cors', credentials: 'omit' });
      if (!response.ok) {
        return;
      }
      const blob = await response.blob();
      if (blob.size === 0) {
        return;
      }

      const now = Date.now();
      await writeCached(database, {
        key: url,
        blob,
        expiresAt: now + Math.max(0, ttlMs),
        createdAt: now,
        bytes: blob.size,
      });
      this.remember(url, blob);
    } catch {
      // Cache failures never block image rendering.
    }
  }

  private remember(key: string, blob: Blob): void {
    if (typeof URL.createObjectURL !== 'function') {
      return;
    }

    const objectUrl = URL.createObjectURL(blob);
    this.touch(key, objectUrl);

    while (this.memory.size > MEMORY_LIMIT) {
      const oldest = this.memory.keys().next().value as string | undefined;
      if (!oldest) {
        break;
      }
      const value = this.memory.get(oldest);
      this.memory.delete(oldest);
      if (value && typeof URL.revokeObjectURL === 'function') {
        URL.revokeObjectURL(value);
      }
    }
  }

  private touch(key: string, objectUrl: string): void {
    this.memory.delete(key);
    this.memory.set(key, objectUrl);
  }

  private openDatabase(): Promise<IDBDatabase | null> {
    if (this.database) {
      return this.database;
    }

    this.database = new Promise((resolve) => {
      if (typeof indexedDB === 'undefined') {
        resolve(null);
        return;
      }

      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = () => {
        const database = request.result;
        const store = database.objectStoreNames.contains(STORE_NAME)
          ? request.transaction?.objectStore(STORE_NAME)
          : database.createObjectStore(STORE_NAME, { keyPath: 'key' });

        if (store && !store.indexNames.contains('expiresAt')) {
          store.createIndex('expiresAt', 'expiresAt');
        }
      };

      request.onsuccess = () => {
        const database = request.result;
        resolve(database);
        void removeExpired(database);
      };

      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    });

    return this.database;
  }
}

function readCached(database: IDBDatabase, key: string): Promise<CachedImage | null> {
  return new Promise((resolve) => {
    const transaction = database.transaction(STORE_NAME, 'readonly');
    const request = transaction.objectStore(STORE_NAME).get(key) as IDBRequest<CachedImage | undefined>;
    request.onsuccess = () => resolve(request.result ?? null);
    request.onerror = () => resolve(null);
  });
}

function writeCached(database: IDBDatabase, entry: CachedImage): Promise<void> {
  return new Promise((resolve) => {
    const transaction = database.transaction(STORE_NAME, 'readwrite');
    transaction.objectStore(STORE_NAME).put(entry);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => resolve();
    transaction.onabort = () => resolve();
  });
}

function removeExpired(database: IDBDatabase): Promise<void> {
  return new Promise((resolve) => {
    const transaction = database.transaction(STORE_NAME, 'readwrite');
    const index = transaction.objectStore(STORE_NAME).index('expiresAt');
    const request = index.openCursor(IDBKeyRange.upperBound(Date.now()));

    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) {
        return;
      }
      cursor.delete();
      cursor.continue();
    };

    transaction.oncomplete = () => resolve();
    transaction.onerror = () => resolve();
    transaction.onabort = () => resolve();
  });
}

function runTransaction(
  database: IDBDatabase,
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => void,
): Promise<void> {
  return new Promise((resolve) => {
    const transaction = database.transaction(STORE_NAME, mode);
    action(transaction.objectStore(STORE_NAME));
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => resolve();
    transaction.onabort = () => resolve();
  });
}
