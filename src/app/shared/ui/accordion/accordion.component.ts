import { ChangeDetectionStrategy, Component } from '@angular/core';

@Component({
  selector: 'ds-accordion',
  standalone: true,
  templateUrl: './accordion.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccordionComponent {}
