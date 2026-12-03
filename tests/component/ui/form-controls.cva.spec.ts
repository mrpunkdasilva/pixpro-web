import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { ComponentFixture } from '@angular/core/testing';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';

import { CheckboxComponent, RadioComponent, SelectComponent, SwitchComponent, TextareaComponent } from '@shared/ui';

@Component({
  standalone: true,
  imports: [ReactiveFormsModule, TextareaComponent],
  template: `<ds-textarea [formControl]="control" label="Bio" />`,
})
class TextareaHostComponent {
  readonly control = new FormControl('primeira linha', { nonNullable: true });
}

@Component({
  standalone: true,
  imports: [ReactiveFormsModule, SelectComponent],
  template: `
    <form [formGroup]="form">
      <ds-select id="account-status" formControlName="value" label="Estado">
        <option value="a">A</option>
        <option value="b">B</option>
      </ds-select>
    </form>
  `,
})
class SelectHostComponent {
  readonly form = new FormGroup({ value: new FormControl('a', { nonNullable: true }) });
}

@Component({
  standalone: true,
  imports: [ReactiveFormsModule, CheckboxComponent],
  template: `<ds-checkbox id="terms" [formControl]="control" label="Aceito os termos" />`,
})
class CheckboxHostComponent {
  readonly control = new FormControl(false, { nonNullable: true });
}

@Component({
  standalone: true,
  imports: [ReactiveFormsModule, RadioComponent],
  template: `
    <ds-radio [formControl]="control" value="x" label="Alternativa X" />
    <ds-radio [formControl]="control" value="y" label="Alternativa Y" />
  `,
})
class RadioHostComponent {
  readonly control = new FormControl('x', { nonNullable: true });
}

@Component({
  standalone: true,
  imports: [ReactiveFormsModule, SwitchComponent],
  template: `<ds-switch [formControl]="control" label="Modo escuro" />`,
})
class SwitchHostComponent {
  readonly control = new FormControl(false, { nonNullable: true });
}

describe('TextareaComponent (CVA)', () => {
  let fixture: ComponentFixture<TextareaHostComponent>;
  let host: TextareaHostComponent;
  let textarea: HTMLTextAreaElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [TextareaHostComponent] }).compileComponents();
    fixture = TestBed.createComponent(TextareaHostComponent);
    host = fixture.componentInstance;
    fixture.detectChanges();
    textarea = fixture.nativeElement.querySelector('textarea');
  });

  it('reflects form-control values into the native textarea', () => {
    host.control.setValue('valor atualizado');
    fixture.detectChanges();

    expect(textarea.value).toBe('valor atualizado');
  });

  it('emits user edits to the form control', () => {
    textarea.value = 'digitado pelo usuário';
    textarea.dispatchEvent(new Event('input'));

    expect(host.control.value).toBe('digitado pelo usuário');
  });

  it('marks the control touched on blur', () => {
    textarea.dispatchEvent(new Event('blur'));

    expect(host.control.touched).toBe(true);
  });

  it('disables the native textarea when the control is disabled', () => {
    host.control.disable();
    fixture.detectChanges();

    expect(textarea.disabled).toBe(true);
  });
});

describe('SelectComponent (CVA)', () => {
  let fixture: ComponentFixture<SelectHostComponent>;
  let host: SelectHostComponent;
  let select: HTMLSelectElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [SelectHostComponent] }).compileComponents();
    fixture = TestBed.createComponent(SelectHostComponent);
    host = fixture.componentInstance;
    fixture.detectChanges();
    select = fixture.nativeElement.querySelector('select');
  });

  it('projects the option elements inside the native select', () => {
    expect(select.querySelectorAll('option')).toHaveLength(2);
    expect(fixture.nativeElement.querySelectorAll('#account-status')).toHaveLength(1);
    expect((fixture.nativeElement.querySelector('label') as HTMLLabelElement).control).toBe(select);
  });

  it('selects the option matching the control value', () => {
    host.form.controls.value.setValue('b');
    fixture.detectChanges();

    expect(select.value).toBe('b');
  });

  it('emits change events to the form control', () => {
    select.value = 'b';
    select.dispatchEvent(new Event('change'));

    expect(host.form.controls.value.value).toBe('b');
  });

  it('disables the native select when the control is disabled', () => {
    host.form.controls.value.disable();
    fixture.detectChanges();

    expect(select.disabled).toBe(true);
  });
});

describe('CheckboxComponent (CVA)', () => {
  let fixture: ComponentFixture<CheckboxHostComponent>;
  let host: CheckboxHostComponent;
  let input: HTMLInputElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [CheckboxHostComponent] }).compileComponents();
    fixture = TestBed.createComponent(CheckboxHostComponent);
    host = fixture.componentInstance;
    fixture.detectChanges();
    input = fixture.nativeElement.querySelector('input[type="checkbox"]');
  });

  it('checks the box from the form control value', () => {
    host.control.setValue(true);
    fixture.detectChanges();

    expect(input.checked).toBe(true);
  });

  it('connects the label to the native checkbox', () => {
    const label: HTMLLabelElement = fixture.nativeElement.querySelector('label');
    expect(fixture.nativeElement.querySelectorAll('#terms')).toHaveLength(1);
    expect(label.control).toBe(input);
    label.click();
    expect(host.control.value).toBe(true);
  });

  it('unchecks the box from the form control value', () => {
    host.control.setValue(true);
    fixture.detectChanges();
    host.control.setValue(false);
    fixture.detectChanges();

    expect(input.checked).toBe(false);
  });

  it('emits user toggles to the form control', () => {
    input.click();
    fixture.detectChanges();

    expect(host.control.value).toBe(true);

    input.click();
    fixture.detectChanges();

    expect(host.control.value).toBe(false);
  });

  it('disables the native checkbox and ignores clicks when disabled', () => {
    host.control.disable();
    fixture.detectChanges();

    expect(input.disabled).toBe(true);

    input.click();
    fixture.detectChanges();

    expect(host.control.value).toBe(false);
  });
});

describe('SelectComponent without a form', () => {
  it('renders validation states and accepts native events', () => {
    const fixture = TestBed.createComponent(SelectComponent);
    fixture.componentRef.setInput('state', 'error');
    fixture.detectChanges();
    const select: HTMLSelectElement = fixture.nativeElement.querySelector('select');
    expect(select.getAttribute('aria-invalid')).toBe('true');
    select.dispatchEvent(new Event('change'));
    select.dispatchEvent(new Event('blur'));

    fixture.componentRef.setInput('state', 'success');
    fixture.detectChanges();
    expect(select.getAttribute('aria-invalid')).toBe('false');
  });
});

describe('RadioComponent (CVA)', () => {
  let fixture: ComponentFixture<RadioHostComponent>;
  let host: RadioHostComponent;
  let inputs: HTMLInputElement[];

  const radios = (): HTMLInputElement[] => Array.from(fixture.nativeElement.querySelectorAll('input[type="radio"]'));

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [RadioHostComponent] }).compileComponents();
    fixture = TestBed.createComponent(RadioHostComponent);
    host = fixture.componentInstance;
    fixture.detectChanges();
    inputs = radios();
  });

  it('checks only the radio matching the control value', () => {
    expect(inputs[0].checked).toBe(true);
    expect(inputs[1].checked).toBe(false);
  });

  it('emits the clicked option value to the form control', () => {
    inputs[1].click();
    fixture.detectChanges();

    expect(host.control.value).toBe('y');
    inputs = radios();
    expect(inputs[0].checked).toBe(false);
    expect(inputs[1].checked).toBe(true);
  });

  it('syncs both radios when the control value is pushed in', () => {
    host.control.setValue('y');
    fixture.detectChanges();

    inputs = radios();
    expect(inputs[0].checked).toBe(false);
    expect(inputs[1].checked).toBe(true);
  });
});

describe('SwitchComponent (CVA)', () => {
  let fixture: ComponentFixture<SwitchHostComponent>;
  let host: SwitchHostComponent;
  let button: HTMLButtonElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [SwitchHostComponent] }).compileComponents();
    fixture = TestBed.createComponent(SwitchHostComponent);
    host = fixture.componentInstance;
    fixture.detectChanges();
    button = fixture.nativeElement.querySelector('button[role="switch"]');
  });

  it('flips the boolean on click', () => {
    button.click();
    fixture.detectChanges();

    expect(host.control.value).toBe(true);
    expect(button.getAttribute('aria-checked')).toBe('true');
  });

  it('renders checked when the control value is pushed in', () => {
    host.control.setValue(true);
    fixture.detectChanges();

    expect(button.getAttribute('aria-checked')).toBe('true');

    host.control.setValue(false);
    fixture.detectChanges();

    expect(button.getAttribute('aria-checked')).toBe('false');
  });

  it('ignores clicks while disabled', () => {
    host.control.disable();
    fixture.detectChanges();

    expect(button.disabled).toBe(true);

    button.click();
    fixture.detectChanges();

    expect(host.control.value).toBe(false);
    expect(button.getAttribute('aria-checked')).toBe('false');
  });
});
