import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { NgClass } from '@angular/common';

@Component({
  selector: 'ds-section',
  standalone: true,
  imports: [NgClass],
  templateUrl: './section.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
})
export class SectionComponent {
  /** Aplica a classe base .section (padding vertical padrão do DS). */
  readonly pad = input(true);

  readonly sectionClass = computed(() => (this.pad() ? 'section' : null));
}
