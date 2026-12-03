import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import {
  ImageComponent,
  InlineComponent,
  LanguageSwitcherComponent,
  LinkComponent,
  MainComponent,
  StackComponent,
} from '@shared/ui';

@Component({
  selector: 'app-auth-layout',
  standalone: true,
  imports: [
    TranslatePipe,
    MainComponent,
    StackComponent,
    InlineComponent,
    ImageComponent,
    LinkComponent,
    LanguageSwitcherComponent,
  ],
  templateUrl: './auth-layout.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AuthLayoutComponent {}
