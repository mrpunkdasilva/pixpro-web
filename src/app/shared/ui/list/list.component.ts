import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'ds-list',
  standalone: true,
  templateUrl: './list.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
})
export class ListComponent {
  readonly ordered = input(false);
}
