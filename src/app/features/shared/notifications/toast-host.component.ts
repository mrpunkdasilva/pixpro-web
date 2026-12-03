import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { ToastComponent } from '@shared/ui';

import { ToastService } from './toast.service';

@Component({
  selector: 'app-toast-host',
  standalone: true,
  imports: [RouterLink, TranslatePipe, ToastComponent],
  template: `
    <div class="pointer-events-none fixed bottom-4 right-4 z-toast flex w-full max-w-sm flex-col gap-2">
      @for (message of toastService.messages(); track message.id) {
        <ds-toast [variant]="message.variant">
          <span>{{ message.messageKey | translate: message.params }}</span>
          @if (message.action; as action) {
            <a
              [routerLink]="action.link"
              class="ml-2 font-semibold underline"
              (click)="toastService.dismiss(message.id)"
            >
              {{ action.labelKey | translate }}
            </a>
          }
        </ds-toast>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ToastHostComponent {
  readonly toastService = inject(ToastService);
}
