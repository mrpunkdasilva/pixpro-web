import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { ComponentFixture } from '@angular/core/testing';

import { ButtonComponent } from '@shared/ui';

@Component({
  standalone: true,
  imports: [ButtonComponent],
  template: `<ds-button>Enviar</ds-button>`,
})
class ButtonHostComponent {}

describe('ButtonComponent', () => {
  let fixture: ComponentFixture<ButtonComponent>;
  let component: ButtonComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [ButtonComponent] }).compileComponents();
    fixture = TestBed.createComponent(ButtonComponent);
    component = fixture.componentInstance;
  });

  it('disables the button while loading and shows a spinner', () => {
    fixture.componentRef.setInput('loading', true);
    fixture.detectChanges();

    const button: HTMLButtonElement = fixture.nativeElement.querySelector('button');
    expect(button.disabled).toBe(true);
    expect(button.getAttribute('aria-busy')).toBe('true');
    expect(fixture.nativeElement.querySelector('ds-spinner')).toBeTruthy();
  });

  it('is enabled and spinner-free by default', () => {
    fixture.detectChanges();

    const button: HTMLButtonElement = fixture.nativeElement.querySelector('button');
    expect(button.disabled).toBe(false);
    expect(button.getAttribute('aria-busy')).toBeNull();
    expect(fixture.nativeElement.querySelector('ds-spinner')).toBeFalsy();
  });

  it('respects the disabled input', () => {
    fixture.componentRef.setInput('disabled', true);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('button').disabled).toBe(true);
  });

  it('forwards fullWidth to the computed classes', () => {
    fixture.componentRef.setInput('fullWidth', true);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('button').className).toContain('w-full');
  });

  it('renders the variant classes', () => {
    fixture.componentRef.setInput('variant', 'highlight');
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('button').className).toContain('bg-brand-rose');
    expect(component.variant()).toBe('highlight');
  });
});

describe('ButtonComponent content projection', () => {
  it('projects content into the native button', async () => {
    await TestBed.configureTestingModule({ imports: [ButtonHostComponent] }).compileComponents();
    const hostFixture = TestBed.createComponent(ButtonHostComponent);
    hostFixture.detectChanges();

    expect(hostFixture.nativeElement.querySelector('button').textContent).toContain('Enviar');
  });
});
