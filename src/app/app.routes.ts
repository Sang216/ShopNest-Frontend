import { Routes } from '@angular/router';
import { Cart } from './cart';
import { Catalog } from './catalog';

import { ProductDetail } from './product-detail';

export const routes: Routes = [
  { path: '', pathMatch: 'full', component: Catalog, title: 'Catalog | ShopNest' },
  { path: 'products/:id', component: ProductDetail, title: 'Product | ShopNest' },
  { path: 'cart', component: Cart, title: 'Cart | ShopNest' },
  { path: '**', redirectTo: '' },
];
