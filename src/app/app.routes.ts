import { Routes } from '@angular/router';
import { Cart } from './cart';
import { Catalog } from './catalog';

export const routes: Routes = [
  { path: '', pathMatch: 'full', component: Catalog, title: 'Catalog | ShopNest' },
  { path: 'cart', component: Cart, title: 'Cart | ShopNest' },
  { path: '**', redirectTo: '' },
];
