import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'ds-spacer',
  standalone: true,
  templateUrl: './spacer.component.html',
  styles: [
    `
      :host {
        display: block;
        flex: 1 1 auto;
      }
      :host([size]) {
        flex: 0 0 auto;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SpacerComponent {
  readonly size = input<string | undefined>(undefined);
}
