import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideTranslateService, TranslateService } from '@ngx-translate/core';
import { firstValueFrom } from 'rxjs';

import { environment } from '@env';
import { ImageUploadComponent } from '@features/images/pages/image-upload/image-upload.component';
import { ProjectsService } from '@features/projects/data';
import { ToastService } from '@features/shared/notifications';

describe('ImageUploadComponent AI model selection', () => {
  const catalogueUrl = `${environment.apiUrl}/ai-models`;
  const model = {
    id: 'mdl_84f2',
    name: 'SSDLite MobileNetV3',
    provider: 'Torchvision local',
    description: 'Detecção em CPU',
    operation: 'detect-objects',
  };
  const backgroundModel = { ...model, id: 'mdl_6be1', name: 'U²-Net Lite', operation: 'remove-background' };

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ImageUploadComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTranslateService(),
        { provide: ProjectsService, useValue: { list: async () => ({ items: [] }) } },
        provideRouter([]),
        { provide: ToastService, useValue: { success: jest.fn(), danger: jest.fn() } },
      ],
    });
  });

  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('shows the automatic upscale model before a project or file is selected', async () => {
    TestBed.inject(TranslateService).setTranslation('pt-BR', {
      app: { images: { upload: { modelDefault: 'Automático ({{model}})' } } },
    });
    await firstValueFrom(TestBed.inject(TranslateService).setFallbackLang('pt-BR'));
    const fixture = TestBed.createComponent(ImageUploadComponent);
    TestBed.inject(HttpTestingController)
      .expectOne(catalogueUrl)
      .flush([model, backgroundModel, { ...model, id: 'mdl_3df7', name: 'Real-ESRGAN x2plus', operation: 'upscale' }]);
    fixture.componentInstance.effectControl.setValue('upscale');
    await fixture.whenStable();
    fixture.detectChanges();

    const host: HTMLElement = fixture.nativeElement;
    const selector = host.querySelector<HTMLSelectElement>('select#upload-ai-model');
    expect(selector?.selectedOptions.item(0)?.textContent).toContain('Automático (Real-ESRGAN x2plus)');
    expect(fixture.componentInstance.projectControl.value).toBe('');
    expect(fixture.componentInstance.selection()).toEqual([]);
  });

  it('shows loading and offers a labelled native selector after the catalogue loads', async () => {
    const fixture = TestBed.createComponent(ImageUploadComponent);
    const host: HTMLElement = fixture.nativeElement;
    fixture.componentInstance.effectControl.setValue('object-detection');
    fixture.detectChanges();
    expect(host.querySelector('[role="status"]')?.textContent).toContain('modelsLoading');

    TestBed.inject(HttpTestingController)
      .expectOne({ method: 'GET', url: catalogueUrl })
      .flush([model, backgroundModel]);
    await fixture.whenStable();
    fixture.detectChanges();

    const select = host.querySelector<HTMLSelectElement>('select#upload-ai-model');
    expect(select?.labels?.item(0)?.textContent).toContain('modelLabel');
    expect(select?.options.item(1)?.textContent).toContain(model.name);

    const component = fixture.componentInstance;
    select!.value = model.id;
    select!.dispatchEvent(new Event('change'));
    component.projectControl.setValue('project-id');
    component.selection.set([{ file: new File(['image'], 'image.png'), previewUrl: '' }]);
    const upload = component.upload();
    const http = TestBed.inject(HttpTestingController);
    const request = http.expectOne({ method: 'POST', url: `${environment.apiUrl}/projects/project-id/batches` });
    expect((request.request.body as FormData).get('modelId')).toBe(model.id);
    request.flush({ message: 'Rejected' }, { status: 400, statusText: 'Bad Request' });
    await upload;

    component.effectControl.setValue('remove-background');
    fixture.detectChanges();
    expect(component.modelControl.value).toBe('');
    expect(select?.options.item(1)?.textContent).toContain(backgroundModel.name);
    const automatic = component.upload();
    const backgroundRequest = http.expectOne({
      method: 'POST',
      url: `${environment.apiUrl}/projects/project-id/batches`,
    });
    expect((backgroundRequest.request.body as FormData).get('effects')).toBe('remove-background');
    expect((backgroundRequest.request.body as FormData).has('modelId')).toBe(false);
    backgroundRequest.flush(null, { status: 400, statusText: 'Bad Request' });
    await automatic;
  });

  it('shows an error and handles an empty catalogue when retried', async () => {
    const fixture = TestBed.createComponent(ImageUploadComponent);
    const host: HTMLElement = fixture.nativeElement;
    fixture.componentInstance.effectControl.setValue('remove-background');
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(catalogueUrl).flush(null, { status: 503, statusText: 'Unavailable' });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('modelsError');

    const retry = fixture.componentInstance.loadModels();
    http.expectOne(catalogueUrl).flush([]);
    await retry;
    fixture.detectChanges();
    expect(host.textContent).toContain('modelsEmpty');
    expect(host.querySelector('select#upload-ai-model')).toBeNull();
  });
});
