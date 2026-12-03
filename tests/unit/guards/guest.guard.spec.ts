import { TestBed } from '@angular/core/testing';
import { Router, type RouterStateSnapshot, type ActivatedRouteSnapshot, type UrlTree } from '@angular/router';
import { guestGuard } from '../../../src/app/core/guards/guest.guard';
import { SessionService } from '../../../src/app/core/auth/session.service';

describe('GuestGuard', () => {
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

  it('deve permitir acesso quando o usuário NÃO está autenticado', () => {
    sessionMock.isAuthenticated.mockReturnValue(false);
    const result = TestBed.runInInjectionContext(() => guestGuard(mockRoute, {} as RouterStateSnapshot));
    expect(result).toBe(true);
  });

  it('deve redirecionar para /dashboard quando o usuário JÁ está autenticado', () => {
    sessionMock.isAuthenticated.mockReturnValue(true);
    const result = TestBed.runInInjectionContext(() => guestGuard(mockRoute, {} as RouterStateSnapshot));

    // O código novo redireciona para /dashboard, e não para /
    expect(routerMock.createUrlTree).toHaveBeenCalledWith(['/dashboard']);
    expect(result).toBe(mockUrlTree);
  });
});
