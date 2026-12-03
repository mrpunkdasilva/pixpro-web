import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import type { ComponentFixture } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';

import { ProjectsListComponent } from '@features/projects/pages/projects-list';
import { ProjectsService } from '@features/projects/data';
import type { Project } from '@features/projects/data';
import { ToastService } from '@features/shared/notifications';

const project = (id: string, overrides: Partial<Project> = {}): Project => ({
  id,
  name: `Projeto ${id}`,
  description: `Descrição ${id}`,
  ownerId: 'u-1',
  imageCount: 3,
  coverUrl: null,
  coverImageId: null,
  createdAt: '2026-01-01T10:00:00.000Z',
  updatedAt: '2026-01-02T10:00:00.000Z',
  ...overrides,
});

const projectsStub = {
  list: jest.fn(),
  create: jest.fn(),
  update: jest.fn(),
  remove: jest.fn(),
};

const toastStub = {
  success: jest.fn(),
  info: jest.fn(),
  warning: jest.fn(),
  danger: jest.fn(),
  show: jest.fn(),
  dismiss: jest.fn(),
  messages: jest.fn(() => []),
};

describe('ProjectsListComponent', () => {
  let fixture: ComponentFixture<ProjectsListComponent>;
  let component: ProjectsListComponent;

  const render = async (): Promise<void> => {
    fixture.detectChanges();
    await Promise.resolve();
    fixture.detectChanges();
  };

  beforeEach(async () => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    projectsStub.list.mockResolvedValue({
      items: [project('p-1'), project('p-2')],
      total: 8,
      page: 1,
      pageSize: 6,
    });
    projectsStub.create.mockResolvedValue(project('new'));
    projectsStub.update.mockResolvedValue(project('p-1'));
    projectsStub.remove.mockResolvedValue(undefined);

    await TestBed.configureTestingModule({
      imports: [ProjectsListComponent],
      providers: [
        provideRouter([]),
        provideTranslateService({ fallbackLang: 'pt-BR' }),
        { provide: ProjectsService, useValue: projectsStub },
        { provide: ToastService, useValue: toastStub },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ProjectsListComponent);
    component = fixture.componentInstance;
    await render();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('loads and renders project cards with pagination', () => {
    expect(projectsStub.list).toHaveBeenCalledWith({ search: '', page: 1, pageSize: 6 });
    expect(fixture.nativeElement.querySelectorAll('ds-card')).toHaveLength(2);
    expect(fixture.nativeElement.querySelector('ds-pagination')).toBeTruthy();
    expect(fixture.nativeElement.textContent).toContain('Projeto p-1');
  });

  it('renders the error alert when loading fails', async () => {
    projectsStub.list.mockRejectedValueOnce(new Error('boom'));

    await component.load();
    fixture.detectChanges();

    expect(component.error()).toBe(true);
    expect(fixture.nativeElement.querySelector('ds-alert')).toBeTruthy();
    expect(component.items()).toHaveLength(0);
  });

  it('debounces search and resets to the first page', async () => {
    component.searchControl.setValue('ensaio');
    await jest.advanceTimersByTimeAsync(300);

    expect(projectsStub.list).toHaveBeenLastCalledWith({ search: 'ensaio', page: 1, pageSize: 6 });
  });

  it('ignores repeated search values and clears the search', async () => {
    component.searchControl.setValue('ensaio');
    await jest.advanceTimersByTimeAsync(300);
    const calls = projectsStub.list.mock.calls.length;

    component.searchControl.setValue('ensaio');
    await jest.advanceTimersByTimeAsync(300);
    expect(projectsStub.list).toHaveBeenCalledTimes(calls);

    component.clearSearch();
    expect(component.searchControl.value).toBe('');
  });

  it('changes pages and retries failed loads', async () => {
    await component.load(2);
    expect(projectsStub.list).toHaveBeenLastCalledWith({ search: '', page: 2, pageSize: 6 });

    const loadSpy = jest.spyOn(component, 'load').mockResolvedValue(undefined);
    component.retry();
    expect(loadSpy).toHaveBeenCalled();
  });

  it('opens the create and edit dialogs with the right form values', async () => {
    component.openCreate();
    await render();
    expect(component.dialogOpen()).toBe(true);
    expect(component.editing()).toBeNull();
    expect(component.form.getRawValue()).toEqual({ name: '', description: '' });
    expect(fixture.nativeElement.querySelector('ds-dialog')).toBeTruthy();

    component.closeDialog();
    component.openEdit(project('p-1', { name: 'Editorial', description: 'Fotos' }));
    expect(component.editing()?.id).toBe('p-1');
    expect(component.form.getRawValue()).toEqual({ name: 'Editorial', description: 'Fotos' });
  });

  it('does not close the dialog while saving', () => {
    component.dialogOpen.set(true);
    component.saving.set(true);

    component.closeDialog();

    expect(component.dialogOpen()).toBe(true);
  });

  it('returns validation keys for touched invalid fields', () => {
    const control = component.form.controls.name;
    expect(component.fieldError('name')).toBe('');

    control.markAsTouched();
    expect(component.fieldError('name')).toBe('app.projects.form.validation.nameRequired');

    control.setValue('x'.repeat(121));
    expect(component.fieldError('name')).toBe('app.projects.form.validation.nameMax');

    component.form.controls.description.setValue('x'.repeat(501));
    component.form.controls.description.markAsTouched();
    expect(component.fieldError('description')).toBe('app.projects.form.validation.descriptionMax');
  });

  it('marks the form as touched and skips saving when invalid', async () => {
    await component.save();

    expect(component.form.controls.name.touched).toBe(true);
    expect(projectsStub.create).not.toHaveBeenCalled();
  });

  it('creates a project, shows a toast and reloads the first page', async () => {
    const loadSpy = jest.spyOn(component, 'load').mockResolvedValue(undefined);
    component.openCreate();
    component.form.setValue({ name: 'Novo', description: 'Desc' });

    fixture.detectChanges();
    fixture.nativeElement.querySelector('ds-dialog button[type="submit"]').click();
    await render();

    expect(projectsStub.create).toHaveBeenCalledWith({ name: 'Novo', description: 'Desc' });
    expect(toastStub.success).toHaveBeenCalledWith('app.projects.toast.created');
    expect(component.dialogOpen()).toBe(false);
    expect(loadSpy).toHaveBeenCalledWith(1);
  });

  it('shows API connection failures inside the creation dialog', async () => {
    projectsStub.create.mockRejectedValueOnce(new HttpErrorResponse({ status: 502 }));
    component.openCreate();
    component.form.setValue({ name: 'Novo', description: '' });
    fixture.detectChanges();
    fixture.nativeElement.querySelector('ds-dialog button[type="submit"]').click();
    await render();

    expect(fixture.nativeElement.querySelector('ds-dialog ds-alert').textContent).toContain(
      'app.projects.toast.apiUnavailable',
    );
  });

  it('updates a project and shows a toast', async () => {
    const loadSpy = jest.spyOn(component, 'load').mockResolvedValue(undefined);
    component.openEdit(project('p-1'));
    component.form.setValue({ name: 'Atualizado', description: 'Nova' });

    await component.save();

    expect(projectsStub.update).toHaveBeenCalledWith('p-1', { name: 'Atualizado', description: 'Nova' });
    expect(toastStub.success).toHaveBeenCalledWith('app.projects.toast.updated');
    expect(loadSpy).toHaveBeenCalledWith();
  });

  it('refreshes the list and preserves count and cover after editing', async () => {
    const original = project('p-1', {
      imageCount: 9,
      coverUrl: 'https://cdn.test/cover.jpg',
      coverImageId: 'img-9',
    });
    projectsStub.list
      .mockResolvedValueOnce({ items: [original], total: 1, page: 1, pageSize: 6 })
      .mockResolvedValueOnce({
        items: [{ ...original, name: 'Renomeado', description: 'Nova descrição' }],
        total: 1,
        page: 1,
        pageSize: 6,
      });

    await component.load();
    component.openEdit(original);
    component.form.setValue({ name: 'Renomeado', description: 'Nova descrição' });

    await component.save();

    expect(component.dialogOpen()).toBe(false);
    expect(component.items()[0]).toMatchObject({
      name: 'Renomeado',
      description: 'Nova descrição',
      imageCount: 9,
      coverUrl: 'https://cdn.test/cover.jpg',
      coverImageId: 'img-9',
    });
  });

  it.each([
    ['project_invalid', 'app.projects.toast.validationError'],
    ['project_unauthorized', 'app.projects.toast.unauthorizedError'],
    ['project_forbidden', 'app.projects.toast.forbiddenError'],
    ['project_not_found', 'app.projects.toast.notFoundError'],
    ['boom', 'app.projects.toast.saveError'],
  ])('maps create failure %s to %s', async (message, key) => {
    projectsStub.create.mockRejectedValueOnce(new Error(message));
    component.openCreate();
    component.form.setValue({ name: 'Novo', description: '' });

    await component.save();

    expect(toastStub.danger).toHaveBeenCalledWith(key);
    expect(component.saving()).toBe(false);
    expect(component.dialogOpen()).toBe(true);
  });

  it.each([
    ['project_invalid', 'app.projects.toast.validationError'],
    ['project_forbidden', 'app.projects.toast.forbiddenError'],
    ['project_not_found', 'app.projects.toast.notFoundError'],
    ['boom', 'app.projects.toast.saveError'],
  ])('keeps the edit modal open and maps update failure %s to %s', async (message, key) => {
    projectsStub.update.mockRejectedValueOnce(new Error(message));
    component.openEdit(project('p-1'));
    component.form.setValue({ name: 'Atualizado', description: 'Nova' });

    await component.save();

    expect(toastStub.danger).toHaveBeenCalledWith(key);
    expect(component.saving()).toBe(false);
    expect(component.dialogOpen()).toBe(true);
  });

  it('requires the typed project name when the project has images', async () => {
    component.askDelete(project('only'));
    fixture.detectChanges();

    expect(component.deleteRequiresConfirmation()).toBe(true);
    expect(component.canConfirmDelete()).toBe(false);

    component.deleteConfirmation.setValue('Projeto errado');
    expect(component.canConfirmDelete()).toBe(false);

    await component.confirmDelete();
    expect(projectsStub.remove).not.toHaveBeenCalled();

    component.deleteConfirmation.setValue('Projeto only');
    expect(component.canConfirmDelete()).toBe(true);
  });

  it('confirms deletion and moves back a page when the last item is removed', async () => {
    const loadSpy = jest.spyOn(component, 'load').mockResolvedValue(undefined);
    component.page.set(2);
    component.items.set([project('only')]);

    component.askDelete(project('only'));
    component.deleteConfirmation.setValue('Projeto only');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('app.projects.delete.title');

    await component.confirmDelete();

    expect(projectsStub.remove).toHaveBeenCalledWith('only', 'Projeto only');
    expect(toastStub.success).toHaveBeenCalledWith('app.projects.toast.deleted');
    expect(component.deleteTarget()).toBeNull();
    expect(loadSpy).toHaveBeenCalledWith(1);
  });

  it('deletes a project without images without asking for confirmation', async () => {
    const loadSpy = jest.spyOn(component, 'load').mockResolvedValue(undefined);
    component.items.set([project('empty', { imageCount: 0 })]);
    component.askDelete(project('empty', { imageCount: 0 }));

    expect(component.deleteRequiresConfirmation()).toBe(false);
    expect(component.canConfirmDelete()).toBe(true);

    await component.confirmDelete();

    expect(projectsStub.remove).toHaveBeenCalledWith('empty', undefined);
    expect(loadSpy).toHaveBeenCalledWith(1);
  });

  it('keeps the current page when other items remain', async () => {
    const loadSpy = jest.spyOn(component, 'load').mockResolvedValue(undefined);
    component.page.set(2);
    component.items.set([project('a'), project('b')]);
    component.askDelete(project('a'));
    component.deleteConfirmation.setValue('Projeto a');

    await component.confirmDelete();

    expect(loadSpy).toHaveBeenCalledWith(2);
  });

  it('cancels deletion and shows an error toast when it fails', async () => {
    component.askDelete(project('p-1'));
    component.deleteConfirmation.setValue('Projeto p-1');
    component.deleting.set(true);
    component.cancelDelete();
    expect(component.deleteTarget()?.id).toBe('p-1');

    component.deleting.set(false);
    projectsStub.remove.mockRejectedValueOnce(new Error('boom'));
    await component.confirmDelete();

    expect(toastStub.danger).toHaveBeenCalledWith('app.projects.toast.deleteError');
    expect(component.deleting()).toBe(false);
    expect(component.deleteTarget()?.id).toBe('p-1');
  });

  it.each([
    ['project_forbidden', 'app.projects.toast.forbiddenError'],
    ['project_not_found', 'app.projects.toast.notFoundError'],
  ])('maps delete failure %s to %s', async (message, key) => {
    projectsStub.remove.mockRejectedValueOnce(new Error(message));
    component.askDelete(project('empty', { imageCount: 0 }));

    await component.confirmDelete();

    expect(toastStub.danger).toHaveBeenCalledWith(key);
    expect(component.deleteTarget()?.id).toBe('empty');
  });

  it('ignores confirmation without a delete target', async () => {
    component.deleteTarget.set(null);
    await component.confirmDelete();

    expect(projectsStub.remove).not.toHaveBeenCalled();
  });

  it('renders loading skeletons and the search empty state', () => {
    component.loading.set(true);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('ds-skeleton').length).toBeGreaterThan(0);

    component.loading.set(false);
    component.items.set([]);
    component.total.set(0);
    component.searchControl.setValue('sem-resultado', { emitEvent: false });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('app.projects.list.empty.searchMessage');
  });

  it('renders the default empty state without a search term', () => {
    component.searchControl.setValue('', { emitEvent: false });
    component.items.set([]);
    component.total.set(0);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('app.projects.list.empty.message');
    expect(fixture.nativeElement.textContent).toContain('app.projects.list.empty.cta');
  });
});
