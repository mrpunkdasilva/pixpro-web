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

export type TextAs = 'p' | 'span' | 'small' | 'strong' | 'em';
export type TextTone = 'default' | 'muted' | 'secondary' | 'inverse';
export type TextSize = '' | 'body' | 'small' | 'caption';

@Component({
  selector: 'ds-text',
  standalone: true,
  templateUrl: './text.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.block]': "tag() === 'p'",
  },
})
export class TextComponent implements AfterContentInit {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private rendered: HTMLElement | null = null;
  private ready = false;

  readonly tag = input<TextAs>('p');
  readonly tone = input<TextTone>('default');
  readonly size = input<TextSize>('');

  readonly textClass = computed(() => {
    const size = this.size();
    const tone = this.tone();
    return [this.sizeClass(size), this.toneClass(tone)].filter(Boolean).join(' ');
  });

  constructor() {
    effect(() => {
      const tag = this.tag();
      const className = this.textClass();

      if (this.ready) {
        this.rendered = renderDynamicElement(this.host.nativeElement, tag, className, this.rendered);
      }
    });
  }

  ngAfterContentInit(): void {
    this.ready = true;
    this.rendered = renderDynamicElement(this.host.nativeElement, this.tag(), this.textClass(), null);
  }

  private sizeClass(size: TextSize): string {
    switch (size) {
      case 'body':
        return 'text-body';
      case 'small':
        return 'text-small';
      case 'caption':
        return 'text-caption';
      default:
        return '';
    }
  }

  private toneClass(tone: TextTone): string {
    switch (tone) {
      case 'muted':
        return 'text-text-muted';
      case 'secondary':
        return 'text-text-secondary';
      case 'inverse':
        return 'text-text-inverse';
      default:
        return 'text-text';
    }
  }
}
