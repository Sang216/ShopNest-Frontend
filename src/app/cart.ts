import { DecimalPipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Store } from '@ngrx/store';
import { selectLines, selectSubtotal } from './cart.store';

@Component({
  selector: 'app-cart',
  imports: [RouterLink, DecimalPipe],
  template: `
    <h1>Cart</h1>
    @if (lines().length) {
      <ul class="cart-lines">
        @for (line of lines(); track line.id) {
          <li>
            <div><h2><a [routerLink]="['/products', line.id]">{{ line.name }}</a></h2>
              <span>Quantity {{ line.quantity }} · {{ line.unitCents / 100 | number:'1.2-2' }} each</span>
            </div>
            <strong>Line total {{ line.totalCents / 100 | number:'1.2-2' }}</strong>
          </li>
        }
      </ul>
      <p><strong>Subtotal {{ subtotal() / 100 | number:'1.2-2' }}</strong></p>
    } @else { <p class="intro">Your cart is empty.</p> }
    <a class="return" routerLink="/">Browse catalog</a>
  `,
  styles: [`
    .cart-lines { list-style: none; padding: 0; }
    li { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap;
      gap: .5rem 2rem; padding: 1rem 0; border-bottom: 1px solid #c7cbbd; overflow-wrap: anywhere; }
  `],
})
export class Cart {
  private readonly store = inject(Store);
  protected readonly lines = this.store.selectSignal(selectLines);
  protected readonly subtotal = this.store.selectSignal(selectSubtotal);
}
