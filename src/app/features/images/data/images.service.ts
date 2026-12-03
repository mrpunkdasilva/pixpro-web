import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { Observable } from 'rxjs';

export type ImageArtifactKind = 'original' | 'preview' | 'processed';

import type { EffectType } from '@features/projects/data';
import type { Paginated } from '@features/shared/data';

import { environment } from '../../../../environments/environment';
import type {
  AiModel,
  ImageAiStage,
  ImageAsset,
  ImageDetection,
  ImageProcessInput,
  ImageProcessJob,
  ImageQuery,
  ImageReprocessInput,
  ImageSearchQuery,
  ImageStatus,
  ImageUpdate,
  ImageUploadInput,
  ImageUploadProgress,
} from './image.models';

const IMAGES_API_URL = `${environment.apiUrl}/images`;
const SEARCH_IMAGES_URL = `${IMAGES_API_URL}/search`;
const PROJECTS_API_URL = `${environment.apiUrl}/projects`;
const MAX_FIELD_ERRORS = 20;
const MAX_REASON_LENGTH = 200;
const REQUEST_ID_PATTERN = /^[A-Za-z0-9._:-]{1,64}$/;

export function sanitizeRequestId(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return REQUEST_ID_PATTERN.test(trimmed) ? trimmed : undefined;
}

export interface ImageFieldError {
  field: string;
  reason: string;
}

export interface ImageErrorMetadata {
  status?: number;
  code?: string;
  requestId?: string;
  fieldErrors?: ImageFieldError[];
}

export class ImageApiError extends Error {
  readonly status?: number;
  readonly code: string;
  readonly requestId?: string;
  readonly fieldErrors?: ImageFieldError[];

  constructor(code: string, metadata: ImageErrorMetadata = {}) {
    super(code);
    this.status = metadata.status;
    this.code = metadata.code ?? code;
    this.requestId = sanitizeRequestId(metadata.requestId);
    this.fieldErrors = metadata.fieldErrors;
  }
}

export class ImageValidationError extends ImageApiError {
  override readonly fieldErrors: ImageFieldError[];

  constructor(fieldErrors: ImageFieldError[], metadata: ImageErrorMetadata = {}) {
    super('image_validation_failed', { ...metadata, fieldErrors });
    this.fieldErrors = fieldErrors;
  }
}

export interface ImagePage extends Paginated<ImageAsset> {
  filters: Record<string, string>;
  sort: { by: string; order: string };
}

interface ImageApiResponse {
  _id?: string;
  id?: string;
  originalName: string;
  projectId?: string;
  mimeType?: string;
  sizeBytes?: number;
  width?: number;
  height?: number;
  effect?: EffectType;
  storageKey?: string;
  originalKey?: string;
  previewKey?: string;
  processedKey?: string;
  resultKey?: string;
  resultUrl?: string;
  url: string;
  previewUrl?: string | null;
  processedUrl?: string | null;
  detections?: ImageDetection[];
  status: string;
  processingStatus?: string;
  aiStatus?: string;
  aiStages?: Record<string, string>;
  createdAt: string;
  updatedAt: string;
}

interface PaginatedImagesApiResponse {
  items: ImageApiResponse[];
  page: number;
  limit: number;
  total: number;
  filters?: Record<string, string>;
  sort?: { by: string; order: string };
}

const apiStatuses: Record<string, ImageStatus> = {
  UPLOADED: 'pending',
  PROCESSING: 'processing',
  DONE: 'completed',
  FAILED: 'failed',
  EXPIRED: 'expired',
  pending: 'pending',
  processing: 'processing',
  completed: 'completed',
  failed: 'failed',
  expired: 'expired',
};

function imageUrl(id: string): string {
  return `${IMAGES_API_URL}/${encodeURIComponent(id)}`;
}

function toHttpParams(query: ImageQuery, q?: string): HttpParams {
  const page = Math.max(1, query.page ?? 1);
  const limit = Math.min(100, Math.max(1, query.pageSize ?? 10));
  let params = new HttpParams().set('page', page).set('limit', limit);

  if (q !== undefined) params = params.set('q', q.trim());
  if (query.status && query.status !== 'all') {
    params = params.set('status', toApiStatus(query.status));
  }
  if (query.projectId && query.projectId !== 'all') {
    params = params.set('projectId', query.projectId);
  }
  if (query.effect && query.effect !== 'all') {
    params = params.set('effect', query.effect);
  }
  if (query.aiStage && query.aiStage !== 'all') {
    params = params.set('aiStatus', query.aiStage);
  }
  if (query.dateFrom) params = params.set('uploadedFrom', query.dateFrom);
  if (query.dateTo) params = params.set('uploadedTo', query.dateTo);
  if (query.sortBy) params = params.set('sortBy', query.sortBy);
  if (query.order) params = params.set('order', query.order);

  return params;
}

function toImagePage(response: PaginatedImagesApiResponse): ImagePage {
  return {
    items: (response.items ?? []).map(toImageAsset),
    total: response.total,
    page: response.page,
    pageSize: response.limit,
    filters: response.filters ?? {},
    sort: response.sort ?? { by: 'createdAt', order: 'desc' },
  };
}

interface ImageErrorBody {
  code?: unknown;
  message?: unknown;
  requestId?: unknown;
  errors?: unknown;
}

function errorBody(error: HttpErrorResponse): ImageErrorBody | null {
  return typeof error.error === 'object' && error.error !== null ? (error.error as ImageErrorBody) : null;
}

function parseValidationErrors(error: unknown): ImageFieldError[] {
  if (!(error instanceof HttpErrorResponse) || (error.status !== 400 && error.status !== 422)) return [];
  const errors = errorBody(error)?.errors;
  if (!Array.isArray(errors)) return [];
  return errors
    .filter(
      (item): item is ImageFieldError =>
        typeof item === 'object' &&
        item !== null &&
        typeof item.field === 'string' &&
        item.field.length > 0 &&
        typeof item.reason === 'string' &&
        item.reason.trim().length > 0,
    )
    .slice(0, MAX_FIELD_ERRORS)
    .map((item) => ({ field: item.field, reason: item.reason.slice(0, MAX_REASON_LENGTH) }));
}

function validationErrorResponse(error: unknown): HttpErrorResponse | null {
  if (!(error instanceof HttpErrorResponse) || (error.status !== 400 && error.status !== 422)) return null;
  if (errorBody(error)?.message !== 'Validation failed' || parseValidationErrors(error).length === 0) return null;
  return error;
}

function imageErrorMetadata(error: HttpErrorResponse): ImageErrorMetadata {
  const body = errorBody(error);
  return {
    status: error.status,
    code: typeof body?.code === 'string' ? body.code : undefined,
    requestId:
      sanitizeRequestId(body?.requestId) ??
      sanitizeRequestId(error.headers.get('x-request-id')) ??
      sanitizeRequestId(error.headers.get('requestId')) ??
      undefined,
    fieldErrors: parseValidationErrors(error),
  };
}

@Injectable({ providedIn: 'root' })
export class ImagesService {
  private readonly http = inject(HttpClient);

  async list(query: ImageQuery = {}): Promise<ImagePage> {
    try {
      const response = await firstValueFrom(
        this.http.get<PaginatedImagesApiResponse>(IMAGES_API_URL, {
          params: toHttpParams(query),
        }),
      );
      return toImagePage(response);
    } catch (error) {
      const validationResponse = validationErrorResponse(error);
      if (validationResponse) {
        throw new ImageValidationError(
          parseValidationErrors(validationResponse),
          imageErrorMetadata(validationResponse),
        );
      }
      throw normalizeImageError(error);
    }
  }

  async search(query: ImageSearchQuery): Promise<ImagePage> {
    try {
      const response = await firstValueFrom(
        this.http.get<PaginatedImagesApiResponse>(SEARCH_IMAGES_URL, {
          params: toHttpParams(query, query.q),
        }),
      );
      return toImagePage(response);
    } catch (error) {
      const validationResponse = validationErrorResponse(error);
      if (validationResponse) {
        throw new ImageValidationError(
          parseValidationErrors(validationResponse),
          imageErrorMetadata(validationResponse),
        );
      }
      if (error instanceof HttpErrorResponse && error.status === 400) {
        throw new Error('image_search_query_empty');
      }
      throw normalizeImageError(error);
    }
  }

  async get(id: string): Promise<ImageAsset> {
    try {
      const response = await firstValueFrom(this.http.get<ImageApiResponse>(imageUrl(id)));
      return toImageAsset(response);
    } catch (error) {
      throw normalizeImageError(error);
    }
  }

  artifact(id: string, kind: ImageArtifactKind): Observable<Blob> {
    return this.http.get(`${imageUrl(id)}/artifacts/${kind}`, { responseType: 'blob' });
  }

  listAiModels(): Promise<AiModel[]> {
    return firstValueFrom(this.http.get<AiModel[]>(`${environment.apiUrl}/ai-models`));
  }

  async create(
    files: File[],
    input: ImageUploadInput,
    onProgress?: (progress: ImageUploadProgress) => void,
  ): Promise<ImageAsset[]> {
    const projectId = input.projectId;
    const formData = new FormData();
    for (const file of files) {
      formData.append('files', file, file.name);
    }
    formData.append('effects', input.effect);
    if (input.modelId !== undefined) formData.append('modelId', input.modelId);

    onProgress?.({
      fileIndex: 0,
      fileName: files[0]?.name ?? '',
      fileProgress: 50,
      overallProgress: 50,
      completedFiles: 0,
      totalFiles: files.length,
    });

    try {
      await firstValueFrom(
        this.http.post<{ batchId: string }>(`${PROJECTS_API_URL}/${encodeURIComponent(projectId)}/batches`, formData),
      );

      onProgress?.({
        fileIndex: files.length - 1,
        fileName: files[files.length - 1]?.name ?? '',
        fileProgress: 100,
        overallProgress: 100,
        completedFiles: files.length,
        totalFiles: files.length,
      });

      const listResponse = await this.list({ projectId });
      return listResponse.items.slice(0, files.length);
    } catch (error) {
      throw normalizeImageError(error);
    }
  }

  async update(id: string, input: ImageUpdate): Promise<ImageAsset> {
    try {
      const response = await firstValueFrom(
        this.http.patch<ImageApiResponse>(imageUrl(id), {
          originalName: input.name.trim(),
          projectId: input.projectId,
          effect: input.effect,
        }),
      );
      return toImageAsset(response);
    } catch (error) {
      throw normalizeImageError(error);
    }
  }

  async remove(id: string): Promise<void> {
    try {
      await firstValueFrom(this.http.delete<void>(imageUrl(id)));
    } catch (error) {
      throw normalizeImageError(error, 'image_delete_forbidden');
    }
  }

  async startProcessing(imageId: string, body: ImageProcessInput): Promise<ImageProcessJob> {
    try {
      return await firstValueFrom(this.http.post<ImageProcessJob>(`${imageUrl(imageId)}/process`, body));
    } catch (error) {
      throw normalizeImageError(error);
    }
  }

  async reprocess(
    id: string,
    input: ImageReprocessInput | EffectType,
    modelId?: string,
    parameters?: Record<string, string | number | boolean>,
  ): Promise<ImageAsset> {
    const body =
      typeof input === 'string'
        ? { effect: input, ...(modelId && { modelId }), ...(parameters && { parameters }) }
        : input;
    try {
      const response = await firstValueFrom(this.http.post<ImageApiResponse>(`${imageUrl(id)}/reprocess`, body));
      return toImageAsset(response);
    } catch (error) {
      throw normalizeImageError(error);
    }
  }
}

function toImageAsset(response: ImageApiResponse): ImageAsset {
  const id = response._id ?? response.id;
  if (!id) {
    throw new Error('image_id_missing');
  }
  const name = response.originalName;
  const projectId = response.projectId ?? null;
  const aiStatus = response.aiStatus as ImageAiStage | undefined;
  return {
    id,
    name,
    projectId,
    projectName: null,
    effect: response.effect ?? 'enhance',
    originalUrl: response.url,
    previewUrl: response.previewUrl ?? null,
    processedUrl: response.resultUrl ?? response.processedUrl ?? null,
    originalKey: response.originalKey ?? response.storageKey,
    previewKey: response.previewKey,
    resultKey: response.resultKey ?? response.processedKey,
    detections: response.detections ?? [],
    status: toImageStatus(response.status),
    processingStatus: response.processingStatus ? toImageStatus(response.processingStatus) : undefined,
    aiStatus,
    aiStages: response.aiStages
      ? Object.fromEntries(Object.entries(response.aiStages).map(([stage, status]) => [stage, toImageStatus(status)]))
      : undefined,
    mimeType: response.mimeType,
    size: response.sizeBytes ?? 0,
    width: response.width,
    height: response.height,
    uploadedAt: response.createdAt ?? new Date().toISOString(),
    updatedAt: response.updatedAt ?? new Date().toISOString(),
  };
}

function toApiStatus(status: ImageStatus): string {
  switch (status) {
    case 'pending':
      return 'UPLOADED';
    case 'processing':
      return 'PROCESSING';
    case 'completed':
      return 'DONE';
    case 'failed':
      return 'FAILED';
    case 'expired':
      return 'EXPIRED';
  }
}

function toImageStatus(status: string): ImageAsset['status'] {
  const imageStatus = apiStatuses[status];
  if (!imageStatus) throw new Error(`unsupported_image_status: ${status}`);
  return imageStatus;
}

function normalizeImageError(error: unknown, forbiddenCode = 'image_forbidden'): unknown {
  if (!(error instanceof HttpErrorResponse)) return error;
  const metadata = imageErrorMetadata(error);
  switch (error.status) {
    case 400:
      return new ImageApiError('image_bad_request', metadata);
    case 401:
      return new ImageApiError('image_unauthorized', metadata);
    case 403:
      return new ImageApiError(forbiddenCode, metadata);
    case 404:
      return new ImageApiError('image_not_found', metadata);
    case 409:
      return new ImageApiError('image_conflict', metadata);
    default:
      return error;
  }
}
