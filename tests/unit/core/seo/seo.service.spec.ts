import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Meta, Title } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';

import { SeoService } from '@core/seo';

@Component({ standalone: true, template: '' })
class EmptyComponent {}

describe('SeoService', () => {
  let service: SeoService;
  let router: Router;
  let title: Title;
  let meta: Meta;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          {
            path: 'landing-test',
            component: EmptyComponent,
            data: { title: 'landing.seo.title', description: 'landing.seo.description' },
          },
          { path: '**', component: EmptyComponent },
        ]),
        provideTranslateService({ fallbackLang: 'pt-BR' }),
      ],
    });
    service = TestBed.inject(SeoService);
    router = TestBed.inject(Router);
    title = TestBed.inject(Title);
    meta = TestBed.inject(Meta);
  });

  it('is instantiated at bootstrap', () => {
    expect(service).toBeTruthy();
  });

  it('sets title and description tags from route data after navigation', async () => {
    await router.navigate(['/landing-test']);

    expect(title.getTitle()).toBe('landing.seo.title');
    expect(meta.getTag('property="og:title"')?.content).toBe('landing.seo.title');
    expect(meta.getTag('name="description"')?.content).toBe('landing.seo.description');
    expect(meta.getTag('name="twitter:card"')?.content).toBe('summary_large_image');
  });

  it('falls back to default tags for routes without seo data', async () => {
    await router.navigate(['/unknown']);

    expect(title.getTitle()).toBe('common.seo.defaultTitle');
    expect(meta.getTag('name="description"')?.content).toBe('common.seo.defaultDescription');
    expect(meta.getTag('property="og:url"')?.content).toBe('https://pixpro.app/unknown');
  });
});
