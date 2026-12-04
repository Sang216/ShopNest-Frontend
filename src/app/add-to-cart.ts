import { Component, inject, input } from '@angular/core';
import { Store } from '@ngrx/store';
import { Product } from './catalog-api';
import { addProduct } from './cart.store';

@Component({
  selector: 'app-add-to-cart',
  template: `<button type="button" [disabled]="product().price === null"
    [attr.aria-label]="'Add to cart: ' + product().name" (click)="add()">Add to cart</button>`,
})
export class AddToCart {
  readonly product = input.required<Product>();
  private readonly store = inject(Store);
  protected add() { this.store.dispatch(addProduct({ product: this.product() })); }
}
