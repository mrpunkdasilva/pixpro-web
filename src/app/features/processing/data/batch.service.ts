import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { environment } from '../../../../environments/environment';
import type { BatchDetailApiResponse } from './batch.models';
import { toBatchJob } from './batch.models';
import type { ProcessingJob } from './job.models';

const BATCHES_API_URL = `${environment.apiUrl}/batches`;

@Injectable({ providedIn: 'root' })
export class BatchDetailService {
  private readonly http = inject(HttpClient);

  async get(id: string): Promise<ProcessingJob> {
    try {
      const response = await firstValueFrom(
        this.http.get<BatchDetailApiResponse>(`${BATCHES_API_URL}/${encodeURIComponent(id)}`),
      );
      return toBatchJob(response);
    } catch (error) {
      if (error instanceof HttpErrorResponse) {
        if (error.status === 404) {
          throw new Error('job_not_found');
        }
        if (error.status === 401 || error.status === 403) {
          throw new Error('job_forbidden');
        }
        if (error.status === 503) {
          throw new Error('job_unavailable');
        }
      }
      throw error;
    }
  }
}
