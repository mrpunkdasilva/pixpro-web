import { TestBed } from '@angular/core/testing';
import { Router, type RouterStateSnapshot, type ActivatedRouteSnapshot, type UrlTree } from '@angular/router';
import { authGuard } from '../../../src/app/core/guards/auth.guard';
import { SessionService } from '../../../src/app/core/auth/session.service';

describe('AuthGuard', () => {
  let routerMock: jest.Mocked<Router>;
  let sessionMock: { isAuthenticated: jest.Mock };
  const mockRoute = {} as unknown as ActivatedRouteSnapshot;
  const mockUrlTree = {} as unknown as UrlTree;

  beforeEach(() => {
    routerMock = { createUrlTree: jest.fn().mockReturnValue(mockUrlTree) } as unknown as jest.Mocked<Router>;
    sessionMock = { isAuthenticated: jest.fn() };

    TestBed.configureTestingModule({
      providers: [
        { provide: Router, useValue: routerMock },
        { provide: SessionService, useValue: sessionMock },
      ],
    });
  });

  it('deve permitir acesso quando o usuário está autenticado', () => {
    sessionMock.isAuthenticated.mockReturnValue(true);
    const result = TestBed.runInInjectionContext(() => authGuard(mockRoute, {} as RouterStateSnapshot));
    expect(result).toBe(true);
  });

  it('deve redirecionar para /login com returnUrl quando não autenticado', () => {
    sessionMock.isAuthenticated.mockReturnValue(false);
    const mockState = { url: '/pagina-protegida' } as RouterStateSnapshot;

    const result = TestBed.runInInjectionContext(() => authGuard(mockRoute, mockState));

    expect(routerMock.createUrlTree).toHaveBeenCalledWith(['/login'], {
      queryParams: { returnUrl: '/pagina-protegida' },
    });
    expect(result).toBe(mockUrlTree);
  });
});
