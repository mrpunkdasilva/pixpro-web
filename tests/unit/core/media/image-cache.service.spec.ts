import { ImageCacheService } from '@core/media';

const IMAGE_URL = 'https://res.cloudinary.com/demo/image/upload/v1/pixpro/sample.jpg';
const OPTIMIZED_640 = 'https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,c_limit,w_640/v1/pixpro/sample.jpg';

class FakeRequest<T> {
  result!: T;
  onsuccess: (() => void) | null = null;
  onerror: (() => void) | null = null;
}

class FakeCursor {
  constructor(
    private readonly entry: { key: string; expiresAt: number },
    private readonly remove: () => void,
    private readonly advance: () => void,
  ) {}

  delete(): void {
    this.remove();
  }

  continue(): void {
    this.advance();
  }
}

class FakeStore {
  readonly data = new Map<string, { key: string; blob: Blob; expiresAt: number; bytes: number }>();
  readonly indexNames = {
    names: new Set<string>(),
    contains: (name: string): boolean => this.indexNames.names.has(name),
    add: (name: string): void => {
      this.indexNames.names.add(name);
    },
  };

  createIndex(name: string): void {
    this.indexNames.add(name);
  }

  index(): { openCursor: (range?: { upper?: number }) => FakeRequest<FakeCursor | null> } {
    return { openCursor: (range) => this.openCursor(range) };
  }

  get(key: string): FakeRequest<{ key: string; blob: Blob; expiresAt: number; bytes: number } | undefined> {
    const request = new FakeRequest<{ key: string; blob: Blob; expiresAt: number; bytes: number } | undefined>();
    queueMicrotask(() => {
      request.result = this.data.get(key);
      request.onsuccess?.();
    });
    return request;
  }

  put(entry: { key: string; blob: Blob; expiresAt: number; bytes: number }): void {
    this.data.set(entry.key, entry);
  }

  clear(): void {
    this.data.clear();
  }

  private openCursor(range?: { upper?: number }): FakeRequest<FakeCursor | null> {
    const request = new FakeRequest<FakeCursor | null>();
    const entries = [...this.data.values()].filter(
      (entry) => range?.upper === undefined || entry.expiresAt <= range.upper,
    );
    let index = 0;

    const next = (): void => {
      const entry = entries[index];
      index += 1;
      if (!entry) {
        request.result = null;
        request.onsuccess?.();
        return;
      }
      request.result = new FakeCursor(
        entry,
        () => this.data.delete(entry.key),
        () => queueMicrotask(next),
      );
      request.onsuccess?.();
    };

    queueMicrotask(next);
    return request;
  }
}

class FakeTransaction {
  oncomplete: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onabort: (() => void) | null = null;

  constructor(private readonly store: FakeStore) {
    queueMicrotask(() => this.oncomplete?.());
  }

  objectStore(): FakeStore {
    return this.store;
  }
}

class FakeDatabase {
  readonly stores = new Map<string, FakeStore>();
  get objectStoreNames(): { contains: (name: string) => boolean } {
    return { contains: (name: string) => this.stores.has(name) };
  }

  createObjectStore(name: string): FakeStore {
    const store = new FakeStore();
    this.stores.set(name, store);
    return store;
  }

  transaction(name: string): FakeTransaction {
    return new FakeTransaction(this.stores.get(name) as FakeStore);
  }
}

class FakeOpenRequest {
  readonly result = new FakeDatabase();
  onupgradeneeded: (() => void) | null = null;
  onsuccess: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onblocked: (() => void) | null = null;
}

const originalIndexedDb = (globalThis as { indexedDB?: IDBFactory }).indexedDB;
const originalKeyRange = (globalThis as { IDBKeyRange?: typeof IDBKeyRange }).IDBKeyRange;
const originalCreateObjectUrl = URL.createObjectURL;
const originalRevokeObjectUrl = URL.revokeObjectURL;

const installFakeIndexedDb = (
  mode: 'success' | 'error' | 'blocked' = 'success',
): { request: FakeOpenRequest; open: jest.Mock } => {
  const request = new FakeOpenRequest();
  const open = jest.fn(() => {
    queueMicrotask(() => {
      if (mode === 'success') {
        request.onupgradeneeded?.();
        request.onsuccess?.();
      } else if (mode === 'blocked') {
        request.onblocked?.();
      } else {
        request.onerror?.();
      }
    });
    return request;
  });
  (globalThis as unknown as { indexedDB: { open: jest.Mock } }).indexedDB = { open };
  (globalThis as unknown as { IDBKeyRange: unknown }).IDBKeyRange = {
    upperBound: (upper: number) => ({ upper }),
  };
  return { request, open };
};

const flash = async (): Promise<void> => {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
};

describe('ImageCacheService', () => {
  beforeEach(() => {
    Object.defineProperty(URL, 'createObjectURL', {
      value: jest.fn(() => `blob:cached-${Math.random()}`),
      writable: true,
      configurable: true,
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      value: jest.fn(),
      writable: true,
      configurable: true,
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
    if (originalIndexedDb) {
      (globalThis as unknown as { indexedDB: IDBFactory }).indexedDB = originalIndexedDb;
    } else {
      delete (globalThis as { indexedDB?: IDBFactory }).indexedDB;
    }
    if (originalKeyRange) {
      (globalThis as unknown as { IDBKeyRange: typeof IDBKeyRange }).IDBKeyRange = originalKeyRange;
    } else {
      delete (globalThis as { IDBKeyRange?: typeof IDBKeyRange }).IDBKeyRange;
    }
    Object.defineProperty(URL, 'createObjectURL', {
      value: originalCreateObjectUrl,
      writable: true,
      configurable: true,
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      value: originalRevokeObjectUrl,
      writable: true,
      configurable: true,
    });
  });

  it('leaves non-HTTP URLs untouched', async () => {
    const service = new ImageCacheService();

    expect(service.resolve('data:image/png;base64,abc')).toBe('data:image/png;base64,abc');
    await expect(service.prefetch('blob:local')).resolves.toBeUndefined();
  });

  it('returns optimized Cloudinary URLs', () => {
    const service = new ImageCacheService();

    expect(service.resolve(IMAGE_URL, { width: 640 })).toBe(OPTIMIZED_640);
  });

  it('fetches, writes and reuses cached images', async () => {
    installFakeIndexedDb();
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      blob: async () => new Blob([new Uint8Array(32)], { type: 'image/webp' }),
    });
    (globalThis as unknown as { fetch: jest.Mock }).fetch = fetchMock;

    const service = new ImageCacheService();
    await service.prefetch(IMAGE_URL, { width: 640, ttlMs: 60_000 });

    expect(fetchMock).toHaveBeenCalledWith(OPTIMIZED_640, { mode: 'cors', credentials: 'omit' });
    expect(service.resolve(IMAGE_URL, { width: 640 })).toMatch(/^blob:cached-/);
  });

  it('does not re-fetch valid entries across service instances', async () => {
    const { request } = installFakeIndexedDb();
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      blob: async () => new Blob(['cached']),
    });
    (globalThis as unknown as { fetch: jest.Mock }).fetch = fetchMock;

    const first = new ImageCacheService();
    await first.prefetch(IMAGE_URL, { width: 640, ttlMs: 60_000 });

    const second = new ImageCacheService();
    await second.prefetch(IMAGE_URL, { width: 640, ttlMs: 60_000 });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(request.result.stores.get('images')?.data.size).toBe(1);
  });

  it('re-fetches expired entries', async () => {
    installFakeIndexedDb();
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      blob: async () => new Blob(['cached']),
    });
    (globalThis as unknown as { fetch: jest.Mock }).fetch = fetchMock;

    const first = new ImageCacheService();
    await first.prefetch(IMAGE_URL, { width: 640, ttlMs: 0 });

    const second = new ImageCacheService();
    await second.prefetch(IMAGE_URL, { width: 640, ttlMs: 0 });

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('ignores failed, empty and non-2xx responses', async () => {
    installFakeIndexedDb();
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce({ ok: false, blob: async () => new Blob(['x']) })
      .mockResolvedValueOnce({ ok: true, blob: async () => new Blob([]) })
      .mockRejectedValueOnce(new Error('network'));
    (globalThis as unknown as { fetch: jest.Mock }).fetch = fetchMock;

    const service = new ImageCacheService();
    await expect(service.prefetch(IMAGE_URL, { width: 640 })).resolves.toBeUndefined();
    await expect(service.prefetch(IMAGE_URL, { width: 641 })).resolves.toBeUndefined();
    await expect(service.prefetch(IMAGE_URL, { width: 642 })).resolves.toBeUndefined();
  });

  it('clears memory and persisted entries', async () => {
    const { request } = installFakeIndexedDb();
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      blob: async () => new Blob(['cached']),
    });
    (globalThis as unknown as { fetch: jest.Mock }).fetch = fetchMock;

    const service = new ImageCacheService();
    await service.prefetch(IMAGE_URL, { width: 640 });
    await service.clear();

    expect(URL.revokeObjectURL).toHaveBeenCalled();
    expect(request.result.stores.get('images')?.data.size).toBe(0);
  });

  it('works without IndexedDB and when opening fails', async () => {
    delete (globalThis as { indexedDB?: IDBFactory }).indexedDB;
    const noDb = new ImageCacheService();

    await expect(noDb.prefetch(IMAGE_URL, { width: 640 })).resolves.toBeUndefined();
    await expect(noDb.clear()).resolves.toBeUndefined();

    installFakeIndexedDb('error');
    const failed = new ImageCacheService();
    await expect(failed.prefetch(IMAGE_URL, { width: 640 })).resolves.toBeUndefined();

    installFakeIndexedDb('blocked');
    const blocked = new ImageCacheService();
    await expect(blocked.prefetch(IMAGE_URL, { width: 640 })).resolves.toBeUndefined();
  });

  it('deduplicates in-flight requests', async () => {
    installFakeIndexedDb();
    let release: (value: { ok: boolean; blob: () => Promise<Blob> }) => void = () => undefined;
    const pending = new Promise<{ ok: boolean; blob: () => Promise<Blob> }>((resolve) => {
      release = resolve;
    });
    const fetchMock = jest.fn(() => pending);
    (globalThis as unknown as { fetch: jest.Mock }).fetch = fetchMock;

    const service = new ImageCacheService();
    const first = service.prefetch(IMAGE_URL, { width: 640 });
    const second = service.prefetch(IMAGE_URL, { width: 640 });
    release({ ok: true, blob: async () => new Blob(['x']) });

    await Promise.all([first, second, flash()]);

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
