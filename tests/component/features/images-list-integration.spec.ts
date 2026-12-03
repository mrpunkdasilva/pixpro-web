import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import type { ComponentFixture } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';

import { ImagesListComponent } from '@features/images/pages/images-list';
import { ToastService } from '@features/shared/notifications';
import { environment } from '@env/environment';

const IMAGES_API_URL = `${environment.apiUrl}/images`;
const PROJECTS_API_URL = `${environment.apiUrl}/projects`;

const toastStub = {
  success: jest.fn(),
  info: jest.fn(),
  warning: jest.fn(),
  danger: jest.fn(),
  show: jest.fn(),
  dismiss: jest.fn(),
  messages: jest.fn(() => []),
};

describe('Images list API integration', () => {
  let fixture: ComponentFixture<ImagesListComponent>;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ImagesListComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideTranslateService({ fallbackLang: 'pt-BR' }),
        { provide: ToastService, useValue: toastStub },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ImagesListComponent);
    httpMock = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  });

  afterEach(() => {
    httpMock.verify();
    TestBed.resetTestingModule();
  });

  it('renders API images and loads the requested page when pagination changes', async () => {
    const projectsRequest = httpMock.expectOne((request) => request.url === PROJECTS_API_URL);
    projectsRequest.flush({
      items: [
        {
          id: '64b000000000000000000001',
          name: 'Portfolio',
          description: null,
          ownerId: '64b000000000000000000002',
          status: 'active',
          createdAt: '2026-01-01T10:00:00.000Z',
          updatedAt: '2026-01-01T10:00:00.000Z',
        },
      ],
      totalItems: 1,
      totalPages: 1,
      currentPage: 1,
    });

    const firstPageRequest = httpMock.expectOne((request) => request.url === IMAGES_API_URL);
    expect(firstPageRequest.request.method).toBe('GET');
    expect(firstPageRequest.request.params.get('page')).toBe('1');
    expect(firstPageRequest.request.params.get('limit')).toBe('9');
    firstPageRequest.flush({
      items: [
        {
          _id: '64b000000000000000000003',
          originalName: 'portrait.jpg',
          url: 'https://storage.example/portrait.jpg',
          processedUrl: null,
          status: 'DONE',
          createdAt: '2026-01-02T10:00:00.000Z',
        },
      ],
      page: 1,
      limit: 9,
      total: 10,
    });

    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('portrait.jpg');
    expect(fixture.nativeElement.textContent).toContain('Portfolio');
    expect(fixture.nativeElement.querySelector('ds-pagination')).toBeTruthy();
    expect(fixture.componentInstance.items()[0].status).toBe('completed');

    const paginationButtons = fixture.nativeElement.querySelectorAll(
      'ds-pagination button',
    ) as NodeListOf<HTMLButtonElement>;
    const pageTwoButton = Array.from(paginationButtons).find((button) => button.textContent?.trim() === '2');
    expect(pageTwoButton).toBeTruthy();
    pageTwoButton?.click();
    fixture.detectChanges();

    const secondPageRequest = httpMock.expectOne((request) => request.url === IMAGES_API_URL);
    expect(secondPageRequest.request.params.get('page')).toBe('2');
    expect(secondPageRequest.request.params.get('limit')).toBe('9');
    secondPageRequest.flush({
      items: [
        {
          _id: '64b000000000000000000004',
          originalName: 'second-page.jpg',
          url: 'https://storage.example/second-page.jpg',
          status: 'UPLOADED',
          createdAt: '2026-01-01T10:00:00.000Z',
        },
      ],
      page: 2,
      limit: 9,
      total: 10,
    });

    await fixture.whenStable();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    fixture.detectChanges();

    expect(fixture.componentInstance.error()).toBe(false);
    expect(fixture.nativeElement.textContent).toContain('second-page.jpg');
    expect(fixture.componentInstance.page()).toBe(2);
    expect(fixture.componentInstance.items()[0].status).toBe('pending');
  });

  it('deletes the last image on a later page and reloads the previous page from the API', async () => {
    const projectsRequest = httpMock.expectOne((request) => request.url === PROJECTS_API_URL);
    projectsRequest.flush({
      items: [],
      totalItems: 0,
      totalPages: 0,
      currentPage: 1,
    });

    const firstPageRequest = httpMock.expectOne((request) => request.url === IMAGES_API_URL);
    firstPageRequest.flush({ items: [], page: 1, limit: 9, total: 10 });
    await fixture.whenStable();
    await Promise.resolve();

    fixture.componentInstance.changePage(2);
    const secondPageRequest = httpMock.expectOne(
      (request) => request.url === IMAGES_API_URL && request.params.get('page') === '2',
    );
    secondPageRequest.flush({
      items: [
        {
          _id: '64b000000000000000000004',
          originalName: 'last-page.jpg',
          url: 'https://storage.example/last-page.jpg',
          status: 'UPLOADED',
          createdAt: '2026-01-01T10:00:00.000Z',
        },
      ],
      page: 2,
      limit: 9,
      total: 10,
    });
    await fixture.whenStable();
    await Promise.resolve();
    await Promise.resolve();

    const deletedImage = fixture.componentInstance.items()[0];
    expect(deletedImage?.id).toBe('64b000000000000000000004');
    fixture.componentInstance.askDelete(deletedImage);
    const deletion = fixture.componentInstance.confirmDelete();
    const deleteRequest = httpMock.expectOne('/api/images/64b000000000000000000004');
    expect(deleteRequest.request.method).toBe('DELETE');
    deleteRequest.flush(null);

    await Promise.resolve();
    await Promise.resolve();
    const refreshedPageRequest = httpMock.expectOne(
      (request) => request.url === IMAGES_API_URL && request.params.get('page') === '1',
    );
    expect(refreshedPageRequest.request.method).toBe('GET');
    refreshedPageRequest.flush({ items: [], page: 1, limit: 9, total: 9 });
    await deletion;
    fixture.detectChanges();

    expect(fixture.componentInstance.deleteTarget()).toBeNull();
    expect(fixture.componentInstance.page()).toBe(1);
    expect(fixture.componentInstance.items()).toEqual([]);
    expect(fixture.nativeElement.textContent).not.toContain('last-page.jpg');
  });
});
