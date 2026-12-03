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
  selector: 'app-not-found',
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
  templateUrl: './not-found.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotFoundComponent {
  private readonly router = inject(Router);

  goHome(): void {
    void this.router.navigateByUrl('/');
  }
}
