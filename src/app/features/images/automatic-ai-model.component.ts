import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import type { EffectType } from '@features/projects/data';
import { ButtonComponent, TextComponent } from '@shared/ui';

import { aiOperationForEffect, ImagesService } from './data';
import type { AiModel } from './data';

@Component({
  selector: 'app-automatic-ai-model',
  imports: [TranslatePipe, ButtonComponent, TextComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (operation()) {
      @if (loading()) {
        <ds-text role="status">{{ 'app.images.upload.modelsLoading' | translate }}</ds-text>
      } @else if (failed()) {
        <ds-text role="alert">{{ 'app.images.upload.modelsError' | translate }}</ds-text>
        <ds-button type="button" size="sm" variant="secondary" (click)="load()">
          {{ 'app.images.list.error.retry' | translate }}
        </ds-button>
      } @else if (automaticModel(); as model) {
        <ds-text size="small" role="status">
          {{ 'app.images.upload.modelLabel' | translate }}:
          {{ 'app.images.upload.modelDefault' | translate: { model: model.name } }}
        </ds-text>
      } @else {
        <ds-text role="status">{{ 'app.images.upload.modelsEmpty' | translate }}</ds-text>
      }
    }
  `,
})
export class AutomaticAiModelComponent {
  private readonly images = inject(ImagesService);
  readonly selectedEffect = input.required<EffectType>();
  protected readonly operation = computed(() => aiOperationForEffect(this.selectedEffect()));
  private readonly models = signal<AiModel[] | null>(null);
  protected readonly loading = signal(false);
  protected readonly failed = signal(false);
  protected readonly automaticModel = computed(() =>
    this.models()?.find((model) => model.operation === this.operation()),
  );

  constructor() {
    effect(() => {
      if (this.operation() && this.models() === null && !this.loading() && !this.failed()) {
        void this.load();
      }
    });
  }

  protected async load(): Promise<void> {
    this.loading.set(true);
    this.failed.set(false);
    try {
      this.models.set(await this.images.listAiModels());
    } catch {
      this.failed.set(true);
    } finally {
      this.loading.set(false);
    }
  }
}
