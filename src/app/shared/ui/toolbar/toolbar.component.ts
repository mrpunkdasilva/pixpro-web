import { ChangeDetectionStrategy, Component } from '@angular/core';

@Component({
  selector: 'ds-toolbar',
  standalone: true,
  templateUrl: './toolbar.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ToolbarComponent {}
