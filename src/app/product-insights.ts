import { DecimalPipe } from '@angular/common';
import { Component, inject, input, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { CatalogApi, Product } from './catalog-api';

@Component({
  selector: 'app-product-insights',
  imports: [DecimalPipe],
  template: `
    @if (product().category?.name) {
      @if (average.isLoading()) { <p role="status">Loading category average…</p> }
      @else if (average.error()) {
        <p role="alert">Couldn’t load the category average.</p>
        <button type="button" (click)="average.reload()">Retry category average</button>
      } @else if (average.value() != null) {
        <p>Category average price: {{ average.value() | number:'1.2-2' }}</p>
      } @else { <p>Category average unavailable.</p> }
    }
    <button type="button" [disabled]="pitch.isLoading()" (click)="requestPitch()">Show product pitch</button>
    @if (pitch.isLoading()) { <p role="status">Loading product pitch…</p> }
    @else if (pitch.error()) { <p role="alert">Couldn’t load the product pitch. Try again.</p> }
    @else if (requestedId() === product().id) { <p>{{ pitch.value()?.message?.trim() || 'Product pitch unavailable.' }}</p> }
  `,
})
export class ProductInsights {
  readonly product = input.required<Product>();
  private readonly api = inject(CatalogApi);
  protected readonly requestedId = signal<string | undefined>(undefined);
  protected readonly average = rxResource({
    params: () => this.product().category?.name || undefined,
    stream: ({ params }) => this.api.categoryAverage(params),
  });
  protected readonly pitch = rxResource({
    params: () => this.requestedId() === this.product().id ? this.requestedId() : undefined,
    stream: ({ params }) => this.api.pitch(params),
  });
  protected requestPitch() {
    if (this.requestedId() === this.product().id) this.pitch.reload();
    else this.requestedId.set(this.product().id);
  }
}
