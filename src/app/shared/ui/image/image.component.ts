import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { NgClass } from '@angular/common';

export type ImageFit = 'cover' | 'contain';
export type ImageRounded = 'none' | 'sm' | 'md' | 'lg' | 'full';

@Component({
  selector: 'ds-image',
  standalone: true,
  imports: [NgClass],
  templateUrl: './image.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
})
export class ImageComponent {
  readonly src = input.required<string>();
  readonly darkSrc = input<string | undefined>(undefined);
  readonly alt = input('');
  readonly fit = input<ImageFit>('cover');
  readonly rounded = input<ImageRounded>('none');
  readonly loading = input<'lazy' | 'eager'>('lazy');
  readonly decorative = input(false);
  readonly width = input<string | undefined>(undefined);
  readonly height = input<string | undefined>(undefined);

  readonly loaded = signal(false);

  readonly imageClass = computed(() => {
    const fit = this.fit() === 'contain' ? 'object-contain' : 'object-cover';
    const rounded = this.roundedClass();
    return `relative block ${fit} ${rounded}`;
  });

  onLoad(): void {
    this.loaded.set(true);
  }

  readonly altText = computed(() => (this.decorative() ? null : this.alt() || null));
  readonly ariaHidden = computed(() => (this.decorative() ? true : null));

  private roundedClass(): string {
    switch (this.rounded()) {
      case 'sm':
        return 'rounded-sm';
      case 'md':
        return 'rounded-md';
      case 'lg':
        return 'rounded-lg';
      case 'full':
        return 'rounded-full';
      default:
        return 'rounded-none';
    }
  }
}
