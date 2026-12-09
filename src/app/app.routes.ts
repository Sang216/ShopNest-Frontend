import { StorefrontGuard } from './auth';
import { AuthForm } from './auth-form';
import { Routes } from '@angular/router';
import { Cart } from './cart';
import { Catalog } from './catalog';

import { ProductDetail } from './product-detail';

export const routes: Routes = [
  { path: '', pathMatch: 'full', component: Catalog, canActivate: [StorefrontGuard], title: 'Catalog | ShopNest' },
  { path: 'products/:id', component: ProductDetail, canActivate: [StorefrontGuard], title: 'Product | ShopNest' },
  { path: 'manage', canActivate: [StorefrontGuard], loadComponent: () => import('./catalog-management').then(m => m.CatalogManagement), title: 'Manage catalog | ShopNest' },
  { path: 'cart', component: Cart, canActivate: [StorefrontGuard], title: 'Cart | ShopNest' },
  { path: 'signup', component: AuthForm, data: { signup: true }, title: 'Create account | ShopNest' },
  { path: 'signin/complete', component: AuthForm, data: { exchange: true }, title: 'Complete sign in | ShopNest' },
  { path: 'signin', component: AuthForm, title: 'Sign in | ShopNest' },
  { path: '**', redirectTo: '' },
];
