import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { prepareImage, uploadPreparedImage } from '@core/media';
import type { UploadedImage } from '@core/media';

import { environment } from '../../../../environments/environment';
import type {
  Batch,
  Detection,
  EffectType,
  Paginated,
  Project,
  ProjectFolder,
  ProjectImage,
  ProjectInput,
  ProcessingStatus,
  ProjectQuery,
  UploadProgress,
} from './project.models';

const UPLOAD_STEP_MS = 80;
const UPLOAD_STEPS = 4;
const PROJECTS_API_URL = `${environment.apiUrl}/projects`;
const IMAGES_API_URL = `${environment.apiUrl}/images`;
const GALLERY_PAGE_SIZE = 100;
export const MAX_FOLDER_NAME_LENGTH = 60;

interface ProjectApiResponse {
  id: string;
  name: string;
  description: string | null;
  ownerId: string;
  status: string;
  imageCount?: number;
  coverUrl?: string | null;
  coverImageId?: string | null;
  createdAt: string;
  updatedAt: string;
}

interface ImageDetectionApiResponse {
  label: string;
  confidence: number;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
}

interface ImageApiResponse {
  _id?: string;
  id?: string;
  originalName: string;
  url: string;
  processedUrl?: string | null;
  detections?: ImageDetectionApiResponse[];
  status: string;
  sizeBytes?: number;
  createdAt: string;
  folderId?: string | null;
  position?: number;
}

interface PaginatedProjectsApiResponse {
  items: ProjectApiResponse[];
  totalItems: number;
  totalPages: number;
  currentPage: number;
}

interface PaginatedImagesApiResponse {
  items: ImageApiResponse[];
  page: number;
  limit: number;
  total: number;
}

interface AddProjectImagesApiResponse {
  projectId: string;
  imageCount: number;
}

interface ProjectFolderApiResponse {
  id: string;
  projectId: string;
  name: string;
  createdAt: string;
  updatedAt?: string;
}

const apiImageStatuses: Record<string, ProcessingStatus> = {
  UPLOADED: 'pending',
  PROCESSING: 'processing',
  DONE: 'completed',
  FAILED: 'failed',
  pending: 'pending',
  processing: 'processing',
  completed: 'completed',
  failed: 'failed',
};

let sequence = 0;

@Injectable({ providedIn: 'root' })
export class ProjectsService {
  private readonly http = inject(HttpClient);
  private readonly projectsState = signal<Project[]>([]);
  private readonly batchesState = signal<Batch[]>([]);
  private readonly projectImagesState = signal<Record<string, ProjectImage[]>>({});

  async list(query: ProjectQuery = {}): Promise<Paginated<Project>> {
    const page = Math.max(1, query.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, query.pageSize ?? 6));
    const search = (query.search ?? '').trim();

    let params = new HttpParams()
      .set('page', page)
      .set('limit', pageSize)
      .set('sortBy', 'updatedAt')
      .set('order', 'desc');

    if (search) {
      params = params.set('search', search);
    }

    const response = await firstValueFrom(this.http.get<PaginatedProjectsApiResponse>(PROJECTS_API_URL, { params }));

    const items = response.items.map(toProject);
    for (const project of items) {
      this.upsertProject(project);
    }

    return {
      items,
      total: response.totalItems,
      page: response.currentPage,
      pageSize,
    };
  }

  async get(id: string): Promise<Project> {
    try {
      const response = await firstValueFrom(
        this.http.get<ProjectApiResponse>(`${PROJECTS_API_URL}/${encodeURIComponent(id)}`),
      );
      const project = toProject(response);
      this.upsertProject(project);
      return project;
    } catch (error) {
      throw normalizeProjectError(error);
    }
  }

  async create(input: ProjectInput): Promise<Project> {
    try {
      const response = await firstValueFrom(
        this.http.post<ProjectApiResponse>(PROJECTS_API_URL, {
          name: input.name.trim(),
          description: input.description.trim(),
        }),
      );
      const project = toProject(response);
      this.upsertProject(project);
      return project;
    } catch (error) {
      throw normalizeProjectError(error);
    }
  }

  async update(id: string, input: ProjectInput): Promise<Project> {
    try {
      const response = await firstValueFrom(
        this.http.patch<ProjectApiResponse>(`${PROJECTS_API_URL}/${encodeURIComponent(id)}`, {
          name: input.name.trim(),
          description: input.description.trim(),
        }),
      );
      const project = toProject(response);
      this.upsertProject(project);
      return project;
    } catch (error) {
      throw normalizeProjectError(error);
    }
  }

  async remove(id: string, confirmation?: string): Promise<void> {
    try {
      const body = confirmation === undefined ? undefined : { confirmation: confirmation.trim() };
      await firstValueFrom(
        this.http.delete<void>(`${PROJECTS_API_URL}/${encodeURIComponent(id)}`, body ? { body } : {}),
      );
    } catch (error) {
      throw normalizeProjectError(error);
    }
    this.projectsState.update((projects) => projects.filter((project) => project.id !== id));
    this.projectImagesState.update((state) => {
      const next = { ...state };
      delete next[id];
      return next;
    });
  }

  async batches(projectId: string): Promise<Batch[]> {
    try {
      const images = (await this.fetchImages(projectId)).map((item, index) => toProjectImage(item, index));
      this.projectImagesState.update((state) => ({ ...state, [projectId]: images }));
      this.syncProject(projectId);
      return this.batchesFor(projectId);
    } catch (error) {
      throw normalizeProjectError(error);
    }
  }

  async galleryImages(): Promise<ProjectImage[]> {
    try {
      const images = await this.fetchImages();
      return images.map((item, index) => toProjectImage(item, index));
    } catch (error) {
      throw normalizeProjectError(error);
    }
  }

  async addImages(projectId: string, imageIds: string[]): Promise<AddProjectImagesApiResponse> {
    try {
      const response = await firstValueFrom(
        this.http.post<AddProjectImagesApiResponse>(`${PROJECTS_API_URL}/${encodeURIComponent(projectId)}/images`, {
          imageIds,
        }),
      );
      this.projectsState.update((projects) =>
        projects.map((project) =>
          project.id === projectId ? { ...project, imageCount: response.imageCount } : project,
        ),
      );
      return response;
    } catch (error) {
      throw normalizeAddImagesError(error);
    }
  }

  async folders(projectId: string): Promise<ProjectFolder[]> {
    try {
      const response = await firstValueFrom(
        this.http.get<ProjectFolderApiResponse[]>(`${PROJECTS_API_URL}/${encodeURIComponent(projectId)}/folders`),
      );
      return response.map(toProjectFolder);
    } catch (error) {
      throw normalizeFolderError(error);
    }
  }

  async createFolder(projectId: string, name: string): Promise<ProjectFolder> {
    const normalized = this.normalizeFolderName(name);
    try {
      const response = await firstValueFrom(
        this.http.post<ProjectFolderApiResponse>(`${PROJECTS_API_URL}/${encodeURIComponent(projectId)}/folders`, {
          name: normalized,
        }),
      );
      return toProjectFolder(response);
    } catch (error) {
      throw normalizeFolderError(error);
    }
  }

  async renameFolder(projectId: string, folderId: string, name: string): Promise<ProjectFolder> {
    const normalized = this.normalizeFolderName(name);
    try {
      const response = await firstValueFrom(
        this.http.patch<ProjectFolderApiResponse>(
          `${PROJECTS_API_URL}/${encodeURIComponent(projectId)}/folders/${encodeURIComponent(folderId)}`,
          { name: normalized },
        ),
      );
      return toProjectFolder(response);
    } catch (error) {
      throw normalizeFolderError(error);
    }
  }

  async removeFolder(projectId: string, folderId: string): Promise<void> {
    try {
      await firstValueFrom(
        this.http.delete<void>(
          `${PROJECTS_API_URL}/${encodeURIComponent(projectId)}/folders/${encodeURIComponent(folderId)}`,
        ),
      );
    } catch (error) {
      throw normalizeFolderError(error);
    }
    this.projectImagesState.update((state) => ({
      ...state,
      [projectId]: (state[projectId] ?? []).map((image) =>
        image.folderId === folderId ? { ...image, folderId: null } : image,
      ),
    }));
    this.batchesState.update((batches) =>
      batches.map((batch) =>
        batch.projectId === projectId
          ? {
              ...batch,
              images: batch.images.map((image) => (image.folderId === folderId ? { ...image, folderId: null } : image)),
            }
          : batch,
      ),
    );
    this.syncProject(projectId);
  }

  async moveImage(projectId: string, imageId: string, folderId: string | null): Promise<void> {
    try {
      await firstValueFrom(
        this.http.patch<void>(`${IMAGES_API_URL}/${encodeURIComponent(imageId)}/folder`, { folderId }),
      );
    } catch (error) {
      throw normalizeMoveError(error);
    }
    this.updateProjectImage(projectId, imageId, { folderId });
    this.syncProject(projectId);
  }

  async setCover(projectId: string, imageId: string): Promise<Project> {
    try {
      const response = await firstValueFrom(
        this.http.patch<ProjectApiResponse>(`${PROJECTS_API_URL}/${encodeURIComponent(projectId)}/cover`, {
          imageId,
        }),
      );
      const project = toProject(response);
      this.upsertProject(project);
      return project;
    } catch (error) {
      throw normalizeCoverError(error);
    }
  }

  async clearCover(projectId: string): Promise<Project> {
    try {
      const response = await firstValueFrom(
        this.http.patch<ProjectApiResponse>(`${PROJECTS_API_URL}/${encodeURIComponent(projectId)}/cover`, {
          imageId: null,
        }),
      );
      const project = toProject(response);
      this.upsertProject(project);
      return project;
    } catch (error) {
      throw normalizeCoverError(error);
    }
  }

  async reorderImages(projectId: string, orderedImageIds: string[]): Promise<void> {
    const previousLoaded = this.projectImagesState()[projectId];
    const previousBatches = this.batchesState();
    this.applyPositions(projectId, orderedImageIds);

    try {
      await firstValueFrom(
        this.http.patch<void>(`${PROJECTS_API_URL}/${encodeURIComponent(projectId)}/images/order`, {
          imageIds: orderedImageIds,
        }),
      );
    } catch (error) {
      this.projectImagesState.update((state) => ({
        ...state,
        [projectId]: previousLoaded ?? [],
      }));
      this.batchesState.set(previousBatches);
      throw normalizeReorderError(error);
    }
  }

  async upload(
    projectId: string,
    files: File[],
    effect: EffectType,
    onProgress?: (progress: UploadProgress) => void,
  ): Promise<Batch> {
    const totalFiles = files.length;
    const preparedFiles = await Promise.all(files.map((file) => prepareImage(file)));
    const totalBytes = preparedFiles.reduce((total, item) => total + item.size, 0) || 1;
    let uploadedBytes = 0;
    const uploaded: UploadedImage[] = [];

    for (let index = 0; index < preparedFiles.length; index += 1) {
      const prepared = preparedFiles[index];
      const result = await uploadPreparedImage(prepared, {
        folder: `projects/${projectId}`,
        tags: [effect, 'project'],
        context: { project_id: projectId },
        mockStepMs: UPLOAD_STEP_MS,
        mockSteps: UPLOAD_STEPS,
        onProgress: (fileProgress) => {
          onProgress?.({
            fileIndex: index,
            fileName: files[index]?.name ?? prepared.file.name,
            fileProgress,
            overallProgress: ((uploadedBytes + (prepared.size * fileProgress) / 100) / totalBytes) * 100,
            completedFiles: index,
            totalFiles,
          });
        },
      });
      uploadedBytes += prepared.size;
      uploaded.push(result);
    }

    onProgress?.({
      fileIndex: Math.max(totalFiles - 1, 0),
      fileName: files[totalFiles - 1]?.name ?? '',
      fileProgress: 100,
      overallProgress: 100,
      completedFiles: totalFiles,
      totalFiles,
    });

    const now = new Date().toISOString();
    const startPosition = this.projectImages(projectId).reduce((max, image) => Math.max(max, image.position), -1) + 1;
    const images: ProjectImage[] = uploaded.map((item, index) => ({
      id: uid('image'),
      name: files[index]?.name ?? item.file.name,
      originalUrl: item.url ?? URL.createObjectURL(item.file),
      processedUrl: null,
      detections: [],
      status: 'processing',
      size: item.size,
      uploadedAt: now,
      folderId: null,
      position: startPosition + index,
    }));

    const batch: Batch = {
      id: uid('batch'),
      projectId,
      effect,
      status: 'processing',
      totalImages: totalFiles,
      processedImages: 0,
      createdAt: now,
      images,
    };

    this.batchesState.update((batches) => [batch, ...batches]);
    this.syncProject(projectId);
    return batch;
  }

  async advanceProcessing(projectId: string): Promise<boolean> {
    await wait(150);
    const hasProcessing = this.batchesState().some(
      (batch) => batch.projectId === projectId && batch.status === 'processing',
    );
    if (!hasProcessing) {
      return false;
    }

    this.batchesState.update((batches) =>
      batches.map((batch) => {
        if (batch.projectId !== projectId || batch.status !== 'processing') {
          return batch;
        }
        const step = Math.max(1, Math.ceil(batch.totalImages / 3));
        const processed = Math.min(batch.totalImages, batch.processedImages + step);
        const images = batch.images.map((image, index) => {
          if (index >= processed || image.status === 'completed') {
            return image;
          }
          return { ...image, status: 'completed' as const };
        });
        const status = processed >= batch.totalImages ? 'completed' : 'processing';
        return { ...batch, processedImages: processed, status, images };
      }),
    );

    this.syncProject(projectId);
    return this.batchesState().some((batch) => batch.projectId === projectId && batch.status === 'processing');
  }

  private async fetchImages(projectId?: string): Promise<ImageApiResponse[]> {
    const images: ImageApiResponse[] = [];
    let page = 1;
    let total = 0;

    do {
      let params = new HttpParams().set('page', page).set('limit', GALLERY_PAGE_SIZE);
      if (projectId) {
        params = params.set('projectId', projectId);
      }
      const response = await firstValueFrom(this.http.get<PaginatedImagesApiResponse>(IMAGES_API_URL, { params }));
      const batch = response.items ?? [];
      if (batch.length === 0) {
        break;
      }
      images.push(...batch);
      total = response.total ?? images.length;
      page += 1;
    } while (images.length < total);

    return images;
  }

  private projectImages(projectId: string): ProjectImage[] {
    const loaded = this.projectImagesState()[projectId] ?? [];
    const local = this.batchesState()
      .filter((batch) => batch.projectId === projectId)
      .flatMap((batch) => batch.images);
    return [...loaded, ...local].slice().sort((a, b) => a.position - b.position);
  }

  private batchesFor(projectId: string): Batch[] {
    const images = this.projectImagesState()[projectId] ?? [];
    const local = this.batchesState().filter((batch) => batch.projectId === projectId);
    const apiBatch: Batch | null =
      images.length > 0
        ? {
            id: `project-images-${projectId}`,
            projectId,
            effect: 'enhance',
            status: 'completed',
            totalImages: images.length,
            processedImages: images.length,
            createdAt: images[images.length - 1]?.uploadedAt ?? new Date().toISOString(),
            images,
          }
        : null;

    return [...(apiBatch ? [apiBatch] : []), ...local].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  private updateProjectImage(projectId: string, imageId: string, patch: Partial<ProjectImage>): void {
    this.projectImagesState.update((state) => ({
      ...state,
      [projectId]: (state[projectId] ?? []).map((image) => (image.id === imageId ? { ...image, ...patch } : image)),
    }));
    this.batchesState.update((batches) =>
      batches.map((batch) =>
        batch.projectId === projectId
          ? {
              ...batch,
              images: batch.images.map((image) => (image.id === imageId ? { ...image, ...patch } : image)),
            }
          : batch,
      ),
    );
  }

  private upsertProject(project: Project): void {
    this.projectsState.update((projects) => {
      const exists = projects.some((item) => item.id === project.id);
      return exists ? projects.map((item) => (item.id === project.id ? project : item)) : [...projects, project];
    });
  }

  private normalizeFolderName(name: string): string {
    const normalized = name.trim();
    if (!normalized) {
      throw new Error('folder_name_required');
    }
    if (normalized.length > MAX_FOLDER_NAME_LENGTH) {
      throw new Error('folder_name_too_long');
    }
    return normalized;
  }

  private applyPositions(projectId: string, orderedImageIds: string[]): void {
    const positions = new Map(orderedImageIds.map((imageId, index) => [imageId, index]));
    this.projectImagesState.update((state) => ({
      ...state,
      [projectId]: (state[projectId] ?? []).map((image) => ({
        ...image,
        position: positions.get(image.id) ?? image.position,
      })),
    }));
    this.batchesState.update((batches) =>
      batches.map((batch) =>
        batch.projectId === projectId
          ? {
              ...batch,
              images: batch.images.map((image) => ({
                ...image,
                position: positions.get(image.id) ?? image.position,
              })),
            }
          : batch,
      ),
    );
  }

  private syncProject(projectId: string): void {
    const images = this.projectImages(projectId);
    this.projectsState.update((projects) =>
      projects.map((project) => {
        if (project.id !== projectId) {
          return project;
        }
        const cover = project.coverImageId ? images.find((image) => image.id === project.coverImageId) : undefined;
        return {
          ...project,
          imageCount: images.length,
          coverImageId: project.coverImageId ?? null,
          coverUrl: cover ? (cover.processedUrl ?? cover.originalUrl) : null,
          updatedAt: new Date().toISOString(),
        };
      }),
    );
  }
}

function toProject(response: ProjectApiResponse): Project {
  return {
    id: response.id,
    name: response.name,
    description: response.description ?? '',
    ownerId: response.ownerId,
    imageCount: response.imageCount ?? 0,
    coverUrl: response.coverUrl ?? null,
    coverImageId: response.coverImageId ?? null,
    createdAt: response.createdAt,
    updatedAt: response.updatedAt,
  };
}

function normalizeProjectError(error: unknown): unknown {
  if (error instanceof HttpErrorResponse) {
    switch (error.status) {
      case 400:
        return new Error('project_invalid');
      case 401:
        return new Error('project_unauthorized');
      case 403:
        return new Error('project_forbidden');
      case 404:
        return new Error('project_not_found');
    }
  }
  return error;
}

function normalizeFolderError(error: unknown): unknown {
  if (error instanceof HttpErrorResponse) {
    switch (error.status) {
      case 400:
        return new Error('folder_name_invalid');
      case 401:
        return new Error('folder_unauthorized');
      case 403:
        return new Error('folder_forbidden');
      case 404: {
        const message = typeof error.error?.message === 'string' ? error.error.message : '';
        return new Error(/imagem/i.test(message) ? 'image_not_found' : 'folder_not_found');
      }
      case 409:
        return new Error('folder_name_taken');
    }
  }
  return error;
}

function normalizeMoveError(error: unknown): unknown {
  if (error instanceof HttpErrorResponse) {
    switch (error.status) {
      case 400:
        return new Error('folder_move_invalid');
      case 401:
        return new Error('folder_unauthorized');
      case 403:
        return new Error('folder_forbidden');
      case 404: {
        const message = typeof error.error?.message === 'string' ? error.error.message : '';
        return new Error(/imagem/i.test(message) ? 'image_not_found' : 'folder_not_found');
      }
    }
  }
  return error;
}

function normalizeCoverError(error: unknown): unknown {
  if (error instanceof HttpErrorResponse) {
    switch (error.status) {
      case 400:
        return new Error('cover_image_invalid');
      case 401:
        return new Error('project_unauthorized');
      case 403:
        return new Error('project_forbidden');
      case 404: {
        const message = typeof error.error?.message === 'string' ? error.error.message : '';
        return new Error(/projeto/i.test(message) ? 'project_not_found' : 'image_not_found');
      }
    }
  }
  return error;
}

function normalizeReorderError(error: unknown): unknown {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 403) {
      return new Error('project_forbidden');
    }
    if (error.status === 400) {
      return new Error('project_images_invalid');
    }
    if (error.status === 404) {
      return new Error('project_not_found');
    }
  }
  return error;
}

function normalizeAddImagesError(error: unknown): unknown {
  if (error instanceof HttpErrorResponse) {
    const message =
      typeof error.error?.message === 'string'
        ? error.error.message
        : Array.isArray(error.error?.errors)
          ? error.error.errors.map((item: { reason?: string }) => item.reason ?? '').join(' ')
          : '';

    if (error.status === 403) {
      return new Error('project_images_forbidden');
    }
    if (error.status === 404) {
      return new Error('project_images_not_found');
    }
    if (error.status === 400) {
      if (/m[áa]ximo de 200|200 imagens/i.test(message)) {
        return new Error('project_images_limit');
      }
      if (/j[áa] adicionadas|duplicad/i.test(message)) {
        return new Error('project_images_duplicate');
      }
      return new Error('project_images_invalid');
    }
  }
  return error;
}

function toProjectFolder(response: ProjectFolderApiResponse): ProjectFolder {
  return {
    id: response.id,
    projectId: response.projectId,
    name: response.name,
    createdAt: response.createdAt,
    updatedAt: response.updatedAt,
  };
}

function toProjectImage(response: ImageApiResponse, position: number): ProjectImage {
  const id = response._id ?? response.id;
  if (!id) {
    throw new Error('image_id_missing');
  }

  return {
    id,
    name: response.originalName,
    originalUrl: response.url,
    processedUrl: response.processedUrl ?? null,
    detections: (response.detections ?? []).map(toDetection),
    status: apiImageStatuses[response.status] ?? 'pending',
    size: response.sizeBytes ?? 0,
    uploadedAt: response.createdAt ?? new Date().toISOString(),
    folderId: response.folderId ?? null,
    position: response.position ?? position,
  };
}

function toDetection(response: ImageDetectionApiResponse): Detection {
  const { x, y, width, height } = response;
  if (typeof x === 'number' && typeof y === 'number' && typeof width === 'number' && typeof height === 'number') {
    return { label: response.label, confidence: response.confidence, x, y, width, height };
  }
  return { label: response.label, confidence: response.confidence, x: 0, y: 0, width: 0, height: 0 };
}

function uid(prefix: string): string {
  sequence += 1;
  return `${prefix}-${Date.now().toString(36)}-${sequence}`;
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
