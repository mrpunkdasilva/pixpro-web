import { Directive, ElementRef, Input, inject } from '@angular/core';
import type { OnChanges } from '@angular/core';

import type { CloudinaryTransform } from '@core/media';
import { cloudinarySrcSet, ImageCacheService } from '@core/media';

@Directive({
  selector: 'img[dsOptimizedImage]',
  standalone: true,
})
export class OptimizedImageDirective implements OnChanges {
  private readonly element = inject(ElementRef) as ElementRef<HTMLImageElement>;
  private readonly cache = inject(ImageCacheService);

  @Input({ required: true, alias: 'dsOptimizedImage' }) src!: string;
  @Input() dsWidth?: number;
  @Input() dsWidths: number[] = [320, 640, 960, 1280, 1600];
  @Input() dsSizes = '100vw';
  @Input() dsPriority = false;
  @Input() dsTransform: CloudinaryTransform = {};

  ngOnChanges(): void {
    this.apply();
  }

  private apply(): void {
    const image = this.element.nativeElement;

    if (!this.src) {
      image.removeAttribute('src');
      image.removeAttribute('srcset');
      image.removeAttribute('sizes');
      return;
    }

    image.decoding = 'async';
    image.loading = this.dsPriority ? 'eager' : 'lazy';
    image.setAttribute('fetchpriority', this.dsPriority ? 'high' : 'auto');

    const resolved = this.cache.resolve(this.src, {
      width: this.dsWidth,
      transform: this.dsTransform,
    });
    image.src = resolved;

    const srcset = resolved.startsWith('blob:')
      ? undefined
      : cloudinarySrcSet(this.src, this.dsWidths, this.dsTransform);

    if (srcset) {
      image.srcset = srcset;
      image.sizes = this.dsSizes;
    } else {
      image.removeAttribute('srcset');
      image.removeAttribute('sizes');
    }
  }
}
