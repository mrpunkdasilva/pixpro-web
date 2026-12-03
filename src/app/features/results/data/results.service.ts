import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { environment } from '@env';

import type {
  CompletedResult,
  ProcessingResult,
  ResultArtifact,
  ResultLoadState,
  ResultStageTiming,
  ResultView,
} from './result.models';

interface ResultArtifactDto {
  key?: unknown;
  url?: unknown;
  downloadUrl?: unknown;
  mimeType?: unknown;
  width?: unknown;
  height?: unknown;
  sizeBytes?: unknown;
}

interface ResultApiResponse {
  status?: unknown;
  imageId?: unknown;
  jobId?: unknown;
  jobStatus?: unknown;
  stage?: unknown;
  progress?: unknown;
  effect?: unknown;
  modelId?: unknown;
  parameters?: unknown;
  effectiveAiConfig?: unknown;
  attempt?: unknown;
  stageTimings?: unknown;
  original?: ResultArtifactDto;
  result?: ResultArtifactDto;
  resultKeys?: unknown;
  detections?: unknown;
  width?: unknown;
  height?: unknown;
  startedAt?: unknown;
  completedAt?: unknown;
}

export class ResultApiError extends Error {
  readonly status?: number;
  readonly code: string;

  constructor(code: string, status?: number) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

export interface LoadedResult {
  state: ResultLoadState;
  result: ResultView;
}

@Injectable({ providedIn: 'root' })
export class ResultsService {
  private readonly http = inject(HttpClient);

  async get(imageId: string): Promise<LoadedResult> {
    try {
      const response = await firstValueFrom(
        this.http.get<ResultApiResponse>(`${environment.apiUrl}/images/${encodeURIComponent(imageId)}/result`, {
          observe: 'response',
        }),
      );
      const result = normalizeResult(response.body ?? {}, imageId);
      return {
        state: response.status === 202 || result.status !== 'completed' ? 'processing' : 'ready',
        result,
      };
    } catch (error) {
      if (error instanceof HttpErrorResponse && error.status === 404) {
        throw new ResultApiError('result_not_found', 404);
      }
      if (error instanceof HttpErrorResponse && error.status === 401) {
        throw new ResultApiError('result_unauthorized', 401);
      }
      if (error instanceof HttpErrorResponse && error.status === 403) {
        throw new ResultApiError('result_forbidden', 403);
      }
      throw new ResultApiError('result_load_error', error instanceof HttpErrorResponse ? error.status : undefined);
    }
  }
}

function normalizeResult(raw: ResultApiResponse, fallbackImageId: string): ResultView {
  const imageId = stringValue(raw.imageId) ?? fallbackImageId;
  const parameters = recordValue(raw.parameters);
  const original = artifact(raw.original);
  const base = {
    imageId,
    jobId: stringValue(raw.jobId),
    stage: stringValue(raw.stage),
    progress: numberValue(raw.progress) ?? 0,
    effect: stringValue(raw.effect),
    modelId: stringValue(raw.modelId),
    parameters,
    effectiveAiConfig: objectValue(raw.effectiveAiConfig),
    attempt: numberValue(raw.attempt),
    stageTimings: timings(raw.stageTimings),
    original,
    startedAt: stringValue(raw.startedAt),
    completedAt: stringValue(raw.completedAt),
  };

  if (raw.status === 'completed' && raw.result) {
    const completed: CompletedResult = {
      ...base,
      status: 'completed',
      result: artifact(raw.result),
      resultKeys: {
        processedKey: stringValue((raw.resultKeys as Record<string, unknown> | undefined)?.['processedKey']),
        processedUrl: stringValue((raw.resultKeys as Record<string, unknown> | undefined)?.['processedUrl']),
        detections: arrayValue((raw.resultKeys as Record<string, unknown> | undefined)?.['detections']),
      },
      detections: arrayValue(raw.detections),
      width: numberValue(raw.width),
      height: numberValue(raw.height),
    };
    return completed;
  }

  const processing: ProcessingResult = {
    ...base,
    status: stringValue(raw.status) ?? 'processing',
    jobStatus: stringValue(raw.jobStatus),
  };
  return processing;
}

function artifact(raw: ResultArtifactDto | undefined): ResultArtifact {
  return {
    key: stringValue(raw?.key) ?? '',
    url: stringValue(raw?.url),
    downloadUrl: stringValue(raw?.downloadUrl) ?? '',
    mimeType: stringValue(raw?.mimeType),
    width: numberValue(raw?.width),
    height: numberValue(raw?.height),
    sizeBytes: numberValue(raw?.sizeBytes),
  };
}

function timings(raw: unknown): ResultStageTiming[] {
  return arrayValue(raw).filter(
    (entry): entry is ResultStageTiming => typeof entry === 'object' && entry !== null && !Array.isArray(entry),
  );
}

function objectValue(raw: unknown): Record<string, unknown> | null {
  return typeof raw === 'object' && raw !== null && !Array.isArray(raw) ? (raw as Record<string, unknown>) : null;
}

function recordValue(raw: unknown): Record<string, string | number | boolean> {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {};
  return Object.fromEntries(
    Object.entries(raw).filter(
      (entry): entry is [string, string | number | boolean] =>
        typeof entry[1] === 'string' || typeof entry[1] === 'number' || typeof entry[1] === 'boolean',
    ),
  );
}

function arrayValue(raw: unknown): unknown[] {
  return Array.isArray(raw) ? raw : [];
}

function stringValue(raw: unknown): string | null {
  return typeof raw === 'string' && raw.length > 0 ? raw : null;
}

function numberValue(raw: unknown): number | null {
  return typeof raw === 'number' && Number.isFinite(raw) ? raw : null;
}
