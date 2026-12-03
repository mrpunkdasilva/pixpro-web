import { ChangeDetectionStrategy, Component } from '@angular/core';

@Component({
  selector: 'ds-breadcrumbs',
  standalone: true,
  templateUrl: './breadcrumbs.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BreadcrumbsComponent {}
