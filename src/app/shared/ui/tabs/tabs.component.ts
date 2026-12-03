import { ChangeDetectionStrategy, Component } from '@angular/core';

@Component({
  selector: 'ds-tabs',
  standalone: true,
  templateUrl: './tabs.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TabsComponent {}
