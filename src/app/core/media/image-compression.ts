export interface CompressionOptions {
  maxDimension?: number;
  quality?: number;
  maxBytes?: number;
  mimeType?: string;
  minBytesToCompress?: number;
}

export interface PreparedImage {
  file: File;
  originalSize: number;
  size: number;
  width: number;
  height: number;
  compressed: boolean;
}

const DEFAULT_MAX_DIMENSION = 2560;
const DEFAULT_QUALITY = 0.82;
const DEFAULT_MAX_BYTES = 1_500_000;
const DEFAULT_MIN_BYTES = 48 * 1024;
const MIN_QUALITY = 0.5;
const SKIPPED_EXTENSIONS = /\.(gif|svg|psd|tif|tiff)$/i;
const SKIPPED_TYPES = new Set([
  'image/gif',
  'image/svg+xml',
  'image/vnd.adobe.photoshop',
  'image/tiff',
  'image/x-tiff',
]);

export function isCompressibleImage(file: File): boolean {
  const type = file.type.toLowerCase();
  return Boolean(type.startsWith('image/') && !SKIPPED_TYPES.has(type) && !SKIPPED_EXTENSIONS.test(file.name));
}

export async function compressImage(file: File, options: CompressionOptions = {}): Promise<PreparedImage> {
  const fallback = originalImage(file);

  if (!isCompressibleImage(file) || typeof createImageBitmap !== 'function' || typeof document === 'undefined') {
    return fallback;
  }

  const maxDimension = Math.max(320, options.maxDimension ?? DEFAULT_MAX_DIMENSION);
  const minBytes = Math.max(0, options.minBytesToCompress ?? DEFAULT_MIN_BYTES);

  try {
    const bitmap = await createImageBitmap(file);
    const longestSide = Math.max(bitmap.width, bitmap.height);
    const scale = longestSide > maxDimension ? maxDimension / longestSide : 1;
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));

    if (scale === 1 && file.size <= minBytes) {
      bitmap.close();
      return { ...fallback, width, height };
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');

    if (!context) {
      bitmap.close();
      return { ...fallback, width, height };
    }

    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    context.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();

    const mimeType = options.mimeType ?? 'image/webp';
    const maxBytes = Math.max(64 * 1024, options.maxBytes ?? DEFAULT_MAX_BYTES);
    let quality = clamp(options.quality ?? DEFAULT_QUALITY, MIN_QUALITY, 0.95);
    let blob = await canvasToBlob(canvas, mimeType, quality);

    while (blob && blob.size > maxBytes && quality > MIN_QUALITY) {
      quality = Math.max(MIN_QUALITY, quality - 0.08);
      blob = await canvasToBlob(canvas, mimeType, quality);
    }

    if (!blob || blob.size >= file.size) {
      return { ...fallback, width, height };
    }

    const outputType = blob.type || mimeType;
    const compressedFile = new File([blob], withExtension(file.name, outputType), {
      type: outputType,
      lastModified: Date.now(),
    });

    return {
      file: compressedFile,
      originalSize: file.size,
      size: compressedFile.size,
      width,
      height,
      compressed: true,
    };
  } catch {
    return fallback;
  }
}

function originalImage(file: File): PreparedImage {
  return {
    file,
    originalSize: file.size,
    size: file.size,
    width: 0,
    height: 0,
    compressed: false,
  };
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  if (typeof canvas.toBlob !== 'function') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), type, quality));
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function withExtension(name: string, mimeType: string): string {
  const extension = extensionFor(mimeType);
  if (!extension) {
    return name;
  }
  return name.replace(/\.[^.]+$/, '') + extension;
}

function extensionFor(mimeType: string): string {
  switch (mimeType.toLowerCase()) {
    case 'image/webp':
      return '.webp';
    case 'image/avif':
      return '.avif';
    case 'image/jpeg':
      return '.jpg';
    case 'image/png':
      return '.png';
    default:
      return '';
  }
}
