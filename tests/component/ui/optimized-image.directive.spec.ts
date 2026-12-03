import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { ComponentFixture } from '@angular/core/testing';

import { OptimizedImageDirective } from '@shared/ui';

const IMAGE_URL = 'https://res.cloudinary.com/demo/image/upload/v1/pixpro/sample.jpg';
const OPTIMIZED_640 = 'https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,c_limit,w_640/v1/pixpro/sample.jpg';

@Component({
  standalone: true,
  imports: [OptimizedImageDirective],
  template: `
    <img
      alt=""
      [dsOptimizedImage]="src"
      [dsWidth]="width"
      [dsWidths]="widths"
      [dsSizes]="sizes"
      [dsPriority]="priority"
    />
  `,
})
class OptimizedImageHostComponent {
  src = IMAGE_URL;
  width = 640;
  widths = [320, 640, 1280];
  sizes = '50vw';
  priority = false;
}

describe('OptimizedImageDirective', () => {
  let fixture: ComponentFixture<OptimizedImageHostComponent>;
  let image: HTMLImageElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [OptimizedImageHostComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(OptimizedImageHostComponent);
    fixture.detectChanges();
    image = fixture.nativeElement.querySelector('img') as HTMLImageElement;
  });

  it('sets optimized src, responsive srcset and lazy loading by default', () => {
    expect(image.getAttribute('src')).toBe(OPTIMIZED_640);
    expect(image.getAttribute('srcset')).toContain('w_320');
    expect(image.getAttribute('srcset')).toContain('w_1280');
    expect(image.getAttribute('sizes')).toBe('50vw');
    expect(image.loading).toBe('lazy');
    expect(image.getAttribute('fetchpriority')).toBe('auto');
  });

  it('prioritizes above-the-fold images', () => {
    fixture.componentInstance.priority = true;
    fixture.detectChanges();

    expect(image.loading).toBe('eager');
    expect(image.getAttribute('fetchpriority')).toBe('high');
  });

  it('leaves non-Cloudinary sources without a srcset', () => {
    fixture.componentInstance.src = 'https://example.com/photo.jpg';
    fixture.detectChanges();

    expect(image.getAttribute('src')).toBe('https://example.com/photo.jpg');
    expect(image.hasAttribute('srcset')).toBe(false);
    expect(image.hasAttribute('sizes')).toBe(false);
  });

  it('clears attributes for empty sources', () => {
    fixture.componentInstance.src = '';
    fixture.detectChanges();

    expect(image.hasAttribute('src')).toBe(false);
    expect(image.hasAttribute('srcset')).toBe(false);
    expect(image.hasAttribute('sizes')).toBe(false);
  });
});
