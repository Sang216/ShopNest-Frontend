import { Component } from '@angular/core';

@Component({
  selector: 'app-catalog',
  template: `
    <h1>Catalog</h1>
    <p class="intro">Sample products for this storefront preview.</p>
    <ul class="grid">
      @for (product of products; track product.name) {
        <li>
          <div class="swatch" [style.background]="product.color" aria-hidden="true">
            <span class="object" [class]="product.shape"></span>
          </div>
          <p class="category">{{ product.category }}</p>
          <h2>{{ product.name }}</h2>
        </li>
      }
    </ul>
  `,
})
export class Catalog {
  protected readonly products = [
    { name: 'Stoneware mug', category: 'Kitchen', color: '#e9d6c6', shape: 'mug' },
    { name: 'Linen notebook', category: 'Stationery', color: '#d8dfcf', shape: 'book' },
    { name: 'Bud vase', category: 'Home', color: '#e7dccc', shape: 'vase' },
  ];
}
