import { inject } from '@angular/core';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import { createAction, createFeature, createReducer, createSelector, on, props, Store } from '@ngrx/store';
import { tap, withLatestFrom } from 'rxjs';
import { Product } from './catalog-api';

interface CartItem {
  name: string;
  unitCents: number;
  quantity: number;
}
type CartItems = Record<string, CartItem>;
export const cartKey = 'shopnest.cart.v1';
export const addProduct = createAction('[Cart] Add product', props<{ product: Product }>());
export const setQuantity = createAction('[Cart] Set quantity', props<{ id: string; quantity: number }>());
export const removeItem = createAction('[Cart] Remove item', props<{ id: string }>());

export function validQuantity(quantity: number, unitCents: number) {
  return Number.isSafeInteger(quantity) && quantity > 0 && Number.isSafeInteger(unitCents * quantity);
}

const restoreCart = createAction('[Cart] Restore', props<{ items: CartItems }>());
const initialState: { items: CartItems } = { items: {} };

export const cartFeature = createFeature({
  name: 'cart',
  reducer: createReducer(initialState,
    on(restoreCart, (_, { items }) => ({ items })),
    on(setQuantity, (state, { id, quantity }) => {
      const item = state.items[id];
      if (!item || !validQuantity(quantity, item.unitCents)) return state;
      return { items: { ...state.items, [id]: { ...item, quantity } } };
    }),
    on(removeItem, (state, { id }) => {
      const items = { ...state.items };
      delete items[id];
      return { items };
    }),
    on(addProduct, (state, { product }) => {
      if (product.price === null) return state;
      const unitCents = Math.round(product.price * 100);
      const quantity = (state.items[product.id]?.quantity ?? 0) + 1;
      if (!validQuantity(quantity, unitCents)) return state;
      const item = { name: product.name, unitCents, quantity };
      return { items: { ...state.items, [product.id]: item } };
    }),
  ),
});

export const selectLines = createSelector(cartFeature.selectItems, items =>
  Object.entries(items).map(([id, item]) => ({
    id, ...item, totalCents: item.unitCents * item.quantity,
  })),
);
export const selectCount = createSelector(selectLines, lines =>
  lines.reduce((count, line) => count + line.quantity, 0));
export const selectSubtotal = createSelector(selectLines, lines =>
  lines.reduce((total, line) => total + line.totalCents, 0));

function readItems(): CartItems {
  const items: CartItems = {};
  try {
    const saved = JSON.parse(localStorage.getItem(cartKey) ?? '{}');
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return items;
    for (const [id, value] of Object.entries(saved)) {
      if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id)) continue;
      const item = value as Partial<CartItem> | null;
      if (!item || typeof item.name !== 'string' ||
          typeof item.quantity !== 'number' || item.quantity < 1 || !Number.isSafeInteger(item.quantity) ||
          typeof item.unitCents !== 'number' || !Number.isSafeInteger(item.unitCents) ||
          !Number.isSafeInteger(item.quantity * item.unitCents)) continue;
      items[id] = { name: item.name, quantity: item.quantity, unitCents: item.unitCents };
    }
  } catch {
    // Storage access and JSON parsing can both fail.
  }
  return items;
}

export function initializeCart() {
  inject(Store).dispatch(restoreCart({ items: readItems() }));
}

export const persistCart = createEffect((actions = inject(Actions), store = inject(Store)) =>
  actions.pipe(ofType(addProduct, setQuantity, removeItem), withLatestFrom(store.select(cartFeature.selectItems)),
    tap(([, items]) => {
      try { localStorage.setItem(cartKey, JSON.stringify(items)); }
      catch { /* The in-memory cart still works when storage is full or blocked. */ }
    }),
  ), { functional: true, dispatch: false });
