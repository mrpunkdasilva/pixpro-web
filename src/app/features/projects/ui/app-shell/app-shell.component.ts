import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { SessionService } from '@core/auth';
import {
  AvatarComponent,
  BadgeComponent,
  ContainerComponent,
  HeaderComponent,
  ImageComponent,
  InlineComponent,
  LinkComponent,
  NavComponent,
} from '@shared/ui';

import { NotificationsService } from '@features/notifications/data';
import { ToastHostComponent } from '@features/shared/notifications';

@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    TranslatePipe,
    HeaderComponent,
    ContainerComponent,
    InlineComponent,
    ImageComponent,
    LinkComponent,
    NavComponent,
    AvatarComponent,
    BadgeComponent,
    ToastHostComponent,
  ],
  templateUrl: './app-shell.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'closeMenu()',
  },
})
export class AppShellComponent {
  readonly session = inject(SessionService);
  readonly notifications = inject(NotificationsService);
  readonly menuOpen = signal(false);

  initials(name: string): string {
    return name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('');
  }

  toggleMenu(): void {
    this.menuOpen.update((open) => !open);
  }

  closeMenu(): void {
    this.menuOpen.set(false);
  }
}
