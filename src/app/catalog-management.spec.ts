import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { RouterTestingHarness } from '@angular/router/testing';
import { vi } from 'vitest';
import { appConfig } from './app.config';
import { AuthSession } from './auth';

const url = '/api/catalog/products';
const product = { id: 'f5c7a6c4-687d-49ad-b484-b490419b46a0', name: 'Cup', price: 4.25,
  imageUrl: null, description: 'Stoneware', category: { name: 'Kitchen', description: null } };
describe('Catalog management', () => {
  let http: HttpTestingController;
  let page: RouterTestingHarness;
  let view: HTMLElement;
  const admin = signal(false);
  const expire = vi.fn();
  function change(selector: string, value: string) {
    const field = view.querySelector<HTMLInputElement>(selector)!;
    field.value = value;
    field.dispatchEvent(new Event(field.tagName === 'SELECT' ? 'change' : 'input'));
    page.detectChanges();
  }
  function save() {
    view.querySelector('form')!.dispatchEvent(new Event('submit'));
    page.detectChanges();
  }
  function button(name: string) {
    return Array.from(view.querySelectorAll('button')).find(b => b.textContent.trim() === name);
  }
  beforeEach(async () => {
    admin.set(false);
    expire.mockClear();
    TestBed.configureTestingModule({ providers: [...appConfig.providers, provideHttpClientTesting(),
      { provide: AuthSession, useValue: { signedIn: () => true, token: () => 'test-session', admin, expire } }] });
    http = TestBed.inject(HttpTestingController);
    page = await RouterTestingHarness.create('/manage');
    http.expectOne(url).flush([product]);
    page.detectChanges();
    view = page.routeNativeElement!;
  });
  afterEach(() => { vi.restoreAllMocks(); http.verify(); });

  it('validates before creating and refreshes after a protected create', () => {
    save();
    expect(view.textContent).toContain('Enter a name');
    change('[formControlName=name]', ' Bowl ');
    change('[formControlName=price]', '0');
    save();
    const create = http.expectOne({ method: 'POST', url });
    expect(create.request.headers.get('Authorization')).toBe('Bearer test-session');
    expect(create.request.body).toEqual({ name: 'Bowl', price: 0, description: null, imageUrl: null });
    create.flush({ ...product, name: 'Bowl' });
    http.expectOne(url).flush([{ ...product, name: 'Bowl' }]);
  });

  it('sends changed fields for PATCH and all scalars for PUT', () => {
    change('select', product.id);
    expect(button('Delete product')).toBeUndefined();
    change('[formControlName=description]', '');
    save();
    const patch = http.expectOne({ method: 'PATCH', url: url + '/' + product.id });
    expect(patch.request.body).toEqual({ description: '' });
    patch.flush({ ...product, description: '' });
    http.expectOne(url).flush([{ ...product, description: '' }]);
    page.detectChanges();
    change('form select', 'replace');
    change('[formControlName=price]', '');
    save();
    const put = http.expectOne({ method: 'PUT', url: url + '/' + product.id });
    expect(put.request.body).toEqual({ name: 'Cup', price: null, description: null, imageUrl: null, category: product.category });
    put.flush({ ...product, price: null });
    http.expectOne(url).flush([]);
  });

  it('requires admin confirmation, honors a server denial, then refreshes on deletion', () => {
    admin.set(true);
    change('select', product.id);
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    button('Delete product')!.click();
    expect(confirm).toHaveBeenCalledWith(`Delete "${product.name}" from the catalog?`);
    http.expectNone(req => req.method === 'DELETE');
    confirm.mockReturnValue(true);
    for (const status of [403, 204]) {
      button('Delete product')!.click();
      page.detectChanges();
      const deletion = http.expectOne({ method: 'DELETE', url: url + '/' + product.id });
      deletion.flush(null, { status, statusText: status === 403 ? 'Forbidden' : 'No Content' });
      page.detectChanges();
      if (status === 403) expect(view.textContent).toContain('do not have permission');
      else http.expectOne(url).flush([]);
    }
    expect(view.textContent).toContain('Product deleted');
  });

  it.each([400, 401, 404])('handles a rejected write (%i)', status => {
    change('select', product.id);
    change('[formControlName=name]', 'New name');
    save();
    http.expectOne({ method: 'PATCH', url: url + '/' + product.id }).flush(null, { status, statusText: 'Rejected' });
    if (status === 404) http.expectOne(url).flush([]);
    if (status === 401) expect(expire).toHaveBeenCalledWith('test-session');
    page.detectChanges();
    expect(view.querySelector('[role=alert]')).toBeTruthy();
  });
});
