import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { NgClass } from '@angular/common';
import { TranslatePipe } from '@ngx-translate/core';

import { LanguageService } from '../../../core/i18n';

@Component({
  selector: 'ds-language-switcher',
  standalone: true,
  imports: [NgClass, TranslatePipe],
  templateUrl: './language-switcher.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LanguageSwitcherComponent {
  readonly languageService = inject(LanguageService);
  readonly label = input<string>('common.language');
}
