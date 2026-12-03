import { type WritableSignal, signal } from '@angular/core';
import type { ComponentFixture } from '@angular/core/testing';
import { TestBed } from '@angular/core/testing';
import { provideTranslateService } from '@ngx-translate/core';

import { SessionService } from '@core/auth';
import { ImagesService } from '@features/images/data';
import type { ProjectAiConfig } from '@features/projects/data';
import { ProjectAiConfigError, ProjectAiConfigService } from '@features/projects/data';
import { ProjectAiConfigPanelComponent } from '@features/projects/pages/project-detail';
import { ToastService } from '@features/shared/notifications';

const effective = {
  modelId: 'mdl-project',
  name: 'Project upscaler',
  provider: 'PixPro',
  operation: 'upscale' as const,
  parameters: { scale: 3, intelligent: true },
  sources: {
    modelId: 'project' as const,
    parameters: { scale: 'project' as const, intelligent: 'catalogue' as const },
  },
  resolvedAt: '2026-01-02T10:00:00.000Z',
};

const config: ProjectAiConfig = {
  projectId: 'p-1',
  modelId: 'mdl-project',
  overrides: { scale: 3 },
  defaults: { scale: 2, intelligent: true },
  effective,
};

const models = [
  {
    id: 'mdl-project',
    name: 'Project upscaler',
    provider: 'PixPro',
    description: 'Upscale model',
    operation: 'upscale' as const,
    parameters: {
      scale: {
        type: 'number' as const,
        default: 2,
        min: 1,
        max: 4,
        description: 'Scale factor',
        unit: 'x',
      },
      intelligent: {
        type: 'boolean' as const,
        default: false,
        description: 'Intelligent mode',
      },
    },
  },
  {
    id: 'mdl-other',
    name: 'Other upscaler',
    provider: 'Other',
    description: 'Alternative upscale model',
    operation: 'upscale' as const,
    parameters: {
      detail: {
        type: 'number' as const,
        default: 5,
        min: 1,
        max: 10,
        description: 'Detail level',
      },
    },
  },
];

describe('ProjectAiConfigPanelComponent', () => {
  let fixture: ComponentFixture<ProjectAiConfigPanelComponent>;
  let component: ProjectAiConfigPanelComponent;
  let configStub: { get: jest.Mock; validate: jest.Mock; update: jest.Mock };
  let user: WritableSignal<{ id: string; role?: 'user' | 'admin' } | null>;
  let toastStub: { success: jest.Mock; danger: jest.Mock; info: jest.Mock; warning: jest.Mock };

  const setup = async (ownerId: string | null): Promise<void> => {
    fixture = TestBed.createComponent(ProjectAiConfigPanelComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('projectId', 'p-1');
    fixture.componentRef.setInput('ownerId', ownerId);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };

  beforeEach(() => {
    configStub = {
      get: jest.fn().mockResolvedValue(config),
      validate: jest.fn().mockResolvedValue({ valid: true, effective }),
      update: jest.fn().mockResolvedValue(config),
    };
    user = signal<{ id: string; role?: 'user' | 'admin' } | null>({ id: 'u-1', role: 'user' });
    toastStub = {
      success: jest.fn(),
      danger: jest.fn(),
      info: jest.fn(),
      warning: jest.fn(),
    };

    TestBed.configureTestingModule({
      providers: [
        provideTranslateService(),
        { provide: SessionService, useValue: { user } },
        { provide: ImagesService, useValue: { listAiModels: jest.fn().mockResolvedValue(models) } },
        { provide: ProjectAiConfigService, useValue: configStub },
        { provide: ToastService, useValue: toastStub },
      ],
    });
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('lets the owner edit and sends only changed parameters', async () => {
    await setup('u-1');

    expect(component.canEdit()).toBe(true);
    expect(component.form.enabled).toBe(true);
    expect(component.form.controls.modelId.value).toBe('mdl-project');
    expect(component.effectiveParameters()).toEqual([
      { name: 'scale', value: 3, source: 'project' },
      { name: 'intelligent', value: true, source: 'catalogue' },
    ]);

    component.form.controls.parameters.controls['scale'].setValue('4');
    await component.save();

    expect(configStub.validate).toHaveBeenCalledWith('p-1', {
      modelId: 'mdl-project',
      parameters: { scale: 4 },
    });
    expect(configStub.update).toHaveBeenCalledWith('p-1', {
      modelId: 'mdl-project',
      parameters: { scale: 4 },
    });
    expect(toastStub.success).toHaveBeenCalledWith('app.projects.detail.aiConfig.toast.saved');
  });

  it('keeps the form read-only for a non-owner', async () => {
    await setup('u-2');

    expect(component.canEdit()).toBe(false);
    expect(component.form.disabled).toBe(true);

    await component.save();
    expect(configStub.validate).not.toHaveBeenCalled();
    expect(configStub.update).not.toHaveBeenCalled();
  });

  it('keeps an admin who is not the owner read-only', async () => {
    user.set({ id: 'u-admin', role: 'admin' });
    await setup('u-2');

    expect(component.canEdit()).toBe(false);
    expect(component.form.disabled).toBe(true);
    expect((fixture.nativeElement as HTMLElement).querySelector('form')).toBeNull();

    await component.save();
    expect(configStub.validate).not.toHaveBeenCalled();
    expect(configStub.update).not.toHaveBeenCalled();
  });

  it('keeps the automatic override empty while displaying the inherited model', async () => {
    configStub.get.mockResolvedValueOnce({ ...config, modelId: null });
    await setup('u-1');

    expect(component.form.controls.modelId.value).toBe('');
    expect(component.selectedModelId()).toBe('mdl-project');
    expect(component.modelValue()).toBe('Project upscaler');
    expect(component.modelSource()).toBe('project');
  });

  it('rebuilds parameters from the newly selected model schema', async () => {
    await setup('u-1');

    component.form.controls.modelId.setValue('mdl-other');
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.selectedModelId()).toBe('mdl-other');
    expect(component.parameterControl('scale')).toBeNull();
    expect(Object.keys(component.form.controls.parameters.controls)).toEqual(['detail']);
    expect(component.form.controls.parameters.controls['detail'].value).toBe('5');
    expect(component.effectiveParameters()).toEqual([{ name: 'detail', value: 5, source: 'catalogue' }]);

    component.form.controls.parameters.controls['detail'].setValue('7');
    expect(component.effectiveParameters()).toEqual([{ name: 'detail', value: 7, source: 'request' }]);

    await component.save();
    expect(configStub.validate).toHaveBeenCalledWith('p-1', {
      modelId: 'mdl-other',
      parameters: { detail: 7 },
    });
  });

  it('maps raw server field errors and shows them in the form', async () => {
    const reason = 'Scale must be between 1 and 4.';
    configStub.validate.mockRejectedValue(
      new ProjectAiConfigError('app.projects.detail.aiConfig.errors.invalid', [{ field: 'parameters.scale', reason }]),
    );
    await setup('u-1');

    await component.save();

    expect(component.fieldError('parameters.scale')).toBe(reason);
    expect(toastStub.danger).toHaveBeenCalledWith('app.projects.detail.aiConfig.errors.invalid');
  });

  it('renders a save error inside the form without hiding the form or dropping field errors', async () => {
    const reason = 'Scale must be between 1 and 4.';
    configStub.validate.mockRejectedValue(
      new ProjectAiConfigError('app.projects.detail.aiConfig.errors.invalid', [{ field: 'parameters.scale', reason }]),
    );
    await setup('u-1');

    await component.save();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(component.loadErrorKey()).toBeNull();
    expect(component.saveErrorKey()).toBe('app.projects.detail.aiConfig.errors.invalid');
    expect(component.fieldError('parameters.scale')).toBe(reason);
    expect(host.querySelector('form')).not.toBeNull();
    expect(host.querySelector('#project-ai-model')).not.toBeNull();
    expect(host.querySelector('#project-ai-param-scale-error')?.textContent).toContain(reason);
    expect(host.querySelector('#project-ai-param-scale')?.getAttribute('aria-describedby')).toBe(
      'project-ai-param-scale-error',
    );
  });

  it('shows an error and retries after a failed load', async () => {
    configStub.get.mockImplementationOnce(() => {
      throw new ProjectAiConfigError('app.projects.detail.aiConfig.errors.unavailable');
    });
    await setup('u-1');

    expect(component.loadErrorKey()).toBe('app.projects.detail.aiConfig.errors.unavailable');
    expect((fixture.nativeElement as HTMLElement).querySelector('form')).toBeNull();

    await component.retry();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.loadErrorKey()).toBeNull();
    expect(component.config()).toEqual(config);
    expect((fixture.nativeElement as HTMLElement).querySelector('form')).not.toBeNull();
  });
});
