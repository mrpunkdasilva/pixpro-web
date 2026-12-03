import { Injectable, inject } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { type ActivatedRouteSnapshot, NavigationEnd, Router } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { filter } from 'rxjs';

const DEFAULT_TITLE_KEY = 'common.seo.defaultTitle';
const DEFAULT_DESCRIPTION_KEY = 'common.seo.defaultDescription';
const SITE_URL = 'https://pixpro.app';

/**
 * Keeps document title + SEO meta tags in sync with the activated route.
 * Route data may declare `title` and `description` as i18n keys.
 */
@Injectable({ providedIn: 'root' })
export class SeoService {
  private readonly router = inject(Router);
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);
  private readonly translate = inject(TranslateService);

  constructor() {
    this.router.events
      .pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd))
      .subscribe(() => this.apply());
    this.translate.onLangChange.subscribe(() => this.apply());
  }

  private apply(): void {
    const route = this.deepestRoute(this.router.routerState.snapshot.root);
    const titleKey = (route.data['title'] as string | undefined) ?? DEFAULT_TITLE_KEY;
    const descriptionKey = (route.data['description'] as string | undefined) ?? DEFAULT_DESCRIPTION_KEY;

    const title = this.translate.instant(titleKey);
    const description = this.translate.instant(descriptionKey);
    const url = `${SITE_URL}${this.router.url.split('?')[0]}`;
    const locale = this.translate.currentLang() === 'en' ? 'en_US' : 'pt_BR';

    this.title.setTitle(title);
    this.meta.updateTag({ name: 'description', content: description });
    this.meta.updateTag({ property: 'og:title', content: title });
    this.meta.updateTag({ property: 'og:description', content: description });
    this.meta.updateTag({ property: 'og:url', content: url });
    this.meta.updateTag({ property: 'og:site_name', content: 'PixPro' });
    this.meta.updateTag({ property: 'og:locale', content: locale });
    this.meta.updateTag({ property: 'og:type', content: 'website' });
    this.meta.updateTag({ name: 'twitter:card', content: 'summary_large_image' });
    this.meta.updateTag({ name: 'twitter:title', content: title });
    this.meta.updateTag({ name: 'twitter:description', content: description });
    this.meta.updateTag({ name: 'robots', content: 'index, follow' });
  }

  private deepestRoute(root: ActivatedRouteSnapshot): ActivatedRouteSnapshot {
    let deepest = root;
    while (deepest.firstChild) {
      deepest = deepest.firstChild;
    }
    return deepest;
  }
}
