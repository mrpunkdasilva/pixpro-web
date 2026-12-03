import { environment } from '@env';

import type { CloudinaryConfig } from './cloudinary';
import { cloudinaryUploadUrl, isCloudinaryConfigured } from './cloudinary';
import type { CompressionOptions, PreparedImage } from './image-compression';
import { compressImage } from './image-compression';

export interface UploadImageOptions extends CompressionOptions {
  folder?: string;
  tags?: string[];
  context?: Record<string, string>;
  onProgress?: (percent: number) => void;
  mockStepMs?: number;
  mockSteps?: number;
}

export interface UploadedImage extends PreparedImage {
  url: string | null;
  publicId: string | null;
  format: string | null;
}

interface CloudinaryUploadResponse {
  secure_url?: string;
  public_id?: string;
  width?: number;
  height?: number;
  bytes?: number;
  format?: string;
  error?: { message?: string };
}

const DEFAULT_MOCK_STEP_MS = 70;
const DEFAULT_MOCK_STEPS = 3;

export async function prepareImage(file: File, options: CompressionOptions = {}): Promise<PreparedImage> {
  return compressImage(file, options);
}

export async function uploadPreparedImage(
  prepared: PreparedImage,
  options: UploadImageOptions = {},
): Promise<UploadedImage> {
  const config = environment.cloudinary;

  if (isCloudinaryConfigured(config)) {
    const result = await uploadToCloudinary(prepared, options, config);
    return { ...prepared, ...result };
  }

  await simulateProgress(options);
  return {
    ...prepared,
    url: null,
    publicId: null,
    format: prepared.file.type || null,
  };
}

export async function uploadImage(file: File, options: UploadImageOptions = {}): Promise<UploadedImage> {
  const prepared = await prepareImage(file, options);
  return uploadPreparedImage(prepared, options);
}

async function uploadToCloudinary(
  prepared: PreparedImage,
  options: UploadImageOptions,
  config: CloudinaryConfig,
): Promise<Pick<UploadedImage, 'url' | 'publicId' | 'format' | 'width' | 'height' | 'size'>> {
  const endpoint = cloudinaryUploadUrl(config);
  const cloudName = config.cloudName?.trim();
  const uploadPreset = config.uploadPreset?.trim();

  if (!endpoint || !cloudName || !uploadPreset) {
    throw new Error('cloudinary_not_configured');
  }

  const folder = joinFolder(config.folder, options.folder);
  const form = new FormData();
  form.append('file', prepared.file);
  form.append('upload_preset', uploadPreset);
  if (folder) {
    form.append('folder', folder);
  }
  if (options.tags?.length) {
    form.append('tags', options.tags.join(','));
  }
  if (options.context) {
    const context = Object.entries(options.context)
      .filter(([, value]) => value.trim().length > 0)
      .map(([key, value]) => `${key}=${value}`)
      .join('|');
    if (context) {
      form.append('context', context);
    }
  }

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', endpoint);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        options.onProgress?.(Math.min(100, (event.loaded / event.total) * 100));
      }
    };

    xhr.onload = () => {
      const response = parseResponse(xhr.responseText);
      if (xhr.status >= 200 && xhr.status < 300 && response?.secure_url) {
        options.onProgress?.(100);
        resolve({
          url: response.secure_url,
          publicId: response.public_id ?? null,
          format: response.format ?? prepared.file.type ?? null,
          width: response.width ?? prepared.width,
          height: response.height ?? prepared.height,
          size: response.bytes ?? prepared.size,
        });
        return;
      }
      reject(new Error(response?.error?.message ?? `cloudinary_upload_failed_${xhr.status}`));
    };

    xhr.onerror = () => reject(new Error('cloudinary_network_error'));
    xhr.onabort = () => reject(new Error('cloudinary_upload_aborted'));
    xhr.send(form);
  });
}

async function simulateProgress(options: UploadImageOptions): Promise<void> {
  const steps = Math.max(1, options.mockSteps ?? DEFAULT_MOCK_STEPS);
  const stepMs = Math.max(0, options.mockStepMs ?? DEFAULT_MOCK_STEP_MS);

  for (let step = 1; step <= steps; step += 1) {
    await wait(stepMs);
    options.onProgress?.((step / steps) * 100);
  }
}

function parseResponse(text: string): CloudinaryUploadResponse | null {
  try {
    return JSON.parse(text) as CloudinaryUploadResponse;
  } catch {
    return null;
  }
}

function joinFolder(base: string | undefined, folder: string | undefined): string {
  return [base, folder]
    .map((part) => part?.trim().replace(/^\/+|\/+$/g, '') ?? '')
    .filter(Boolean)
    .join('/');
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
