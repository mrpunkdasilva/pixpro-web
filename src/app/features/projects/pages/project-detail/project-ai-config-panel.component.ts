import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  type OnInit,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { FormControl, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';

import { SessionService } from '@core/auth';
import type { AiModel, AiParameterSchema } from '@features/images/data';
import { ImagesService } from '@features/images/data';
import type { AiConfigSource, AiParameterValue, ProjectAiConfig } from '@features/projects/data';
import { ProjectAiConfigError, ProjectAiConfigService } from '@features/projects/data';
import { ToastService } from '@features/shared/notifications';
import {
  AlertComponent,
  BadgeComponent,
  ButtonComponent,
  CardComponent,
  FormComponent,
  HeadingComponent,
  InlineComponent,
  InputComponent,
  SelectComponent,
  SkeletonComponent,
  StackComponent,
  SwitchComponent,
  TextComponent,
} from '@shared/ui';

type ParameterControl = FormControl<string | boolean>;
type ParameterEntry = { name: string; schema: AiParameterSchema };
type EffectiveParameter = { name: string; value: AiParameterValue; source: AiConfigSource };

@Component({
  selector: 'app-project-ai-config-panel',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    AlertComponent,
    BadgeComponent,
    ButtonComponent,
    CardComponent,
    FormComponent,
    HeadingComponent,
    InlineComponent,
    InputComponent,
    SelectComponent,
    SkeletonComponent,
    StackComponent,
    SwitchComponent,
    TextComponent,
  ],
  templateUrl: './project-ai-config-panel.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProjectAiConfigPanelComponent implements OnInit {
  readonly projectId = input.required<string>();
  readonly ownerId = input<string | null>(null);

  private readonly session = inject(SessionService);
  private readonly imagesService = inject(ImagesService);
  private readonly configService = inject(ProjectAiConfigService);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly destroyRef = inject(DestroyRef);

  readonly config = signal<ProjectAiConfig | null>(null);
  readonly models = signal<AiModel[]>([]);
  readonly loading = signal(true);
  readonly loadErrorKey = signal<string | null>(null);
  readonly saveErrorKey = signal<string | null>(null);
  readonly fieldErrors = signal<Record<string, string>>({});
  readonly saving = signal(false);

  readonly form = this.fb.group({
    modelId: [''],
    parameters: this.fb.group<Record<string, ParameterControl>>({}),
  });

  readonly selectedModelId = signal('');
  readonly formRevision = signal(0);

  readonly canEdit = computed(() => {
    const ownerId = this.ownerId();
    return ownerId !== null && ownerId === this.session.user()?.id;
  });
  readonly effective = computed(() => this.config()?.effective ?? null);
  readonly savedModelId = computed(() => this.effective()?.modelId ?? this.config()?.modelId ?? '');
  readonly selectedModel = computed(() => this.models().find((model) => model.id === this.selectedModelId()) ?? null);
  readonly usesSavedModel = computed(() => {
    const savedModelId = this.savedModelId();
    return savedModelId !== '' && savedModelId === this.selectedModelId();
  });
  readonly parameterEntries = computed<ParameterEntry[]>(() =>
    Object.entries(this.selectedModel()?.parameters ?? {}).map(([name, schema]) => ({ name, schema })),
  );
  readonly parameterDefaults = computed<Record<string, AiParameterValue>>(() => {
    const defaults: Record<string, AiParameterValue> = {};
    for (const entry of this.parameterEntries()) {
      defaults[entry.name] = entry.schema.default;
    }
    if (this.usesSavedModel()) {
      const savedParameters = this.effective()?.parameters ?? {};
      for (const name of Object.keys(defaults)) {
        if (savedParameters[name] !== undefined) {
          defaults[name] = savedParameters[name];
        }
      }
    }
    return defaults;
  });
  readonly effectiveParameters = computed<EffectiveParameter[]>(() => {
    this.formRevision();
    const defaults = this.parameterDefaults();
    const usesSavedModel = this.usesSavedModel();
    const savedSources = usesSavedModel ? (this.effective()?.sources.parameters ?? {}) : {};
    const savedOverrides = usesSavedModel ? (this.config()?.overrides ?? {}) : {};
    return this.parameterEntries().map(({ name, schema }) => {
      const control = this.parameterControl(name);
      const value = toApiValue(schema, control?.value ?? defaults[name]);
      const changed = String(defaults[name]) !== String(value);
      const savedSource = savedSources[name] ?? (savedOverrides[name] !== undefined ? 'project' : 'catalogue');
      return {
        name,
        value,
        source: changed ? 'request' : savedSource,
      };
    });
  });

  constructor() {
    const changes = this.form.valueChanges.subscribe(() => {
      const modelId = this.form.controls.modelId.value || '';
      const nextSelection = modelId || this.savedModelId();
      if (nextSelection !== this.selectedModelId()) {
        this.selectedModelId.set(nextSelection);
        this.rebuildParameters();
      }
      this.formRevision.update((revision) => revision + 1);
      if (this.saveErrorKey()) {
        this.saveErrorKey.set(null);
      }
      if (Object.keys(this.fieldErrors()).length > 0) {
        this.fieldErrors.set({});
      }
    });
    this.destroyRef.onDestroy(() => {
      changes.unsubscribe();
    });
  }

  ngOnInit(): void {
    void this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.loadErrorKey.set(null);
    this.saveErrorKey.set(null);
    try {
      const [config, models] = await Promise.all([this.configService.get(this.projectId()), this.imagesCatalogue()]);
      this.config.set(config);
      this.models.set(models);
      this.applyForm();
    } catch (error) {
      this.loadErrorKey.set(error instanceof ProjectAiConfigError ? error.key : this.unavailableKey());
    } finally {
      this.loading.set(false);
    }
  }

  retry(): void {
    void this.load();
  }

  async save(): Promise<void> {
    if (!this.canEdit() || this.saving() || this.form.invalid) {
      return;
    }
    const input = { modelId: this.form.controls.modelId.value || null, parameters: this.changedParameters() };
    this.saving.set(true);
    this.saveErrorKey.set(null);
    try {
      await this.configService.validate(this.projectId(), input);
      const updated = await this.configService.update(this.projectId(), input);
      this.config.set(updated);
      this.fieldErrors.set({});
      this.applyForm();
      this.toast.success('app.projects.detail.aiConfig.toast.saved');
    } catch (error) {
      const key = error instanceof ProjectAiConfigError ? error.key : this.unavailableKey();
      this.saveErrorKey.set(key);
      if (error instanceof ProjectAiConfigError) {
        this.fieldErrors.set(Object.fromEntries(error.fieldErrors.map((item) => [item.field, item.reason])));
      }
      this.toast.danger(key);
    } finally {
      this.saving.set(false);
    }
  }

  parameterControl(name: string): ParameterControl | null {
    return this.form.controls.parameters.controls[name] ?? null;
  }

  parameterLabel(schema: AiParameterSchema): string {
    return schema.unit ? `${schema.description} (${schema.unit})` : schema.description;
  }

  parameterOptions(schema: AiParameterSchema): AiParameterValue[] {
    return schema.enum ?? [];
  }

  fieldError(field: string): string {
    return this.fieldErrors()[field] ?? '';
  }

  sourceKey(source: AiConfigSource | undefined): string {
    return `app.projects.detail.aiConfig.sources.${source ?? 'catalogue'}`;
  }

  modelSource(): AiConfigSource {
    const savedOverride = this.config()?.modelId ?? null;
    const currentOverride = this.form.controls.modelId.value || null;
    if (currentOverride !== savedOverride) {
      return 'request';
    }
    return this.effective()?.sources.modelId ?? 'catalogue';
  }

  modelValue(): string {
    const effective = this.effective();
    return effective?.name ?? effective?.modelId ?? this.config()?.modelId ?? '';
  }

  private imagesCatalogue(): Promise<AiModel[]> {
    return this.imagesService.listAiModels();
  }

  private applyForm(): void {
    const savedOverride = this.config()?.modelId ?? null;
    this.form.controls.modelId.setValue(savedOverride ?? '', { emitEvent: false });
    this.selectedModelId.set(this.savedModelId());
    this.rebuildParameters();
    this.updateDisabledState();
    this.formRevision.update((revision) => revision + 1);
  }

  private rebuildParameters(): void {
    const group = this.fb.group<Record<string, ParameterControl>>({});
    const defaults = this.parameterDefaults();
    for (const entry of this.parameterEntries()) {
      group.addControl(entry.name, this.createControl(entry.schema, defaults[entry.name] ?? entry.schema.default));
    }
    this.form.setControl('parameters', group, { emitEvent: false });
  }

  private createControl(schema: AiParameterSchema, value: unknown): ParameterControl {
    if (schema.type === 'boolean') {
      return new FormControl<string | boolean>(typeof value === 'boolean' ? value : Boolean(value), {
        nonNullable: true,
      });
    }
    const validators = [Validators.required];
    if (schema.type === 'number') {
      if (typeof schema.min === 'number') validators.push(Validators.min(schema.min));
      if (typeof schema.max === 'number') validators.push(Validators.max(schema.max));
    }
    return new FormControl<string | boolean>(String(value ?? ''), { nonNullable: true, validators });
  }

  private changedParameters(): Record<string, unknown> {
    const result: Record<string, unknown> = {};
    const defaults = this.parameterDefaults();
    for (const entry of this.parameterEntries()) {
      const control = this.parameterControl(entry.name);
      if (!control) {
        continue;
      }
      const value = toApiValue(entry.schema, control.value);
      if (String(defaults[entry.name]) !== String(value)) {
        result[entry.name] = value;
      }
    }
    return result;
  }

  private updateDisabledState(): void {
    if (this.canEdit()) {
      this.form.enable({ emitEvent: false });
    } else {
      this.form.disable({ emitEvent: false });
    }
  }

  private unavailableKey(): string {
    return 'app.projects.detail.aiConfig.errors.unavailable';
  }
}

function toApiValue(schema: AiParameterSchema, value: AiParameterValue): AiParameterValue {
  if (schema.type === 'boolean') {
    return Boolean(value);
  }
  if (schema.type === 'number') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : String(value);
  }
  return schema.enum?.find((option) => String(option) === String(value)) ?? String(value);
}
