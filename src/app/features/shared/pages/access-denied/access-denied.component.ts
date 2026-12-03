import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import {
  ButtonComponent,
  CardComponent,
  HeadingComponent,
  MainComponent,
  StackComponent,
  TextComponent,
} from '@shared/ui';

@Component({
  selector: 'app-access-denied',
  standalone: true,
  imports: [
    TranslatePipe,
    MainComponent,
    StackComponent,
    CardComponent,
    HeadingComponent,
    TextComponent,
    ButtonComponent,
  ],
  templateUrl: './access-denied.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccessDeniedComponent {
  private readonly router = inject(Router);

  goDashboard(): void {
    void this.router.navigateByUrl('/dashboard');
  }
}
