import type { EffectiveAiConfig, EffectType } from '@features/projects/data';

import type { PageQuery } from '@features/shared/data';

export type ImageStatus = 'pending' | 'processing' | 'completed' | 'failed' | 'expired';
export type ImageSortField = 'name' | 'createdAt' | 'size';
export type ImageSortOrder = 'asc' | 'desc';
export type ImageAiStage = 'NOT_REQUESTED' | 'PENDING' | 'DONE' | 'FAILED';

export const IMAGE_SORT_FIELDS: ImageSortField[] = ['name', 'createdAt', 'size'];
export const IMAGE_SORT_ORDERS: ImageSortOrder[] = ['asc', 'desc'];
export const IMAGE_AI_STAGES: ImageAiStage[] = ['NOT_REQUESTED', 'PENDING', 'DONE', 'FAILED'];

export interface ImageDetection {
  label: string;
  confidence: number;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
}

export interface ImageAsset {
  id: string;
  name: string;
  projectId: string | null;
  projectName: string | null;
  effect: EffectType;
  originalUrl: string;
  previewUrl?: string | null;
  processedUrl: string | null;
  originalKey?: string;
  previewKey?: string;
  resultKey?: string;
  detections: ImageDetection[];
  status: ImageStatus;
  processingStatus?: ImageStatus;
  aiStatus?: ImageAiStage;
  aiStages?: Record<string, ImageStatus>;
  mimeType?: string;
  size: number;
  width?: number;
  height?: number;
  uploadedAt: string;
  updatedAt: string;
}

export interface ImageQuery extends PageQuery {
  projectId?: string;
  status?: ImageStatus | 'all';
  effect?: EffectType | 'all';
  aiStage?: ImageAiStage | 'all';
  dateFrom?: string;
  dateTo?: string;
  sortBy?: ImageSortField;
  order?: ImageSortOrder;
}

export interface ImageSearchQuery extends ImageQuery {
  q: string;
}

export interface ImageUpdate {
  name: string;
  projectId: string | null;
  effect: EffectType;
}

export interface ImageReprocessInput {
  effect: EffectType;
  modelId?: string;
  parameters?: Record<string, string | number | boolean>;
}

export interface ImageProcessInput {
  effect?: string;
  modelId?: string;
  parameters?: Record<string, string | number | boolean>;
}

export interface ImageProcessJob {
  id: string;
  jobId: string;
  imageId: string;
  effect: string;
  modelId: string | null;
  status: 'queued';
  stage: 'preparation';
  parameters: Record<string, string | number | boolean>;
  effectiveAiConfig: EffectiveAiConfig | null;
  correlationId: string;
  duplicate: boolean;
  createdAt: string;
}

export interface ImageUploadInput {
  projectId: string;
  effect: EffectType;
  modelId?: string;
}

export interface AiParameterSchema {
  type: 'number' | 'select' | 'boolean';
  default: string | number | boolean;
  min?: number;
  max?: number;
  step?: number;
  enum?: Array<string | number | boolean>;
  description: string;
  unit?: string;
}

export interface AiModel {
  id: string;
  name: string;
  provider: string;
  description: string;
  operation: 'detect-objects' | 'remove-background' | 'upscale';
  parameters: Record<string, AiParameterSchema>;
}

export function aiOperationForEffect(effect: EffectType): AiModel['operation'] | null {
  if (effect === 'object-detection') return 'detect-objects';
  if (effect === 'remove-background' || effect === 'upscale') return effect;
  return null;
}

export interface ImageUploadProgress {
  fileIndex: number;
  fileName: string;
  fileProgress: number;
  overallProgress: number;
  completedFiles: number;
  totalFiles: number;
}
