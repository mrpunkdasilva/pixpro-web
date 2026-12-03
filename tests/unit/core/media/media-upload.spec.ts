import { environment } from '@env';
import type { PreparedImage } from '@core/media';
import { prepareImage, uploadImage, uploadPreparedImage } from '@core/media';

const originalXhr = (globalThis as { XMLHttpRequest?: typeof XMLHttpRequest }).XMLHttpRequest;

class FakeXhr {
  static last: FakeXhr | null = null;
  readonly upload = { onprogress: null as ((event: ProgressEvent) => void) | null };
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onabort: (() => void) | null = null;
  status = 0;
  responseText = '';
  method = '';
  url = '';

  open(method: string, url: string): void {
    this.method = method;
    this.url = url;
  }

  send(): void {
    FakeXhr.last = this;
  }
}

const file = (): File => new File([new Uint8Array(80 * 1024)], 'sample.png', { type: 'image/png' });

const prepared = (): PreparedImage => ({
  file: file(),
  originalSize: 80 * 1024,
  size: 80 * 1024,
  width: 400,
  height: 300,
  compressed: false,
});

const setCloudinary = (cloudName: string, uploadPreset: string, folder = 'pixpro'): void => {
  environment.cloudinary.cloudName = cloudName;
  environment.cloudinary.uploadPreset = uploadPreset;
  environment.cloudinary.folder = folder;
};

describe('media upload pipeline', () => {
  beforeEach(() => {
    setCloudinary('', '');
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
    setCloudinary('', '');
    if (originalXhr) {
      (globalThis as unknown as { XMLHttpRequest: typeof XMLHttpRequest }).XMLHttpRequest = originalXhr;
    } else {
      delete (globalThis as { XMLHttpRequest?: typeof XMLHttpRequest }).XMLHttpRequest;
    }
    FakeXhr.last = null;
  });

  it('prepares files without uploading when Cloudinary is not configured', async () => {
    const input = file();
    const result = await prepareImage(input);

    expect(result.file).toBe(input);
    expect(result.compressed).toBe(false);
  });

  it('simulates progress with the local fallback', async () => {
    jest.useFakeTimers();
    const progress: number[] = [];
    const promise = uploadImage(file(), {
      mockStepMs: 10,
      mockSteps: 2,
      onProgress: (value) => progress.push(value),
    });

    await jest.advanceTimersByTimeAsync(25);
    const result = await promise;

    expect(progress).toEqual([50, 100]);
    expect(result.url).toBeNull();
    expect(result.publicId).toBeNull();
    expect(result.format).toBe('image/png');
  });

  it('uploads to Cloudinary with folder, tags, context and progress', async () => {
    setCloudinary('demo', 'unsigned-preset', 'pixpro');
    (globalThis as unknown as { XMLHttpRequest: typeof XMLHttpRequest }).XMLHttpRequest =
      FakeXhr as unknown as typeof XMLHttpRequest;
    const append = jest.spyOn(FormData.prototype, 'append');
    const progress: number[] = [];

    const promise = uploadPreparedImage(prepared(), {
      folder: 'projects/p-1',
      tags: ['enhance', 'project'],
      context: { project_id: 'p-1', empty: '  ' },
      onProgress: (value) => progress.push(value),
    });

    const xhr = FakeXhr.last as FakeXhr;
    expect(xhr.method).toBe('POST');
    expect(xhr.url).toBe('https://api.cloudinary.com/v1_1/demo/image/upload');
    expect(append).toHaveBeenCalledWith('upload_preset', 'unsigned-preset');
    expect(append).toHaveBeenCalledWith('folder', 'pixpro/projects/p-1');
    expect(append).toHaveBeenCalledWith('tags', 'enhance,project');
    expect(append).toHaveBeenCalledWith('context', 'project_id=p-1');

    xhr.upload.onprogress?.({ lengthComputable: true, loaded: 40, total: 100 } as ProgressEvent);
    xhr.status = 200;
    xhr.responseText = JSON.stringify({
      secure_url: 'https://res.cloudinary.com/demo/image/upload/v1/pixpro/sample.webp',
      public_id: 'pixpro/sample',
      width: 1200,
      height: 900,
      bytes: 54_321,
      format: 'webp',
    });
    xhr.onload?.();

    const result = await promise;

    expect(progress).toEqual([40, 100]);
    expect(result.url).toBe('https://res.cloudinary.com/demo/image/upload/v1/pixpro/sample.webp');
    expect(result.publicId).toBe('pixpro/sample');
    expect(result.width).toBe(1200);
    expect(result.height).toBe(900);
    expect(result.size).toBe(54_321);
    expect(result.format).toBe('webp');
  });

  it('uses the root upload folder when no subfolder is provided', async () => {
    setCloudinary('demo', 'unsigned-preset', 'pixpro');
    (globalThis as unknown as { XMLHttpRequest: typeof XMLHttpRequest }).XMLHttpRequest =
      FakeXhr as unknown as typeof XMLHttpRequest;
    const append = jest.spyOn(FormData.prototype, 'append');

    const promise = uploadPreparedImage(prepared());
    const xhr = FakeXhr.last as FakeXhr;
    xhr.status = 200;
    xhr.responseText = JSON.stringify({ secure_url: 'https://res.cloudinary.com/demo/upload.jpg' });
    xhr.onload?.();

    const result = await promise;

    expect(append).toHaveBeenCalledWith('folder', 'pixpro');
    expect(result.publicId).toBeNull();
    expect(result.format).toBe('image/png');
  });

  it('rejects with the Cloudinary error message', async () => {
    setCloudinary('demo', 'unsigned-preset');
    (globalThis as unknown as { XMLHttpRequest: typeof XMLHttpRequest }).XMLHttpRequest =
      FakeXhr as unknown as typeof XMLHttpRequest;

    const promise = uploadPreparedImage(prepared());
    const xhr = FakeXhr.last as FakeXhr;
    xhr.status = 400;
    xhr.responseText = JSON.stringify({ error: { message: 'invalid preset' } });
    xhr.onload?.();

    await expect(promise).rejects.toThrow('invalid preset');
  });

  it('rejects on HTTP failure, network error and abort', async () => {
    setCloudinary('demo', 'unsigned-preset');
    (globalThis as unknown as { XMLHttpRequest: typeof XMLHttpRequest }).XMLHttpRequest =
      FakeXhr as unknown as typeof XMLHttpRequest;

    const httpFailure = uploadPreparedImage(prepared());
    const first = FakeXhr.last as FakeXhr;
    first.status = 500;
    first.responseText = 'not-json';
    first.onload?.();
    await expect(httpFailure).rejects.toThrow('cloudinary_upload_failed_500');

    const networkFailure = uploadPreparedImage(prepared());
    (FakeXhr.last as FakeXhr).onerror?.();
    await expect(networkFailure).rejects.toThrow('cloudinary_network_error');

    const aborted = uploadPreparedImage(prepared());
    (FakeXhr.last as FakeXhr).onabort?.();
    await expect(aborted).rejects.toThrow('cloudinary_upload_aborted');
  });
});
