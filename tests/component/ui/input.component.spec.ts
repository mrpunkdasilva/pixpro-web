import { Component } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';

import { InputComponent } from '@shared/ui';

@Component({
  standalone: true,
  imports: [ReactiveFormsModule, InputComponent],
  template: `<ds-input id="profile-field" label="Name" [formControl]="control" />`,
})
class HostComponent {
  readonly control = new FormControl('', { nonNullable: true });
}

@Component({
  standalone: true,
  imports: [ReactiveFormsModule, InputComponent],
  template: `<ds-input type="password" [formControl]="control" />`,
})
class PasswordHostComponent {
  readonly control = new FormControl('secret', { nonNullable: true });
}

describe('InputComponent (CVA)', () => {
  let fixture: ComponentFixture<HostComponent>;
  let host: HostComponent;
  let input: HTMLInputElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [HostComponent] }).compileComponents();
    fixture = TestBed.createComponent(HostComponent);
    host = fixture.componentInstance;
    fixture.detectChanges();
    input = fixture.nativeElement.querySelector('input');
  });

  it('reflects form-control values into the native input', () => {
    host.control.setValue('hello');
    fixture.detectChanges();

    expect(input.value).toBe('hello');
  });

  it('emits user edits to the form control', () => {
    input.value = 'typed';
    input.dispatchEvent(new Event('input'));

    expect(host.control.value).toBe('typed');
  });

  it('marks the control touched on blur', () => {
    input.dispatchEvent(new Event('blur'));

    expect(host.control.touched).toBe(true);
  });

  it('keeps the ID and label on the native input', () => {
    expect(fixture.nativeElement.querySelectorAll('#profile-field')).toHaveLength(1);
    expect((fixture.nativeElement.querySelector('label') as HTMLLabelElement).control).toBe(input);
  });

  it('disables the native input when the control is disabled', () => {
    host.control.disable();
    fixture.detectChanges();

    expect(input.disabled).toBe(true);
  });
});

describe('InputComponent without a form', () => {
  it('supports native typing, blur and validation states', () => {
    const fixture = TestBed.createComponent(InputComponent);
    fixture.componentRef.setInput('state', 'error');
    fixture.detectChanges();
    const input: HTMLInputElement = fixture.nativeElement.querySelector('input');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    input.value = 'value';
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('blur'));
    expect(fixture.componentInstance.innerValue()).toBe('value');

    fixture.componentRef.setInput('state', 'success');
    fixture.detectChanges();
    expect(input.getAttribute('aria-invalid')).toBe('false');
  });
});

describe('InputComponent password reveal', () => {
  let passwordFixture: ComponentFixture<PasswordHostComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [PasswordHostComponent] }).compileComponents();
    passwordFixture = TestBed.createComponent(PasswordHostComponent);
    passwordFixture.detectChanges();
  });

  it('toggles visibility for password inputs', () => {
    const toggle: HTMLButtonElement = passwordFixture.nativeElement.querySelector('button');
    expect(passwordFixture.nativeElement.querySelector('input').type).toBe('password');

    toggle.click();
    passwordFixture.detectChanges();

    expect(passwordFixture.nativeElement.querySelector('input').type).toBe('text');

    passwordFixture.nativeElement.querySelector('button').click();
    passwordFixture.detectChanges();

    expect(passwordFixture.nativeElement.querySelector('input').type).toBe('password');
  });
});
