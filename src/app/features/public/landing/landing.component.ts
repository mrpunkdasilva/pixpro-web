import { NgClass } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';

import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import {
  AvatarComponent,
  BadgeComponent,
  ButtonComponent,
  CardComponent,
  ClusterComponent,
  ContainerComponent,
  DividerComponent,
  FooterComponent,
  GridComponent,
  HeaderComponent,
  HeadingComponent,
  ImageComponent,
  InlineComponent,
  LanguageSwitcherComponent,
  LinkComponent,
  ListItemComponent,
  ListComponent,
  MainComponent,
  NavComponent,
  SectionComponent,
  SkeletonComponent,
  StackComponent,
  TextComponent,
} from '@shared/ui';

import { LANDING_CONTENT } from './landing.content';

@Component({
  selector: 'app-landing',
  standalone: true,
  imports: [
    NgClass,
    RouterLink,
    TranslatePipe,
    AvatarComponent,
    BadgeComponent,
    ButtonComponent,
    CardComponent,
    ClusterComponent,
    ContainerComponent,
    DividerComponent,
    FooterComponent,
    GridComponent,
    HeaderComponent,
    HeadingComponent,
    ImageComponent,
    InlineComponent,
    LanguageSwitcherComponent,
    LinkComponent,
    ListItemComponent,
    ListComponent,
    MainComponent,
    NavComponent,
    SectionComponent,
    SkeletonComponent,
    StackComponent,
    TextComponent,
  ],
  templateUrl: './landing.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LandingComponent {
  private readonly translate = inject(TranslateService);

  readonly content = LANDING_CONTENT;
  readonly openFaq = signal<number | null>(0);
  readonly ready = signal(false);
  readonly metricColors = [
    '[&_p]:text-[color:var(--metric-rose)]',
    '[&_p]:text-[color:var(--metric-indigo)]',
    '[&_p]:text-[color:var(--metric-success)]',
    '[&_p]:text-[color:var(--metric-warning)]',
  ];

  constructor() {
    this.translate
      .stream('landing.hero.title')
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: (value) => {
          if (value !== 'landing.hero.title') {
            this.ready.set(true);
          }
        },
        error: () => this.ready.set(true),
      });

    if (!this.translate.getCurrentLang()) {
      this.ready.set(true);
    }
  }

  toggleFaq(index: number): void {
    this.openFaq.update((open) => (open === index ? null : index));
  }

  isRouteLink(href: string): boolean {
    return href.startsWith('/');
  }
}
