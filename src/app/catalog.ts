import { AssistantChat } from './assistant-chat';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { SearchCriteria } from './catalog-api';
import { AddToCart } from './add-to-cart';
import { DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Store } from '@ngrx/store';
import { catalogActions, catalogFeature } from './catalog.store';
import { ProductImage } from './product-image';

@Component({
  selector: 'app-catalog',
  imports: [AssistantChat, ReactiveFormsModule, NgTemplateOutlet, DecimalPipe, RouterLink, ProductImage, AddToCart],
  styles: [`
    form { display: flex; flex-wrap: wrap; align-items: end; gap: .75rem; margin-block: 1.25rem; }
    label { display: grid; gap: .25rem; }
    input, select { font: inherit; padding: .4rem; max-width: 100%; }
    nav { margin-block: 1.5rem; }
    button:disabled { opacity: .55; cursor: default; }
  `],
  template: `
    <h1>Catalog</h1>
    <app-assistant-chat />
    <form [formGroup]="form" (ngSubmit)="search(true)" aria-label="Catalog search">
      <label>Browse by
        <select formControlName="mode"><option value="text">Text search</option><option value="range">Price range</option><option value="meaning">Search by meaning</option></select>
      </label>
      @if (form.controls.mode.value !== 'range') {
        <label>Search products <input type="search" formControlName="query"></label>
      } @else {
        <label>Minimum price <input inputmode="decimal" formControlName="minPrice"></label>
      }
      @if (form.controls.mode.value !== 'meaning') {
      <label>Maximum price <input inputmode="decimal" formControlName="maxPrice"></label>
      <label>Sort by <select formControlName="sortBy"><option value="name">Name</option><option value="price">Price</option></select></label>
      <label>Per page <select formControlName="size">@for (size of [10, 20, 50]; track size) {
        <option [ngValue]="size">{{ size }}</option>
      }</select></label>
      }
      <button type="submit">Search</button>
      <button type="button" (click)="clear()">Clear</button>
    </form>
    @if (error()) { <p role="alert">{{ error() }}</p> }
    @switch (status()) {
      @case ('loading') { <p role="status">Loading products…</p> }
      @case ('error') {
        <p role="alert">The catalog couldn’t be loaded.</p>
        <button type="button" (click)="retry()">Retry</button>
      }
      @case ('ready') {
        @if (form.controls.mode.value === 'meaning') {
          <label>Sort results by
            <select #order [value]="meaningSort()" (change)="meaningSort.set(order.value)">
              <option value="score">Relevance (highest score)</option>
              <option value="price">Price (low to high)</option>
              <option value="name">Name (A to Z)</option>
            </select>
          </label>
          <ul class="grid">
            @for (hit of meaningResults(); track $index) {
              <li>
                @if (hit.product; as product) {
                  <ng-container *ngTemplateOutlet="card; context: { $implicit: product, detailed: true }" />
                } @else { <h2>{{ hit.name }}</h2> }
                <p>{{ hit.score === null ? 'Score unavailable' : 'Score: ' + (hit.score | number:'1.0-4') }}</p>
              </li>
            } @empty { <li>No products match your meaning search.</li> }
          </ul>
        } @else if (products().length) {
          <ul class="grid">
            @for (product of products(); track product.id) {
              <li>
                <ng-container *ngTemplateOutlet="card; context: { $implicit: product }" />
              </li>
            }
          </ul>
        } @else { <p>{{ page() ? 'No products match your criteria.' : 'No products are available yet.' }}</p> }
        @if (page(); as result) {
          @if (result.totalPages > 0) {
            <nav aria-label="Search results pages">
              <button type="button" [disabled]="result.number === 0" (click)="search(submitted, result.number - 1)">Previous</button>
              <span>Page {{ result.number + 1 }} of {{ result.totalPages }}</span>
              <button type="button" [disabled]="result.number + 1 >= result.totalPages" (click)="search(submitted, result.number + 1)">Next</button>
            </nav>
          }
        }
      }
    }
    <ng-template #card let-product let-detailed="detailed">
      <app-product-image [url]="product.imageUrl" />
      <p class="category">{{ product.category?.name }}</p>
      <h2><a [routerLink]="['/products', product.id]">{{ product.name }}</a></h2>
      <p>{{ (product.price | number:'1.2-2') ?? 'Price unavailable' }}</p>
      @if (detailed && product.description) { <p>{{ product.description }}</p> }
      <app-add-to-cart [product]="product" />
    </ng-template>
  `,
})
export class Catalog implements OnInit {
  private readonly store = inject(Store);
  protected readonly products = this.store.selectSignal(catalogFeature.selectProducts);
  protected readonly status = this.store.selectSignal(catalogFeature.selectListStatus);

  protected readonly hits = this.store.selectSignal(catalogFeature.selectHits);
  private readonly nameIndex = this.store.selectSignal(catalogFeature.selectNameIndex);
  protected readonly meaningSort = signal('score');
  protected readonly meaningResults = computed(() => {
    const index = this.nameIndex();
    const rows = this.hits().map(hit => ({
      ...hit, product: index?.[hit.name] ?? null,
    }));
    switch (this.meaningSort()) {
      case 'name': return rows.sort((a, b) => a.name.localeCompare(b.name));
      case 'price': return rows.sort((a, b) => (a.product?.price ?? Infinity) - (b.product?.price ?? Infinity));
      default: return rows.sort((a, b) => (b.score ?? -Infinity) - (a.score ?? -Infinity));
    }
  });

  protected readonly page = this.store.selectSignal(catalogFeature.selectPage);
  protected readonly error = signal('');
  protected readonly form = inject(FormBuilder).nonNullable.group({
    mode: 'text' as SearchCriteria['mode'] | 'meaning', query: '', minPrice: '', maxPrice: '',
    size: 20, sortBy: 'name' as SearchCriteria['sortBy'],
  });
  protected submitted = false;
  private requestedPage = 0;
  private filtering = false;

  constructor() {
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.search(false, 0, true));
  }

  ngOnInit() { this.store.dispatch(catalogActions.loadList()); }

  protected search(submitted: boolean, page = 0, debounce = false) {
    const criteria = this.form.getRawValue();
    this.filtering = true;
    this.submitted = submitted;
    this.requestedPage = page;
    if (criteria.mode === 'meaning') {
      const query = criteria.query.trim();
      this.error.set(submitted && !query ? 'Enter a query to search by meaning.' : '');
      if (submitted && query) this.store.dispatch(catalogActions.searchMeaning({ query }));
      else this.store.dispatch(catalogActions.pauseSearch());
      return;
    }
    const prices = criteria.mode === 'range' ? [criteria.minPrice, criteria.maxPrice] : [criteria.maxPrice];
    const invalid = prices.some(price => price !== '' &&
      (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(price) || !Number.isFinite(Number(price))));
    let message = '';
    if (invalid) message = 'Enter a nonnegative number for each price.';
    else if (criteria.mode === 'range' && prices.includes('')) message = 'Enter both price bounds.';
    else if (criteria.mode === 'range' && Number(criteria.minPrice) > Number(criteria.maxPrice))
      message = 'Minimum price must be at most the maximum price.';
    this.error.set(message);
    if (message) this.store.dispatch(catalogActions.pauseSearch());
    else this.store.dispatch(catalogActions.search({ criteria: { ...criteria, mode: criteria.mode }, page, submitted, debounce }));
  }

  protected retry() {
    if (this.filtering) this.search(this.submitted, this.requestedPage);
    else this.store.dispatch(catalogActions.loadList());
  }

  protected clear() {
    this.form.reset(undefined, { emitEvent: false });
    this.error.set('');
    this.filtering = false;
    this.store.dispatch(catalogActions.loadList());
  }
}
