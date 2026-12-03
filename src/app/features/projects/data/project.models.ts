export type EffectType = 'enhance' | 'remove-background' | 'upscale' | 'object-detection';

export type ProcessingStatus = 'pending' | 'processing' | 'completed' | 'failed';

export interface Project {
  id: string;
  name: string;
  description: string;
  ownerId: string;
  imageCount: number;
  coverUrl: string | null;
  coverImageId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectFolder {
  id: string;
  projectId: string;
  name: string;
  createdAt: string;
  updatedAt?: string;
}

export interface Detection {
  label: string;
  confidence: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ProjectImage {
  id: string;
  name: string;
  originalUrl: string;
  processedUrl: string | null;
  detections: Detection[];
  status: ProcessingStatus;
  size: number;
  uploadedAt: string;
  folderId: string | null;
  position: number;
}

export interface Batch {
  id: string;
  projectId: string;
  effect: EffectType;
  status: ProcessingStatus;
  totalImages: number;
  processedImages: number;
  createdAt: string;
  images: ProjectImage[];
}

export interface ProjectQuery {
  search?: string;
  page?: number;
  pageSize?: number;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ProjectInput {
  name: string;
  description: string;
}

export interface UploadProgress {
  fileIndex: number;
  fileName: string;
  fileProgress: number;
  overallProgress: number;
  completedFiles: number;
  totalFiles: number;
}

export const MAX_FILES_PER_BATCH = 20;
export const MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024;
export const MAX_PROJECT_IMAGES = 200;

export const ACCEPTED_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/tiff',
  'image/vnd.adobe.photoshop',
  'image/x-photoshop',
] as const;

export const ACCEPTED_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp', '.tif', '.tiff', '.psd'] as const;

export const EFFECTS: EffectType[] = ['enhance', 'remove-background', 'upscale', 'object-detection'];
