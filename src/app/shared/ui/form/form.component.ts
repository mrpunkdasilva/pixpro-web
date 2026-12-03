import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';

/**
 * Wrapper semântico de <form>. Usa o FormGroupDirective do Angular no próprio host:
 * `<ds-form [formGroup]="form" (ngSubmit)="submit()">`. O formGroup é resolvido via
 * DI do elemento host, então formControlName projetado funciona normalmente.
 */
@Component({
  selector: 'ds-form',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './form.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FormComponent {
  readonly id = input<string | undefined>(undefined);
  readonly autocomplete = input<string | undefined>(undefined);
  readonly ariaLabel = input<string | undefined>(undefined);
}
