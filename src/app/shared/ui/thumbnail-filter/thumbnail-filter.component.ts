import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { NgClass } from '@angular/common';

@Component({
  selector: 'ds-thumbnail-filter',
  standalone: true,
  imports: [NgClass],
  templateUrl: './thumbnail-filter.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ThumbnailFilterComponent {
  readonly selected = input<boolean>(false);
  readonly label = input<string>('');
  readonly imageSrc = input<string>('');
  readonly alt = input<string>('');
}
