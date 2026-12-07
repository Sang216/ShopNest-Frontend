import { StorefrontGuard } from './auth';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { RouterTestingHarness } from '@angular/router/testing';
import { appConfig } from './app.config';
import { Product } from './catalog-api';

const endpoint = '/api/catalog/products';
const mug: Product = {
  id: 'ab1213fe-9cf8-4929-9b46-12ca1c877609', name: 'Mug', price: 12.5,
  description: 'Stoneware', imageUrl: null, category: { name: 'Kitchen', description: null },
};

describe('Storefront routes', () => {
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [...appConfig.providers, { provide: StorefrontGuard, useValue: { canActivate: () => true } }, provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it.each([['/', 'Catalog'], ['/cart', 'Cart'], ['/unknown', 'Catalog']])(
    'renders %s as %s', async (url, heading) => {
      const harness = await RouterTestingHarness.create(url);
      expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toBe(heading);
      if (heading === 'Catalog') http.expectOne(endpoint).flush([]);
    },
  );

  it('retries a failed catalog request and renders empty results', async () => {
    const page = await RouterTestingHarness.create('/');
    const view = page.routeNativeElement!;
    expect(view.textContent).toContain('Loading products');
    http.expectOne(endpoint).flush(null, { status: 503, statusText: 'Unavailable' });
    page.detectChanges();
    view.querySelector<HTMLButtonElement>('[role=alert] + button')!.click();
    http.expectOne(endpoint).flush([]);
    page.detectChanges();
    expect(view.textContent).toContain('No products');
  });

  it('links each catalog card to its UUID and handles an absent image', async () => {
    const page = await RouterTestingHarness.create('/');
    http.expectOne({ method: 'GET', url: endpoint }).flush([mug]);
    page.detectChanges();
    const view = page.routeNativeElement!;
    expect(view.querySelector('a')?.getAttribute('href')).toBe('/products/' + mug.id);
    for (const value of ['Mug', 'Kitchen', '12.50', 'Image unavailable']) {
      expect(view.textContent).toContain(value);
    }
  });

  it('loads a direct detail URL, retries failures, and replaces broken images', async () => {
    const page = await RouterTestingHarness.create('/products/' + mug.id);
    const view = page.routeNativeElement!;
    expect(view.textContent).toContain('Loading product');
    const request = { method: 'GET', url: endpoint + '/' + mug.id };
    http.expectOne(request).flush(null, { status: 500, statusText: 'Error' });
    page.detectChanges();
    view.querySelector('button')!.click();
    http.expectOne(request).flush({ ...mug, imageUrl: '/unavailable.png' });
    page.detectChanges();
    http.expectOne('/api/catalog/categories/Kitchen').flush(14);
    expect(view.textContent).toContain(mug.description);
    view.querySelector('img')!.dispatchEvent(new Event('error'));
    page.detectChanges();
    expect(view.textContent).toContain('Image unavailable');
  });

  it('isolates category and on-demand pitch failures and renders pitch as text', async () => {
    const page = await RouterTestingHarness.create('/products/' + mug.id);
    http.expectOne(endpoint + '/' + mug.id).flush({ ...mug, category: { id: 'unused', name: 'Hot Drinks' } });
    page.detectChanges();
    const view = page.routeNativeElement!;
    const pitchUrl = endpoint + '/' + mug.id + '/pitch';
    const categoryUrl = '/api/catalog/categories/Hot%20Drinks';
    const click = (label: string) => {
      Array.from(view.querySelectorAll('button')).find(button => button.textContent.trim() === label)!.click();
      page.detectChanges();
    };
    async function render() {
      await Promise.resolve();
      await Promise.resolve();
      page.detectChanges();
    }
    http.expectNone(pitchUrl);
    http.expectOne(categoryUrl).flush(null, { status: 503, statusText: 'Unavailable' });
    await render();
    click('Show product pitch');
    http.expectOne(pitchUrl).flush(null, { status: 503, statusText: 'Unavailable' });
    await render();
    expect(view.textContent).toContain('Try again');
    click('Retry category average');
    http.expectOne(categoryUrl).flush(0);
    await render();
    expect(view.textContent).toContain('Category average price: 0.00');
    click('Show product pitch');
    http.expectOne(pitchUrl).flush({ id: mug.id, message: '<b>Warm</b>' });
    await render();
    expect(view.textContent).toContain('<b>Warm</b>');
    expect(view.querySelector('app-product-insights b')).toBeNull();
  });

  it('shows empty pitch and category responses independently', async () => {
    const page = await RouterTestingHarness.create('/products/' + mug.id);
    http.expectOne(endpoint + '/' + mug.id).flush(mug);
    page.detectChanges();
    http.expectOne('/api/catalog/categories/Kitchen').flush(null);
    const view = page.routeNativeElement!;
    view.querySelector<HTMLButtonElement>('app-product-insights button')!.click();
    page.detectChanges();
    http.expectOne(endpoint + '/' + mug.id + '/pitch').flush({ id: mug.id, message: '' });
    await Promise.resolve();
    await Promise.resolve();
    page.detectChanges();
    expect(view.textContent).toContain('Category average unavailable');
    expect(view.textContent).toContain('Product pitch unavailable');
  });

  it('handles a missing product after navigating between detail URLs', async () => {
    const page = await RouterTestingHarness.create('/products/' + mug.id);
    const pending = http.expectOne(endpoint + '/' + mug.id);
    const missingId = '11111111-1111-4111-8111-111111111111';
    await page.navigateByUrl('/products/' + missingId);
    expect(pending.cancelled).toBe(true);
    http.expectOne(endpoint + '/' + missingId).flush(null, { status: 404, statusText: 'Not Found' });
    page.detectChanges();
    expect(page.routeNativeElement?.textContent).toContain('Product not found');
    expect(page.routeNativeElement?.querySelector('a')?.getAttribute('href')).toBe('/');
  });
});
