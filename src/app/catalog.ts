import { AddToCart } from './add-to-cart';
import { DecimalPipe } from '@angular/common';
import { Component, inject, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Store } from '@ngrx/store';
import { catalogActions, catalogFeature } from './catalog.store';
import { ProductImage } from './product-image';

@Component({
  selector: 'app-catalog',
  imports: [DecimalPipe, RouterLink, ProductImage, AddToCart],
  template: `
    <h1>Catalog</h1>
    @switch (status()) {
      @case ('loading') { <p role="status">Loading products…</p> }
      @case ('error') {
        <p role="alert">The catalog couldn’t be loaded.</p>
        <button type="button" (click)="load()">Retry</button>
      }
      @case ('ready') {
        @if (products().length) {
          <ul class="grid">
            @for (product of products(); track product.id) {
              <li>
                <app-product-image [url]="product.imageUrl" />
                <p class="category">{{ product.category?.name }}</p>
                <h2><a [routerLink]="['/products', product.id]">{{ product.name }}</a></h2>
                <p>{{ (product.price | number:'1.2-2') ?? 'Price unavailable' }}</p>
                <app-add-to-cart [product]="product" />
              </li>
            }
          </ul>
        } @else { <p>No products are available yet.</p> }
      }
    }
  `,
})
export class Catalog implements OnInit {
  private readonly store = inject(Store);
  protected readonly products = this.store.selectSignal(catalogFeature.selectProducts);
  protected readonly status = this.store.selectSignal(catalogFeature.selectListStatus);

  ngOnInit() { this.load(); }
  protected load() { this.store.dispatch(catalogActions.loadList()); }
}
