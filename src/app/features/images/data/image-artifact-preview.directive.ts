import { Directive, computed, effect, inject, input, signal } from '@angular/core';
import { ImagesService } from './images.service';
import type { ImageArtifactKind } from './images.service';

@Directive({
  selector: 'img[appImageArtifactId]',
  exportAs: 'imageArtifactPreview',
})
export class ImageArtifactPreviewDirective {
  private readonly images = inject(ImagesService);
  readonly imageArtifactId = input.required<string>({ alias: 'appImageArtifactId' });
  readonly imageArtifactSource = input.required<string>();
  readonly imageArtifactKind = input.required<ImageArtifactKind>();
  private readonly objectUrl = signal('');
  readonly failed = signal(false);
  readonly url = computed(() => {
    const source = this.imageArtifactSource();
    return source.startsWith('file:') ? this.objectUrl() : source;
  });

  constructor() {
    effect((onCleanup) => {
      this.objectUrl.set('');
      this.failed.set(false);
      if (!this.imageArtifactSource().startsWith('file:')) return;

      let url: string | undefined;
      const request = this.images.artifact(this.imageArtifactId(), this.imageArtifactKind()).subscribe({
        next: (blob) => {
          url = URL.createObjectURL(blob);
          this.objectUrl.set(url);
        },
        error: () => this.failed.set(true),
      });
      onCleanup(() => {
        request.unsubscribe();
        if (url) URL.revokeObjectURL(url);
      });
    });
  }
}
