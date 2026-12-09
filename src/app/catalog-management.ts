import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Store } from '@ngrx/store';
import { finalize } from 'rxjs';
import { AuthSession } from './auth';
import { CatalogApi, Product, ProductWrite } from './catalog-api';
import { catalogActions, catalogFeature } from './catalog.store';

@Component({
  selector: 'app-catalog-management',
  imports: [ReactiveFormsModule],
  template: `
    <h1>Manage catalog</h1>
    <fieldset [disabled]="busy()">
      <label>Product
        <select #picker [value]="selected()?.id ?? ''" (change)="choose(picker.value)">
          <option value="">New product</option>
          @for (item of products(); track item.id) {
            <option [value]="item.id">{{ item.name }} · {{ item.id }}</option>
          }
        </select>
      </label>
      @if (listStatus() === 'error') {
        <p role="alert">Couldn’t refresh the product list.</p>
        <button type="button" (click)="refresh()">Retry list</button>
      }
      <form [formGroup]="form" (ngSubmit)="save()">
        @if (selected()) {
          <label>Update method
            <select #method [value]="mode()" (change)="mode.set(method.value === 'replace' ? 'replace' : 'patch')">
              <option value="patch">Update changed fields</option>
              <option value="replace">Replace product</option>
            </select>
          </label>
        }
        <label>Name <input formControlName="name" required></label>
        <label>Price <input type="number" min="0" step="0.001" formControlName="price"></label>
        <label>Description <textarea formControlName="description"></textarea></label>
        <label>Image URL <input formControlName="imageUrl"></label>
        <label>Category name <input formControlName="category"></label>
        <button type="submit">{{ !selected() ? 'Create product' : mode() === 'patch' ? 'Save changes' : 'Replace product' }}</button>
      </form>
      @if (selected() && session.admin()) {
        <button type="button" (click)="remove()">Delete product</button>
      }
    </fieldset>
    @if (error()) { <p role="alert">{{ error() }}</p> }
    @if (notice()) { <p role="status">{{ notice() }}</p> }
  `,
  styles: [`h1 { font-size: 2rem; }
    fieldset { max-width: 38rem; min-width: 0; border: 0; padding: 0; margin: 1rem 0; }
    form, label { display: grid; gap: .4rem; } form { gap: .8rem; margin: 1rem 0; }
    select, input, textarea { min-width: 0; max-width: 100%; padding: .5rem; font: inherit; }`],
})
export class CatalogManagement implements OnInit {
  private readonly api = inject(CatalogApi);
  private readonly store = inject(Store);
  protected readonly session = inject(AuthSession);
  protected readonly products = this.store.selectSignal(catalogFeature.selectProducts);
  protected readonly listStatus = this.store.selectSignal(catalogFeature.selectListStatus);
  protected readonly selected = signal<Product | null>(null);
  protected readonly mode = signal<'patch' | 'replace'>('patch');
  protected readonly busy = signal(false);
  protected readonly notice = signal('');
  protected readonly error = signal('');
  private readonly fb = inject(FormBuilder);
  protected readonly form = this.fb.group({
    name: this.fb.nonNullable.control('', Validators.required),
    price: this.fb.control<number | null>(null, Validators.min(0)),
    description: this.fb.nonNullable.control(''),
    imageUrl: this.fb.nonNullable.control(''),
    category: this.fb.nonNullable.control(''),
  });

  ngOnInit() { this.refresh(); }
  protected refresh() { this.store.dispatch(catalogActions.loadList()); }

  protected choose(id: string) {
    this.edit(this.products().find(item => item.id === id) ?? null);
    this.notice.set('');
    this.error.set('');
  }

  private edit(item: Product | null) {
    this.selected.set(item);
    this.mode.set('patch');
    this.form.reset({
      name: item?.name ?? '', price: item?.price ?? null, description: item?.description ?? '',
      imageUrl: item?.imageUrl ?? '', category: item?.category?.name ?? '',
    });
  }

  protected save() {
    if (this.busy()) return;
    this.error.set('');
    this.notice.set('');
    const item = this.selected();
    const { name, price, description, imageUrl, category } = this.form.getRawValue();
    if (!name.trim() || this.form.invalid || (price !== null && !Number.isFinite(price))) {
      this.error.set('Enter a name and a valid nonnegative price, or leave the price blank.');
      return;
    }
    const patch = !!item && this.mode() === 'patch';
    const body: ProductWrite = {};
    if (!patch || name.trim() !== item.name) body.name = name.trim();
    if (!patch || price !== item.price) body.price = price;
    if (!patch || description !== (item.description ?? '')) body.description = description || (patch ? '' : null);
    if (!patch || imageUrl !== (item.imageUrl ?? '')) body.imageUrl = imageUrl || (patch ? '' : null);
    if (category.trim() && (!patch || category.trim() !== item.category?.name)) {
      body.category = { name: category.trim(), description: item?.category?.name === category.trim() ? item.category.description : null };
    }
    if (item?.category && !category.trim()) {
      this.error.set('The service keeps the existing category. Enter its name or choose another category.');
      return;
    }
    if (patch && body.price === null) {
      this.error.set('Use Replace product to clear a price.');
      return;
    }
    if (!Object.keys(body).length) { this.error.set('Change at least one field to save.'); return; }
    const request = !item ? this.api.create(body) : this.api.update(item.id, body, patch ? 'PATCH' : 'PUT');
    this.busy.set(true);
    request.pipe(finalize(() => this.busy.set(false))).subscribe({
      next: saved => { this.edit(saved); this.changed(item ? 'Product updated.' : 'Product created.'); },
      error: err => this.failed(err),
    });
  }

  protected remove() {
    const item = this.selected();
    if (!item || !this.session.admin() || this.busy()) return;
    if (!window.confirm(`Delete "${item.name}" from the catalog?`)) return;
    this.busy.set(true);
    this.notice.set('');
    this.error.set('');
    this.api.remove(item.id).pipe(finalize(() => this.busy.set(false))).subscribe({
      next: () => { this.edit(null); this.changed('Product deleted.'); },
      error: err => this.failed(err),
    });
  }

  private changed(message: string) {
    this.store.dispatch(catalogActions.catalogChanged());
    this.refresh();
    this.notice.set(message);
  }

  private failed(err: HttpErrorResponse) {
    if (err.status === 404) {
      this.edit(null);
      this.store.dispatch(catalogActions.catalogChanged());
      this.refresh();
    }
    const messages: Record<number, string> = {
      400: 'Check the product fields and try again.', 422: 'Check the product fields and try again.',
      401: 'Your session expired. Sign in again.', 403: 'You do not have permission for this action.',
      404: 'This product is no longer available.',
    };
    this.error.set(messages[err.status] ?? 'The request failed. Check the catalog before retrying.');
  }
}
