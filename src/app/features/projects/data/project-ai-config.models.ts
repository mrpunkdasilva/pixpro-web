export type AiConfigSource = 'catalogue' | 'project' | 'request';

export type AiConfigOperation = 'detect-objects' | 'remove-background' | 'upscale';

export type AiParameterValue = string | number | boolean;

export type AiConfigField = 'modelId' | `parameters.${string}`;

export interface EffectiveAiConfig {
  modelId: string | null;
  name: string | null;
  provider: string | null;
  operation: AiConfigOperation | null;
  parameters: Record<string, AiParameterValue>;
  sources: {
    modelId: AiConfigSource;
    parameters: Record<string, AiConfigSource>;
  };
  resolvedAt: string;
}

export interface ProjectAiConfig {
  projectId: string;
  modelId: string | null;
  overrides: Record<string, unknown>;
  defaults: Record<string, unknown>;
  effective: EffectiveAiConfig | null;
}

export interface ProjectAiConfigInput {
  modelId?: string | null;
  parameters?: Record<string, unknown>;
}

export interface ProjectAiConfigValidation {
  valid: true;
  effective: EffectiveAiConfig;
}

export interface ProjectAiConfigFieldError {
  field: AiConfigField;
  reason: string;
}

export type ProjectAiConfigErrorKey =
  | 'app.projects.detail.aiConfig.errors.invalid'
  | 'app.projects.detail.aiConfig.errors.forbidden'
  | 'app.projects.detail.aiConfig.errors.notFound'
  | 'app.projects.detail.aiConfig.errors.unavailable';

export class ProjectAiConfigError extends Error {
  readonly key: ProjectAiConfigErrorKey;
  readonly fieldErrors: ProjectAiConfigFieldError[];

  constructor(key: ProjectAiConfigErrorKey, fieldErrors: ProjectAiConfigFieldError[] = []) {
    super(key);
    this.name = 'ProjectAiConfigError';
    this.key = key;
    this.fieldErrors = fieldErrors;
  }
}

export function parseEffectiveAiConfig(value: unknown): EffectiveAiConfig | null {
  if (!isRecord(value) || typeof value['resolvedAt'] !== 'string') {
    return null;
  }

  const modelId = nullableString(value['modelId']);
  const name = nullableString(value['name']);
  const provider = nullableString(value['provider']);
  if (modelId === undefined || name === undefined || provider === undefined) {
    return null;
  }

  const operation = value['operation'];
  if (
    operation !== null &&
    operation !== 'detect-objects' &&
    operation !== 'remove-background' &&
    operation !== 'upscale'
  ) {
    return null;
  }

  const parameters: Record<string, AiParameterValue> = {};
  const rawParameters = isRecord(value['parameters']) ? value['parameters'] : {};
  for (const [key, parameter] of Object.entries(rawParameters)) {
    const parsed = parseParameterValue(parameter);
    if (parsed === null) {
      return null;
    }
    parameters[key] = parsed;
  }

  const rawSources = isRecord(value['sources']) ? value['sources'] : {};
  const parameterSources: Record<string, AiConfigSource> = {};
  const rawParameterSources = isRecord(rawSources['parameters']) ? rawSources['parameters'] : {};
  for (const [key, source] of Object.entries(rawParameterSources)) {
    parameterSources[key] = parseSource(source) ?? 'catalogue';
  }

  return {
    modelId,
    name,
    provider,
    operation,
    parameters,
    sources: {
      modelId: parseSource(rawSources['modelId']) ?? 'catalogue',
      parameters: parameterSources,
    },
    resolvedAt: value['resolvedAt'],
  };
}

export function parseProjectAiConfig(value: unknown): ProjectAiConfig | null {
  if (
    !isRecord(value) ||
    typeof value['projectId'] !== 'string' ||
    !isRecord(value['overrides']) ||
    !isRecord(value['defaults'])
  ) {
    return null;
  }
  const modelId = nullableString(value['modelId']);
  if (modelId === undefined) {
    return null;
  }
  const rawEffective = value['effective'];
  if (rawEffective !== null && rawEffective !== undefined && parseEffectiveAiConfig(rawEffective) === null) {
    return null;
  }

  return {
    projectId: value['projectId'],
    modelId,
    overrides: value['overrides'],
    defaults: value['defaults'],
    effective: parseEffectiveAiConfig(rawEffective),
  };
}

function parseParameterValue(value: unknown): AiParameterValue | null {
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }
  return null;
}

function parseSource(value: unknown): AiConfigSource | null {
  return value === 'catalogue' || value === 'project' || value === 'request' ? value : null;
}

function nullableString(value: unknown): string | null | undefined {
  return value === null || typeof value === 'string' ? value : undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
