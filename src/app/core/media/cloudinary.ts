export interface CloudinaryConfig {
  cloudName?: string;
  uploadPreset?: string;
  folder?: string;
}

export interface CloudinaryTransform {
  width?: number;
  height?: number;
  crop?: 'limit' | 'fill' | 'scale' | 'fit';
  quality?: string | number;
  format?: string;
  dpr?: string | number;
}

const CLOUDINARY_URL_PATTERN = /res\.cloudinary\.com\/[^/]+\/(?:image|video|raw)\/upload\//;
const DEFAULT_WIDTHS = [320, 640, 960, 1280, 1600];

export function isCloudinaryUrl(url: string | null | undefined): url is string {
  return Boolean(url && CLOUDINARY_URL_PATTERN.test(url));
}

export function isCloudinaryConfigured(config: CloudinaryConfig | null | undefined): boolean {
  return Boolean(config?.cloudName?.trim() && config.uploadPreset?.trim());
}

export function cloudinaryUploadUrl(config: CloudinaryConfig | null | undefined): string | null {
  const cloudName = config?.cloudName?.trim();
  if (!cloudName || !config?.uploadPreset?.trim()) {
    return null;
  }
  return `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`;
}

export function cloudinaryOptimizedUrl(url: string, transform: CloudinaryTransform = {}): string {
  if (!isCloudinaryUrl(url)) {
    return url;
  }

  const format = transform.format ?? 'auto';
  const quality = transform.quality ?? 'auto';
  const crop = transform.crop ?? 'limit';
  const parts = [`f_${format}`, `q_${quality}`];

  if (transform.width) {
    parts.push(`c_${crop}`, `w_${Math.max(1, Math.round(transform.width))}`);
  }
  if (transform.height) {
    parts.push(`h_${Math.max(1, Math.round(transform.height))}`);
  }
  if (transform.dpr) {
    parts.push(`dpr_${transform.dpr}`);
  }

  return url.replace(CLOUDINARY_URL_PATTERN, (match) => `${match}${parts.join(',')}/`);
}

export function cloudinarySrcSet(
  url: string,
  widths: number[] = DEFAULT_WIDTHS,
  transform: CloudinaryTransform = {},
): string | undefined {
  if (!isCloudinaryUrl(url)) {
    return undefined;
  }

  const uniqueWidths = [...new Set(widths.filter((width) => Number.isFinite(width) && width > 0))]
    .map((width) => Math.round(width))
    .sort((a, b) => a - b);

  if (uniqueWidths.length === 0) {
    return undefined;
  }

  return uniqueWidths.map((width) => `${cloudinaryOptimizedUrl(url, { ...transform, width })} ${width}w`).join(', ');
}

export function isHttpUrl(url: string | null | undefined): url is string {
  return Boolean(url && /^https?:\/\//i.test(url));
}
