import { Component, input, signal } from '@angular/core';

@Component({
  selector: 'app-product-image',
  template: `
    @if (url(); as src) {
      @if (failedUrl() !== src) {
        <img [src]="src" alt="" (error)="failedUrl.set(src)" />
      } @else { <span>Image unavailable</span> }
    } @else { <span>Image unavailable</span> }
  `,
  styles: [`
    :host { display: grid; place-items: center; aspect-ratio: 4 / 3; background: #e9e6dc; }
    img { width: 100%; height: 100%; min-height: 0; object-fit: contain; }
  `],
})
export class ProductImage {
  readonly url = input.required<string | null>();
  protected readonly failedUrl = signal<string | null>(null);
}
