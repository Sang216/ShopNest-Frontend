import { HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import { createActionGroup, createFeature, createReducer, emptyProps, on, props } from '@ngrx/store';
import { catchError, map, of, switchMap } from 'rxjs';
import { CatalogApi, Product } from './catalog-api';

export const catalogActions = createActionGroup({
  source: 'Catalog',
  events: {
    'Load list': emptyProps(), 'List loaded': props<{ products: Product[] }>(), 'List failed': emptyProps(),
    'Load detail': props<{ id: string }>(), 'Detail loaded': props<{ product: Product }>(),
    'Detail failed': props<{ missing: boolean }>(),
  },
});

interface CatalogState {
  products: Product[];
  listStatus: 'idle' | 'loading' | 'ready' | 'error';
  product: Product | null;
  detailStatus: 'idle' | 'loading' | 'ready' | 'error' | 'missing';
}

const initialState: CatalogState = {
  products: [], listStatus: 'idle', product: null, detailStatus: 'idle',
};

export const catalogFeature = createFeature({
  name: 'catalog',
  reducer: createReducer(initialState,
    on(catalogActions.loadList, state => ({ ...state, listStatus: 'loading' as const })),
    on(catalogActions.listLoaded, (state, { products }) => ({ ...state, products, listStatus: 'ready' as const })),
    on(catalogActions.listFailed, state => ({ ...state, listStatus: 'error' as const })),
    on(catalogActions.loadDetail, state => ({ ...state, product: null, detailStatus: 'loading' as const })),
    on(catalogActions.detailLoaded, (state, { product }) => ({ ...state, product, detailStatus: 'ready' as const })),
    on(catalogActions.detailFailed, (state, { missing }) => ({
      ...state, detailStatus: missing ? 'missing' as const : 'error' as const,
    })),
  ),
});

export const loadList = createEffect((
  actions = inject(Actions),
  api = inject(CatalogApi)) =>
  actions.pipe(ofType(catalogActions.loadList), switchMap(() => api.list().pipe(
    map(products => catalogActions.listLoaded({ products })),
    catchError(() => of(catalogActions.listFailed())),
  ))), { functional: true });

export const loadDetail = createEffect((
  actions = inject(Actions),
  api = inject(CatalogApi)) =>
  actions.pipe(ofType(catalogActions.loadDetail), switchMap(({ id }) => api.get(id).pipe(
    map(product => catalogActions.detailLoaded({ product })),
    catchError((error: HttpErrorResponse) => of(catalogActions.detailFailed({ missing: error.status === 404 }))),
  ))), { functional: true });
