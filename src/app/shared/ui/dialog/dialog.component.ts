import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'ds-dialog',
  standalone: true,
  templateUrl: './dialog.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DialogComponent {
  readonly open = input<boolean>(false);
  readonly ariaLabelledby = input<string | undefined>(undefined);
}
