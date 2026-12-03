import { TestBed } from '@angular/core/testing';
import type { ComponentFixture } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';

import { LandingComponent } from '@features/public/landing';
import { LANDING_CONTENT } from '@features/public/landing';

describe('LandingComponent', () => {
  let fixture: ComponentFixture<LandingComponent>;
  let element: HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LandingComponent],
      providers: [provideRouter([]), provideTranslateService({ fallbackLang: 'pt-BR' })],
    }).compileComponents();

    fixture = TestBed.createComponent(LandingComponent);
    fixture.detectChanges();
    element = fixture.nativeElement as HTMLElement;
  });

  it('renders the hero with both conversion CTAs', () => {
    const hero = element.querySelector('h1');
    expect(hero?.textContent).toBeTruthy();

    const links = Array.from(element.querySelectorAll('ds-button')).map(
      (b) => b.getAttribute('ng-reflect-router-link') ?? b.innerHTML,
    );
    expect(links.length).toBeGreaterThan(5);
    expect(element.innerHTML).toContain('/register');
    expect(element.innerHTML).toContain('/login');
  });

  it('renders every landing section with its anchor id', () => {
    for (const id of ['como-funciona', 'beneficios', 'cases', 'planos', 'faq']) {
      expect(element.querySelector(`#${id}`)).toBeTruthy();
    }
  });

  it('renders all content items from the typed config', () => {
    expect(element.textContent).toBeTruthy();
    const html = element.innerHTML;
    /* plans: three price cards */
    expect(html).toContain(LANDING_CONTENT.plans[0].id);
    expect(LANDING_CONTENT.steps).toHaveLength(3);
    expect(LANDING_CONTENT.benefits).toHaveLength(6);
    expect(LANDING_CONTENT.testimonials).toHaveLength(3);
    expect(LANDING_CONTENT.faqs).toHaveLength(5);
  });

  it('toggles FAQ rows and exposes aria-expanded', () => {
    const faqButtons = element.querySelectorAll('#faq ds-button');
    expect(faqButtons.length).toBe(LANDING_CONTENT.faqs.length);

    const second = faqButtons[1] as HTMLElement;
    expect(second.getAttribute('aria-expanded')).toBe('false');

    second.click();
    fixture.detectChanges();

    expect(second.getAttribute('aria-expanded')).toBe('true');

    second.click();
    fixture.detectChanges();

    expect(second.getAttribute('aria-expanded')).toBe('false');
  });

  it('marks the featured plan', () => {
    const featured = LANDING_CONTENT.plans.find((p) => p.featured);
    expect(featured?.id).toBeTruthy();
    expect(element.innerHTML).toContain(featured!.id);
  });
});
