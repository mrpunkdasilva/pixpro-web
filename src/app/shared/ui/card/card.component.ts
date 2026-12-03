import { ChangeDetectionStrategy, Component } from '@angular/core';

@Component({
  selector: 'ds-card',
  standalone: true,
  templateUrl: './card.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
})
export class CardComponent {}
