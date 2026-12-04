import { DecimalPipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Store } from '@ngrx/store';
import { removeItem, selectLines, selectSubtotal, setQuantity, validQuantity } from './cart.store';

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
              <span>{{ line.unitCents / 100 | number:'1.2-2' }} each</span>
            </div>
            <div>
              <label>Quantity
                <input #field type="number" min="1" step="1" required [value]="line.quantity"
                  [attr.aria-label]="'Quantity for ' + line.name"
                  (change)="update(line, field)" (keydown.enter)="field.blur()" />
              </label>
              <button type="button" [attr.aria-label]="'Remove ' + line.name"
                (click)="remove(line.id)">Remove</button>
              @if (invalidLine() === line.id) {
                <p role="alert">Enter a positive whole number within range. Quantity is still {{ line.quantity }}.</p>
              }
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
    input { width: 5rem; padding: .45rem; font: inherit; margin-inline: .3rem .8rem; }
    .cart-lines { list-style: none; padding: 0; }
    li { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap;
      gap: .5rem 2rem; padding: 1rem 0; border-bottom: 1px solid #c7cbbd; overflow-wrap: anywhere; }
  `],
})
export class Cart {
  private readonly store = inject(Store);
  protected readonly lines = this.store.selectSignal(selectLines);
  protected readonly subtotal = this.store.selectSignal(selectSubtotal);
  protected readonly invalidLine = signal<string | null>(null);

  protected update(line: { id: string; quantity: number; unitCents: number }, field: HTMLInputElement) {
    const quantity = field.valueAsNumber;
    if (!validQuantity(quantity, line.unitCents)) {
      field.value = String(line.quantity);
      this.invalidLine.set(line.id);
      return;
    }
    this.invalidLine.set(null);
    this.store.dispatch(setQuantity({ id: line.id, quantity }));
  }

  protected remove(id: string) {
    this.invalidLine.set(null);
    this.store.dispatch(removeItem({ id }));
  }
}
