import type { EffectType } from '@features/projects/data';

export interface ResultArtifact {
  key: string;
  url: string | null;
  downloadUrl: string;
  mimeType: string | null;
  width: number | null;
  height: number | null;
  sizeBytes: number | null;
}

export interface ResultStageTiming {
  stage?: string;
  startedAt?: string;
  completedAt?: string;
  durationMs?: number;
  [key: string]: unknown;
}

export interface EffectiveResultAiConfig {
  modelId?: string | null;
  name?: string | null;
  provider?: string | null;
  parameters?: Record<string, string | number | boolean>;
  [key: string]: unknown;
}

interface ResultBase {
  imageId: string;
  jobId: string | null;
  stage: string | null;
  progress: number;
  effect: EffectType | string | null;
  modelId: string | null;
  parameters: Record<string, string | number | boolean>;
  effectiveAiConfig: EffectiveResultAiConfig | null;
  attempt: number | null;
  stageTimings: ResultStageTiming[];
  original: ResultArtifact;
  startedAt: string | null;
  completedAt: string | null;
}

export interface CompletedResult extends ResultBase {
  status: 'completed';
  result: ResultArtifact;
  resultKeys: {
    processedKey: string | null;
    processedUrl: string | null;
    detections: unknown[];
  };
  detections: unknown[];
  width: number | null;
  height: number | null;
}

export interface ProcessingResult extends ResultBase {
  status: string;
  jobStatus: string | null;
  result?: undefined;
}

export type ResultView = CompletedResult | ProcessingResult;

export type ResultLoadState = 'ready' | 'processing' | 'empty';

export interface ResultApiErrorMetadata {
  status?: number;
  code?: string;
}
