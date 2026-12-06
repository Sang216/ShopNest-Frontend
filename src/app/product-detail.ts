import { ProductInsights } from './product-insights';
import { AddToCart } from './add-to-cart';
import { DecimalPipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Store } from '@ngrx/store';
import { catalogActions, catalogFeature } from './catalog.store';
import { ProductImage } from './product-image';

@Component({
  selector: 'app-product-detail',
  imports: [DecimalPipe, RouterLink, ProductImage, AddToCart, ProductInsights],
  template: `
    <a class="return" routerLink="/">Back to catalog</a>
    @switch (status()) {
      @case ('loading') { <p role="status">Loading product…</p> }
      @case ('missing') { <h1>Product not found</h1> }
      @case ('error') {
        <p role="alert">The product couldn’t be loaded.</p>
        <button type="button" (click)="load()">Retry</button>
      }
      @case ('ready') {
        @if (product(); as item) {
          <article class="detail">
            <app-product-image [url]="item.imageUrl" />
            <div>
              <p class="category">{{ item.category?.name }}</p>
              <h1>{{ item.name }}</h1>
              <p>{{ (item.price | number:'1.2-2') ?? 'Price unavailable' }}</p>
              <p>{{ item.description }}</p>
              <app-add-to-cart [product]="item" />
              <app-product-insights [product]="item" />
            </div>
          </article>
        }
      }
    }
  `,
})
export class ProductDetail {
  private readonly store = inject(Store);
  private readonly route = inject(ActivatedRoute);
  protected readonly status = this.store.selectSignal(catalogFeature.selectDetailStatus);
  protected readonly product = this.store.selectSignal(catalogFeature.selectProduct);

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed()).subscribe(() => this.load());
  }

  protected load() {
    const id = this.route.snapshot.paramMap.get('id');
    if (id) this.store.dispatch(catalogActions.loadDetail({ id }));
  }
}
