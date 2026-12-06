import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { RouterTestingHarness } from '@angular/router/testing';
import { appConfig } from './app.config';

const products = '/api/catalog/products';
const textSearch = products + '/v1/search';
const waitForTyping = () => new Promise(resolve => setTimeout(resolve, 350));

describe('Catalog search form', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let view: HTMLElement;
  function enter(field: string, value: string) {
    const input = view.querySelector<HTMLInputElement>(`[formControlName="${field}"]`)!;
    input.value = value;
    input.dispatchEvent(new Event(input.tagName === 'SELECT' ? 'change' : 'input'));
    harness.detectChanges();
  }
  function button(label: string) {
    return Array.from(view.querySelectorAll('button')).find(item => item.textContent.trim() === label)!;
  }
  beforeEach(async () => {
    TestBed.configureTestingModule({ providers: [...appConfig.providers, provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create('/');
    http.expectOne(products).flush([]);
    harness.detectChanges();
    view = harness.routeNativeElement!;
  });
  afterEach(() => http.verify());

  it('debounces text, cancels stale work, renders pages and resets paging when sorting changes', async () => {
    enter('query', 'mu');
    enter('query', 'mug');
    http.expectNone(req => req.url === textSearch);
    await waitForTyping();
    const first = http.expectOne(req => req.url === textSearch && req.params.get('query') === 'mug');
    enter('maxPrice', '20');
    expect(first.cancelled).toBe(true);
    await waitForTyping();
    const next = http.expectOne(req => req.url === textSearch);
    expect(next.request.method).toBe('GET');
    expect(next.request.params.get('maxPrice')).toBe('20');
    next.flush({ content: [{ id: '123', name: 'Coffee mug', price: 12 }], page: { number: 0, totalPages: 2 } });
    harness.detectChanges();
    expect(view.textContent).toContain('Coffee mug');
    button('Next').click();
    const secondPage = http.expectOne(req => req.params.get('page') === '1');
    secondPage.flush({ content: [], page: { number: 1, totalPages: 2 } });
    harness.detectChanges();
    expect(view.textContent).toContain('Page 2 of 2');
    enter('sortBy', 'price');
    await waitForTyping();
    const sorted = http.expectOne(req => req.params.get('sortBy') === 'price');
    expect(sorted.request.params.get('page')).toBe('0');
    sorted.flush({ content: [], page: { number: 0, totalPages: 0 } });
    harness.detectChanges();
    expect(view.textContent).toContain('No products match');
  });

  it('submits text criteria as JSON and clears to the unfiltered catalog', async () => {
    enter('query', '  mug  ');
    enter('maxPrice', '-1');
    expect(view.textContent).toContain('nonnegative');
    enter('maxPrice', '15');
    button('Search').click();
    const request = http.expectOne(textSearch);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ query: 'mug', maxPrice: 15, size: 20, page: 0, sortBy: 'name' });
    button('Clear').click();
    expect(request.cancelled).toBe(true);
    http.expectOne(products).flush([]);
    await waitForTyping();
    expect(view.querySelector<HTMLInputElement>('[type=search]')?.value).toBe('');
  });

  it('validates range bounds and uses Spring pagination without text-search fields', async () => {
    enter('mode', 'range');
    expect(view.textContent).toContain('both price bounds');
    enter('minPrice', '12');
    enter('maxPrice', '5');
    expect(view.textContent).toContain('at most');
    button('Search').click();
    http.expectNone(req => req.url.startsWith(products));
    enter('maxPrice', '15');
    enter('sortBy', 'price');
    button('Search').click();
    const range = http.expectOne(req => req.url === products + '/search');
    expect(range.request.method).toBe('GET');
    expect(Object.fromEntries(range.request.params.keys().map(key => [key, range.request.params.get(key)])))
      .toEqual({ minPrice: '12', maxPrice: '15', page: '0', size: '20', sort: 'price,asc' });
    range.flush({ content: [], page: { number: 0, totalPages: 0 } });
    await waitForTyping();
  });
});
