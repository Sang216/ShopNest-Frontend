import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-cart',
  imports: [RouterLink],
  template: `
    <h1>Cart</h1>
    <p class="intro">Your cart is empty.</p>
    <a class="return" routerLink="/">Browse catalog</a>
  `,
})
export class Cart {}
