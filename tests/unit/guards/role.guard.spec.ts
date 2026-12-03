import { TestBed } from '@angular/core/testing';
import { Router, type RouterStateSnapshot, type ActivatedRouteSnapshot, type UrlTree } from '@angular/router';
import { roleGuard } from '../../../src/app/core/guards/role.guard';
import { SessionService } from '../../../src/app/core/auth/session.service';

describe('RoleGuard', () => {
  let routerMock: jest.Mocked<Router>;
  let sessionMock: { isAuthenticated: jest.Mock; hasRole: jest.Mock };
  const mockUrlTree = {} as unknown as UrlTree;
  const mockState = { url: '/admin' } as RouterStateSnapshot;

  beforeEach(() => {
    routerMock = { createUrlTree: jest.fn().mockReturnValue(mockUrlTree) } as unknown as jest.Mocked<Router>;
    sessionMock = { isAuthenticated: jest.fn(), hasRole: jest.fn() };

    TestBed.configureTestingModule({
      providers: [
        { provide: Router, useValue: routerMock },
        { provide: SessionService, useValue: sessionMock },
      ],
    });
  });

  it('deve redirecionar para /login se não estiver autenticado', () => {
    sessionMock.isAuthenticated.mockReturnValue(false);
    const mockRoute = { data: { roles: ['admin'] } } as unknown as ActivatedRouteSnapshot;

    const result = TestBed.runInInjectionContext(() => roleGuard(mockRoute, mockState));

    expect(routerMock.createUrlTree).toHaveBeenCalledWith(['/login'], { queryParams: { returnUrl: '/admin' } });
    expect(result).toBe(mockUrlTree);
  });

  it('deve permitir acesso se a rota não exigir roles específicas', () => {
    sessionMock.isAuthenticated.mockReturnValue(true);
    const mockRoute = { data: {} } as unknown as ActivatedRouteSnapshot;

    const result = TestBed.runInInjectionContext(() => roleGuard(mockRoute, mockState));
    expect(result).toBe(true);
  });

  it('deve permitir acesso se o usuário tiver a role exigida', () => {
    sessionMock.isAuthenticated.mockReturnValue(true);
    sessionMock.hasRole.mockReturnValue(true);
    const mockRoute = { data: { roles: ['admin'] } } as unknown as ActivatedRouteSnapshot;

    const result = TestBed.runInInjectionContext(() => roleGuard(mockRoute, mockState));
    expect(result).toBe(true);
  });

  it('deve redirecionar para /access-denied se o usuário não tiver a role exigida', () => {
    sessionMock.isAuthenticated.mockReturnValue(true);
    sessionMock.hasRole.mockReturnValue(false);
    const mockRoute = { data: { roles: ['admin'] } } as unknown as ActivatedRouteSnapshot;

    const result = TestBed.runInInjectionContext(() => roleGuard(mockRoute, mockState));

    expect(routerMock.createUrlTree).toHaveBeenCalledWith(['/access-denied']);
    expect(result).toBe(mockUrlTree);
  });
});
