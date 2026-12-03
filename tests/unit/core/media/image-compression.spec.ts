import { compressImage, isCompressibleImage } from '@core/media';

const originalCreateImageBitmap = (globalThis as { createImageBitmap?: unknown }).createImageBitmap;

const imageFile = (name = 'photo.png', bytes = 200 * 1024, type = 'image/png'): File =>
  new File([new Uint8Array(bytes)], name, { type });

const installBitmap = (width: number, height: number): { close: jest.Mock } => {
  const close = jest.fn();
  (globalThis as unknown as { createImageBitmap: jest.Mock }).createImageBitmap = jest
    .fn()
    .mockResolvedValue({ width, height, close });
  return { close };
};

const installCanvas = (
  drawToBlob: (callback: BlobCallback, type?: string, quality?: number) => void,
  context: unknown = { imageSmoothingEnabled: false, imageSmoothingQuality: 'low', drawImage: jest.fn() },
): { toBlob: jest.Mock } => {
  const toBlob = jest.fn(drawToBlob);
  const canvas = {
    width: 0,
    height: 0,
    getContext: jest.fn(() => context),
    toBlob,
  };
  const originalCreateElement = document.createElement.bind(document);
  jest.spyOn(document, 'createElement').mockImplementation(((tagName: string) => {
    if (tagName === 'canvas') {
      return canvas as unknown as HTMLElement;
    }
    return originalCreateElement(tagName);
  }) as typeof document.createElement);
  return { toBlob };
};

const blobOf = (bytes: number, type = 'image/webp'): Blob => new Blob([new Uint8Array(bytes)], { type });

describe('image compression', () => {
  afterEach(() => {
    jest.restoreAllMocks();
    if (originalCreateImageBitmap) {
      (globalThis as unknown as { createImageBitmap: unknown }).createImageBitmap = originalCreateImageBitmap;
    } else {
      delete (globalThis as { createImageBitmap?: unknown }).createImageBitmap;
    }
  });

  it('recognizes compressible raster images', () => {
    expect(isCompressibleImage(imageFile())).toBe(true);
    expect(isCompressibleImage(imageFile('animation.gif', 10, 'image/gif'))).toBe(false);
    expect(isCompressibleImage(imageFile('vector.svg', 10, 'image/svg+xml'))).toBe(false);
    expect(isCompressibleImage(imageFile('layout.psd', 10, 'image/vnd.adobe.photoshop'))).toBe(false);
    expect(isCompressibleImage(imageFile('scan.tiff', 10, 'application/octet-stream'))).toBe(false);
    expect(isCompressibleImage(imageFile('notes.txt', 10, 'text/plain'))).toBe(false);
  });

  it('returns the original file when the browser cannot decode it', async () => {
    const file = imageFile();
    const prepared = await compressImage(file);

    expect(prepared.file).toBe(file);
    expect(prepared.compressed).toBe(false);
    expect(prepared.originalSize).toBe(file.size);
    expect(prepared.size).toBe(file.size);
  });

  it('resizes and re-encodes large images as WebP', async () => {
    const { close } = installBitmap(4000, 3000);
    const { toBlob } = installCanvas((callback) => callback(blobOf(100)));

    const prepared = await compressImage(imageFile());

    expect(close).toHaveBeenCalled();
    expect(toBlob).toHaveBeenCalledWith(expect.any(Function), 'image/webp', 0.82);
    expect(prepared.compressed).toBe(true);
    expect(prepared.width).toBe(2560);
    expect(prepared.height).toBe(1920);
    expect(prepared.file.name).toBe('photo.webp');
    expect(prepared.file.type).toBe('image/webp');
    expect(prepared.size).toBe(100);
  });

  it('keeps dimensions for small images without re-encoding', async () => {
    installBitmap(800, 600);
    const { toBlob } = installCanvas((callback) => callback(blobOf(100)));

    const prepared = await compressImage(imageFile('small.png', 10 * 1024));

    expect(toBlob).not.toHaveBeenCalled();
    expect(prepared.width).toBe(800);
    expect(prepared.height).toBe(600);
    expect(prepared.compressed).toBe(false);
  });

  it('lowers quality until the result fits the byte budget', async () => {
    installBitmap(1200, 900);
    const { toBlob } = installCanvas((callback) => {
      const size = toBlob.mock.calls.length === 1 ? 2_000_000 : 150_000;
      callback(blobOf(size));
    });

    const prepared = await compressImage(imageFile());

    expect(toBlob).toHaveBeenCalledTimes(2);
    expect(toBlob.mock.calls[1][2]).toBeLessThan(toBlob.mock.calls[0][2] as number);
    expect(prepared.compressed).toBe(true);
    expect(prepared.size).toBe(150_000);
  });

  it('falls back when the canvas cannot be used', async () => {
    installBitmap(4000, 3000);
    installCanvas((callback) => callback(blobOf(100)), null);

    const prepared = await compressImage(imageFile());

    expect(prepared.compressed).toBe(false);
    expect(prepared.width).toBe(2560);
    expect(prepared.height).toBe(1920);
  });

  it('falls back when encoding produces no blob or a larger blob', async () => {
    installBitmap(3000, 2000);
    installCanvas((callback) => callback(null));

    const empty = await compressImage(imageFile());
    expect(empty.compressed).toBe(false);

    jest.restoreAllMocks();
    installBitmap(3000, 2000);
    installCanvas((callback) => callback(blobOf(400 * 1024)));

    const larger = await compressImage(imageFile());
    expect(larger.compressed).toBe(false);
    expect(larger.width).toBe(2560);
    expect(larger.height).toBe(1707);
  });

  it('falls back when decoding fails', async () => {
    (globalThis as unknown as { createImageBitmap: jest.Mock }).createImageBitmap = jest
      .fn()
      .mockRejectedValue(new Error('decode_failed'));

    const prepared = await compressImage(imageFile());

    expect(prepared.compressed).toBe(false);
    expect(prepared.width).toBe(0);
    expect(prepared.height).toBe(0);
  });

  it('supports jpeg and png output names', async () => {
    installBitmap(2000, 1000);
    installCanvas((callback) => callback(blobOf(90, 'image/jpeg')));

    const jpeg = await compressImage(imageFile('portrait.png'), { mimeType: 'image/jpeg' });
    expect(jpeg.file.name).toBe('portrait.jpg');

    jest.restoreAllMocks();
    installBitmap(2000, 1000);
    installCanvas((callback) => callback(blobOf(90, '')));

    const fallbackType = await compressImage(imageFile('portrait.png'), { mimeType: 'image/avif' });
    expect(fallbackType.file.name).toBe('portrait.avif');
  });
});
