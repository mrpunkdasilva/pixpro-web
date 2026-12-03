import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'ds-toolbar-item',
  standalone: true,
  templateUrl: './toolbar-item.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ToolbarItemComponent {
  readonly active = input<boolean>(false);
  readonly label = input<string | undefined>(undefined);
  readonly disabled = input<boolean>(false);
}
