import { HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import { createActionGroup, createFeature, createReducer, emptyProps, on, props, Store } from '@ngrx/store';
import { catchError, EMPTY, forkJoin, map, of, switchMap, timer } from 'rxjs';
import { CatalogApi, MeaningHit, PageInfo, Product, SearchCriteria } from './catalog-api';

export const catalogActions = createActionGroup({
  source: 'Catalog',
  events: {
    'Catalog changed': emptyProps(),
    'Search meaning': props<{ query: string }>(),
    'Meaning loaded': props<{ hits: MeaningHit[]; catalog?: Product[] }>(),
    'Search': props<{ criteria: SearchCriteria; page: number; submitted: boolean; debounce: boolean }>(),
    'Pause search': emptyProps(),
    'Load list': emptyProps(), 'List loaded': props<{ products: Product[]; page?: PageInfo }>(), 'List failed': emptyProps(),
    'Load detail': props<{ id: string }>(), 'Detail loaded': props<{ product: Product }>(),
    'Detail failed': props<{ missing: boolean }>(),
  },
});

interface CatalogState {
  hits: MeaningHit[];
  nameIndex: Record<string, Product | null> | null;
  products: Product[];
  page: PageInfo | null;
  listStatus: 'idle' | 'loading' | 'ready' | 'error';
  product: Product | null;
  detailStatus: 'idle' | 'loading' | 'ready' | 'error' | 'missing';
}

const initialState: CatalogState = {
  hits: [], nameIndex: null, products: [], page: null, listStatus: 'idle', product: null, detailStatus: 'idle',
};

function indexNames(products: Product[]) {
  const index: Record<string, Product | null> = Object.create(null);
  for (const product of products) {
    const { name, id } = product;
    index[name] = Object.prototype.hasOwnProperty.call(index, name) && index[name]?.id !== id ? null : product;
  }
  return index;
}

export const catalogFeature = createFeature({
  name: 'catalog',
  reducer: createReducer(initialState,
    on(catalogActions.catalogChanged, () => initialState),
    on(catalogActions.pauseSearch, state => ({ ...state, page: null, listStatus: 'idle' as const })),
    on(catalogActions.searchMeaning, catalogActions.loadList, catalogActions.search, state => ({ ...state, page: null, listStatus: 'loading' as const })),
    on(catalogActions.listLoaded, (state, { products, page }) => ({
      ...state, products, page: page ?? null, listStatus: 'ready' as const,
      nameIndex: page ? state.nameIndex : indexNames(products),
    })),
    on(catalogActions.meaningLoaded, (state, { hits, catalog }) => ({ ...state, hits, nameIndex: catalog ? indexNames(catalog) : state.nameIndex, listStatus: 'ready' as const })),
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
  api = inject(CatalogApi),
  index = inject(Store).selectSignal(catalogFeature.selectNameIndex)) =>
  actions.pipe(
    ofType(catalogActions.loadList, catalogActions.search, catalogActions.searchMeaning, catalogActions.pauseSearch),
    switchMap(action => {
      if (action.type === catalogActions.pauseSearch.type) return EMPTY;
      if (action.type === catalogActions.searchMeaning.type) {
        const catalog = index() === null ? api.list().pipe(catchError(() => of(undefined))) : of(undefined);
        return forkJoin({ hits: api.meaning(action.query), catalog }).pipe(
          map(result => catalogActions.meaningLoaded(result)),
          catchError(() => of(catalogActions.listFailed())),
        );
      }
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
  actions.pipe(ofType(catalogActions.loadDetail, catalogActions.catalogChanged), switchMap(action => action.type === catalogActions.catalogChanged.type ? EMPTY : api.get(action.id).pipe(
    map(product => catalogActions.detailLoaded({ product })),
    catchError((error: HttpErrorResponse) => of(catalogActions.detailFailed({ missing: error.status === 404 }))),
  ))), { functional: true });
