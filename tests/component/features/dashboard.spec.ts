import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { provideTranslateService, TranslateService } from '@ngx-translate/core';

import { DashboardComponent } from '@features/dashboard';
import { SessionService } from '@core/auth';

describe('DashboardComponent', () => {
  let fixture: ComponentFixture<DashboardComponent>;
  let http: HttpTestingController;
  let session: SessionService;

  async function setup(role: 'user' | 'admin'): Promise<void> {
    localStorage.setItem(
      'pixpro.session',
      JSON.stringify({
        user: { id: 'u1', email: 'ana@example.test', name: 'Ana', role },
        accessToken: 'access',
        refreshToken: 'refresh',
      }),
    );
    await TestBed.configureTestingModule({
      imports: [DashboardComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTranslateService({ fallbackLang: 'pt-BR' }),
      ],
    }).compileComponents();
    TestBed.inject(TranslateService).setTranslation('pt-BR', {
      app: { dashboard: { hello: 'Olá, {{name}}!', roleAdmin: 'Administrador', roleUser: 'Usuário' } },
      nav: { logout: 'Sair' },
    });
    session = TestBed.inject(SessionService);
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(DashboardComponent);
    fixture.detectChanges();
  }

  afterEach(() => {
    http.verify();
    localStorage.clear();
    sessionStorage.clear();
  });

  it('renders the saved profile and updates the session after an edit', async () => {
    await setup('user');
    http.expectOne('/api/users/u1').flush({ id: 'u1', name: 'Ana API' });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Olá, Ana API!');
    expect(fixture.nativeElement.querySelector('ds-badge')?.textContent).toContain('Usuário');
    fixture.componentInstance.form.controls.name.setValue('Ana Atualizada');
    const save = fixture.componentInstance.save();
    const request = http.expectOne('/api/users/u1');
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual({ name: 'Ana Atualizada' });
    request.flush({ id: 'u1', name: 'Ana Atualizada' });
    await save;
    expect(session.user()?.name).toBe('Ana Atualizada');
  });

  it('uses the login profile while the new account is still being projected', async () => {
    await setup('user');
    http.expectOne('/api/users/u1').flush(null, { status: 404, statusText: 'Not Found' });
    await fixture.whenStable();
    expect(fixture.componentInstance.error()).toBe(false);
    expect(fixture.componentInstance.form.controls.name.value).toBe('Ana');
  });

  it('shows admin navigation and revokes the session on logout', async () => {
    await setup('admin');
    http.expectOne('/api/users/u1').flush({ id: 'u1', name: 'Ana' });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('ds-badge')?.textContent).toContain('Administrador');
    expect(fixture.nativeElement.querySelector('a[href="/admin"]')).toBeTruthy();
    const navigate = jest.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const result = fixture.componentInstance.logout();
    http.expectOne('/api/auth/logout').flush(null, { status: 204, statusText: 'No Content' });
    await result;
    expect(session.user()).toBeNull();
    expect(navigate).toHaveBeenCalledWith('/login');
  });
});
