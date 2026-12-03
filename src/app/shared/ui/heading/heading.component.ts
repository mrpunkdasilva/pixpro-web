import {
  type AfterContentInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
} from '@angular/core';

import { renderDynamicElement } from '../dynamic-element';

export type HeadingLevel = 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6';

@Component({
  selector: 'ds-heading',
  standalone: true,
  templateUrl: './heading.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
})
export class HeadingComponent implements AfterContentInit {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private rendered: HTMLElement | null = null;
  private ready = false;

  readonly level = input<HeadingLevel>('h1');
  readonly size = input<HeadingLevel | ''>('');

  readonly headingClass = computed(() => {
    const size = this.size() || this.level();
    return `text-text ${this.getSizeClass(size)}`;
  });

  constructor() {
    effect(() => {
      const level = this.level();
      const className = this.headingClass();

      if (this.ready) {
        this.rendered = renderDynamicElement(this.host.nativeElement, level, className, this.rendered);
      }
    });
  }

  ngAfterContentInit(): void {
    this.ready = true;
    this.rendered = renderDynamicElement(this.host.nativeElement, this.level(), this.headingClass(), null);
  }

  private getSizeClass(size: HeadingLevel): string {
    switch (size) {
      case 'h2':
        return 'text-h2';
      case 'h3':
        return 'text-h3';
      case 'h4':
        return 'text-h4';
      case 'h5':
        return 'text-h5';
      case 'h6':
        return 'text-h6';
      default:
        return 'text-h1';
    }
  }
}
