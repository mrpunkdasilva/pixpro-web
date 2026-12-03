import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { environment } from '../../../../environments/environment';
import type {
  ProjectAiConfig,
  ProjectAiConfigFieldError,
  ProjectAiConfigInput,
  ProjectAiConfigValidation,
} from './project-ai-config.models';
import { ProjectAiConfigError, parseEffectiveAiConfig, parseProjectAiConfig } from './project-ai-config.models';

const PROJECTS_API_URL = `${environment.apiUrl}/projects`;

@Injectable({ providedIn: 'root' })
export class ProjectAiConfigService {
  private readonly http = inject(HttpClient);

  get(projectId: string): Promise<ProjectAiConfig> {
    return this.request(
      () => firstValueFrom(this.http.get<unknown>(this.url(projectId))),
      (response) => {
        const config = parseProjectAiConfig(response);
        if (!config) {
          throw new ProjectAiConfigError('app.projects.detail.aiConfig.errors.unavailable');
        }
        return config;
      },
    );
  }

  validate(projectId: string, input: ProjectAiConfigInput): Promise<ProjectAiConfigValidation> {
    return this.request(
      () => firstValueFrom(this.http.post<unknown>(this.url(projectId, 'validate'), input)),
      (response) => {
        const payload: Record<string, unknown> =
          typeof response === 'object' && response !== null && !Array.isArray(response)
            ? (response as Record<string, unknown>)
            : {};
        const effective = parseEffectiveAiConfig(payload['effective']);
        if (!effective) {
          throw new ProjectAiConfigError('app.projects.detail.aiConfig.errors.invalid');
        }
        return { valid: true, effective };
      },
    );
  }

  update(projectId: string, input: ProjectAiConfigInput): Promise<ProjectAiConfig> {
    return this.request(
      () => firstValueFrom(this.http.patch<unknown>(this.url(projectId), input)),
      (response) => {
        const config = parseProjectAiConfig(response);
        if (!config) {
          throw new ProjectAiConfigError('app.projects.detail.aiConfig.errors.unavailable');
        }
        return config;
      },
    );
  }

  private async request<T>(send: () => Promise<unknown>, parse: (response: unknown) => T): Promise<T> {
    try {
      return parse(await send());
    } catch (error) {
      if (error instanceof ProjectAiConfigError) {
        throw error;
      }
      throw this.toError(error);
    }
  }

  private toError(error: unknown): ProjectAiConfigError {
    if (error instanceof HttpErrorResponse) {
      switch (error.status) {
        case 400:
          return new ProjectAiConfigError('app.projects.detail.aiConfig.errors.invalid', this.fieldErrors(error.error));
        case 401:
        case 403:
          return new ProjectAiConfigError('app.projects.detail.aiConfig.errors.forbidden');
        case 404:
          return new ProjectAiConfigError('app.projects.detail.aiConfig.errors.notFound');
        case 503:
          return new ProjectAiConfigError('app.projects.detail.aiConfig.errors.unavailable');
      }
    }
    return new ProjectAiConfigError('app.projects.detail.aiConfig.errors.unavailable');
  }

  private fieldErrors(payload: unknown): ProjectAiConfigFieldError[] {
    if (typeof payload !== 'object' || payload === null) {
      return [];
    }
    const errors = (payload as Record<string, unknown>)['errors'];
    if (!Array.isArray(errors)) {
      return [];
    }
    return errors.flatMap((entry: unknown) => {
      if (typeof entry !== 'object' || entry === null) {
        return [];
      }
      const fields = entry as Record<string, unknown>;
      const field = fields['field'];
      const reason = fields['reason'];
      if (typeof field !== 'string' || (field !== 'modelId' && !field.startsWith('parameters.'))) {
        return [];
      }
      return [{ field: field as ProjectAiConfigFieldError['field'], reason: typeof reason === 'string' ? reason : '' }];
    });
  }

  private url(projectId: string, suffix?: string): string {
    const base = `${PROJECTS_API_URL}/${encodeURIComponent(projectId)}/ai-config`;
    return suffix ? `${base}/${suffix}` : base;
  }
}
