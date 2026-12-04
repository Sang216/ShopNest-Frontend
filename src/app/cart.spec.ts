import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { vi } from 'vitest';
import { App } from './app';
import { appConfig } from './app.config';
import { cartKey } from './cart.store';
import { Product } from './catalog-api';

const mug: Product = {
  id: 'ab1213fe-9cf8-4929-9b46-12ca1c877609', name: 'Mug', price: 2.35,
  description: null, category: null, imageUrl: null,
};
const bowl = { ...mug, id: 'ce1213fe-9cf8-4929-9b46-12ca1c877609', name: 'Bowl', price: 0.10 };
const endpoint = '/api/catalog/products';

async function openStore(path: string) {
  TestBed.configureTestingModule({ providers: [...appConfig.providers, provideHttpClientTesting()] });
  const fixture = TestBed.createComponent(App);
  fixture.detectChanges();
  const router = TestBed.inject(Router);
  await router.navigateByUrl(path);
  fixture.detectChanges();
  return { fixture, router, http: TestBed.inject(HttpTestingController), view: fixture.nativeElement as HTMLElement };
}

describe('Shopping cart', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.removeItem(cartKey);
  });

  it('combines catalog and detail adds and restores quantities and totals on a fresh app start', async () => {
    const { fixture, router, http, view } = await openStore('/');
    http.expectOne(endpoint).flush([mug, bowl]);
    fixture.detectChanges();
    view.querySelectorAll('button').forEach(button => button.click());
    await router.navigateByUrl('/products/' + mug.id);
    http.expectOne(endpoint + '/' + mug.id).flush(mug);
    fixture.detectChanges();
    view.querySelector('button')!.click();
    fixture.detectChanges();
    expect(view.querySelector('nav')?.textContent).toContain('Cart (3)');
    http.verify();

    TestBed.resetTestingModule();
    const restored = await openStore('/cart');
    expect(restored.view.querySelector('nav')?.textContent).toContain('Cart (3)');
    const lines = restored.view.querySelectorAll('li');
    expect(lines.length).toBe(2);
    expect(lines[0].textContent).toContain('Quantity 2');
    expect(lines[0].textContent).toContain('Line total 4.70');
    expect(lines[1].textContent).toContain('Line total 0.10');
    expect(restored.view.textContent).toContain('Subtotal 4.80');
    restored.http.verify();
  });

  it.each(['bad json', JSON.stringify({ [mug.id]: { name: 'Mug', quantity: -2, unitCents: 235 } })])(
    'opens an empty cart for invalid storage (%s)', async saved => {
      localStorage.setItem(cartKey, saved);
      expect((await openStore('/cart')).view.textContent).toContain('Your cart is empty');
    },
  );

  it('keeps the cart usable when reading and writing storage fail', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw Error('blocked'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw Error('full'); });
    const { fixture, router, http, view } = await openStore('/');
    http.expectOne(endpoint).flush([mug]);
    fixture.detectChanges();
    view.querySelector('button')!.click();
    await router.navigateByUrl('/cart');
    fixture.detectChanges();
    expect(view.textContent).toContain('Subtotal 2.35');
    expect(view.textContent).toContain('Cart (1)');
  });
});
