import { HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import { createActionGroup, createFeature, createReducer, emptyProps, on, props } from '@ngrx/store';
import { catchError, EMPTY, map, of, switchMap, timer } from 'rxjs';
import { CatalogApi, PageInfo, Product, SearchCriteria } from './catalog-api';

export const catalogActions = createActionGroup({
  source: 'Catalog',
  events: {
    'Search': props<{ criteria: SearchCriteria; page: number; submitted: boolean; debounce: boolean }>(),
    'Pause search': emptyProps(),
    'Load list': emptyProps(), 'List loaded': props<{ products: Product[]; page?: PageInfo }>(), 'List failed': emptyProps(),
    'Load detail': props<{ id: string }>(), 'Detail loaded': props<{ product: Product }>(),
    'Detail failed': props<{ missing: boolean }>(),
  },
});

interface CatalogState {
  products: Product[];
  page: PageInfo | null;
  listStatus: 'idle' | 'loading' | 'ready' | 'error';
  product: Product | null;
  detailStatus: 'idle' | 'loading' | 'ready' | 'error' | 'missing';
}

const initialState: CatalogState = {
  products: [], page: null, listStatus: 'idle', product: null, detailStatus: 'idle',
};

export const catalogFeature = createFeature({
  name: 'catalog',
  reducer: createReducer(initialState,
    on(catalogActions.pauseSearch, state => ({ ...state, page: null, listStatus: 'idle' as const })),
    on(catalogActions.loadList, catalogActions.search, state => ({ ...state, page: null, listStatus: 'loading' as const })),
    on(catalogActions.listLoaded, (state, { products, page }) => ({ ...state, products, page: page ?? null, listStatus: 'ready' as const })),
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
  actions.pipe(
    ofType(catalogActions.loadList, catalogActions.search, catalogActions.pauseSearch),
    switchMap(action => {
      if (action.type === catalogActions.pauseSearch.type) return EMPTY;
      const result = action.type === catalogActions.loadList.type
        ? api.list().pipe(map(products => catalogActions.listLoaded({ products })))
        : (action.debounce ? timer(300) : of(0)).pipe(
            switchMap(() => api.search(action.criteria, action.page, action.submitted)),
            map(({ content, page }) => catalogActions.listLoaded({ products: content, page })),
          );
      return result.pipe(catchError(() => of(catalogActions.listFailed())));
    }),
  ), { functional: true });

export const loadDetail = createEffect((
  actions = inject(Actions),
  api = inject(CatalogApi)) =>
  actions.pipe(ofType(catalogActions.loadDetail), switchMap(({ id }) => api.get(id).pipe(
    map(product => catalogActions.detailLoaded({ product })),
    catchError((error: HttpErrorResponse) => of(catalogActions.detailFailed({ missing: error.status === 404 }))),
  ))), { functional: true });
