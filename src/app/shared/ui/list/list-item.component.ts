import { ChangeDetectionStrategy, Component } from '@angular/core';

@Component({
  selector: 'ds-list-item',
  standalone: true,
  templateUrl: './list-item.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
})
export class ListItemComponent {}
