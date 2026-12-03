import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, type TestRequest } from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';

import { SessionService } from '@core/auth';
import { AdminUsersComponent } from '@features/admin/admin-users.component';

const user = { id: 'user-1', name: 'Ana', email: 'ana@example.test', status: 'ACTIVE' } as const;
const admin = { id: 'admin-1', name: 'Admin', email: 'admin@example.test', status: 'ACTIVE' } as const;

describe('AdminUsersComponent', () => {
  let fixture: ComponentFixture<AdminUsersComponent>;
  let component: AdminUsersComponent;
  let http: HttpTestingController;
  let updateName: jest.Mock;

  beforeEach(async () => {
    updateName = jest.fn();
    await TestBed.configureTestingModule({
      imports: [AdminUsersComponent],
      providers: [
        provideRouter([]),
        provideTranslateService(),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: SessionService, useValue: { user: () => admin, updateName } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AdminUsersComponent);
    component = fixture.componentInstance;
  });

  afterEach(() => http.verify());

  function pageRequest(page: number): TestRequest {
    return http.expectOne((req) => req.url === '/api/users' && req.params.get('page') === String(page));
  }

  async function loadFirst(): Promise<void> {
    pageRequest(1).flush({ items: [user, admin], totalItems: 12 });
    await fixture.whenStable();
    fixture.detectChanges();
  }

  it('reads the list and navigates through the API pages', async () => {
    await loadFirst();
    expect(fixture.nativeElement.textContent).toContain(user.email);
    expect(component.totalPages()).toBe(2);
    const next = component.load(2);
    pageRequest(2).flush({ items: [], totalItems: 12 });
    await next;
    expect(component.page()).toBe(2);
    expect(component.items()).toEqual([]);
  });

  it('creates, edits and deletes a user through the API', async () => {
    await loadFirst();
    component.openCreate();
    const created = { ...user, id: 'new', email: 'new@example.test' };
    component.createForm.setValue({
      name: ' Nova ',
      email: ` ${created.email} `,
      password: 'Senha1234',
      status: 'ACTIVE',
    });
    const create = component.create();
    const post = http.expectOne('/api/users');
    expect(post.request.method).toBe('POST');
    expect(post.request.body.name).toBe('Nova');
    expect(post.request.body.email).toBe(created.email);
    post.flush(created);
    await create;
    expect(component.items()[0]).toEqual(created);

    component.openEdit(created);
    component.editForm.setValue({ name: 'Revisada', status: 'INACTIVE' });
    const edit = component.update(created);
    const patch = http.expectOne('/api/users/new');
    expect(patch.request.method).toBe('PATCH');
    patch.flush({ ...created, ...patch.request.body });
    await edit;
    expect(component.items()[0]).toMatchObject({ name: 'Revisada', status: 'INACTIVE' });

    component.requestRemoval(created);
    expect(component.removing()).toBe(created);
    const remove = component.remove(created);
    const deletion = http.expectOne('/api/users/new');
    expect(deletion.request.method).toBe('DELETE');
    deletion.flush(null, { status: 204, statusText: 'No Content' });
    await remove;
    expect(component.items()).not.toContainEqual(expect.objectContaining({ id: 'new' }));
    expect(component.total()).toBe(12);
  });

  it('keeps save available and explains invalid fields without calling the API', async () => {
    await loadFirst();
    component.openCreate();
    component.createForm.controls.email.setValue('invalid');
    fixture.detectChanges();
    const save: HTMLButtonElement = fixture.nativeElement.querySelector('button[type="submit"]');
    expect(save.disabled).toBe(false);
    save.click();
    fixture.detectChanges();
    const form: HTMLElement = fixture.nativeElement.querySelector('form');
    expect(form.querySelector('#admin-create-email')?.getAttribute('aria-invalid')).toBe('true');
    expect(form.textContent).toContain('auth.validation.email');
    expect(form.textContent).toContain('auth.validation.required');
    http.expectNone((request) => request.method === 'POST');
  });

  it('updates the authenticated name when an administrator edits their own account', async () => {
    await loadFirst();
    component.openEdit(admin);
    component.editForm.controls.name.setValue('Updated Admin');
    const edit = component.update(admin);
    http.expectOne('/api/users/admin-1').flush({ ...admin, name: 'Updated Admin' });
    await edit;
    expect(updateName).toHaveBeenCalledWith('Updated Admin');
  });

  it('shows a load error and preserves the create form if the email already exists', async () => {
    pageRequest(1).flush(null, { status: 503, statusText: 'Unavailable' });
    await fixture.whenStable();
    expect(component.errorKey()).toBe('app.users.loadError');
    component.openCreate();
    await component.create();
    component.createForm.setValue({ name: 'Ana', email: user.email, password: 'Senha1234', status: 'ACTIVE' });
    const create = component.create();
    http.expectOne('/api/users').flush(null, { status: 409, statusText: 'Conflict' });
    await create;
    expect(component.errorKey()).toBe('auth.register.emailTaken');
    expect(component.editor()).toBe('create');
  });
});
