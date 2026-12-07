import { AuthSession } from './auth';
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
  TestBed.configureTestingModule({ providers: [...appConfig.providers, { provide: AuthSession, useValue: { signedIn: () => true, token: () => null, displayName: () => 'Shopper' } }, provideHttpClientTesting()] });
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
    view.querySelectorAll<HTMLButtonElement>('app-add-to-cart button').forEach(button => button.click());
    await router.navigateByUrl('/products/' + mug.id);
    http.expectOne(endpoint + '/' + mug.id).flush(mug);
    fixture.detectChanges();
    view.querySelector<HTMLButtonElement>('app-add-to-cart button')!.click();
    fixture.detectChanges();
    expect(view.querySelector('nav')?.textContent).toContain('Cart (3)');
    http.verify();

    TestBed.resetTestingModule();
    const restored = await openStore('/cart');
    expect(restored.view.querySelector('nav')?.textContent).toContain('Cart (3)');
    const lines = restored.view.querySelectorAll('li');
    expect(lines.length).toBe(2);
    expect(lines[0].querySelector('input')?.value).toBe('2');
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
    view.querySelector<HTMLButtonElement>('app-add-to-cart button')!.click();
    await router.navigateByUrl('/cart');
    fixture.detectChanges();
    expect(view.textContent).toContain('Subtotal 2.35');
    expect(view.textContent).toContain('Cart (1)');
  });

  it('validates edits, updates totals and restores the cart after each removal', async () => {
    localStorage.setItem(cartKey, JSON.stringify({
      [mug.id]: { name: mug.name, quantity: 2, unitCents: 235 },
      [bowl.id]: { name: bowl.name, quantity: 1, unitCents: 10 },
    }));
    const { fixture, view } = await openStore('/cart');
    const field = view.querySelector('input')!;
    function edit(value: string) {
      field.value = value;
      field.dispatchEvent(new Event('change'));
      fixture.detectChanges();
    }
    const saved = localStorage.getItem(cartKey);
    for (const invalid of ['', '0', '-1', '1.5', 'abc', '9007199254740992']) {
      edit(invalid);
      expect(field.value).toBe('2');
      expect(view.querySelector('[role="alert"]')).toBeTruthy();
      expect(localStorage.getItem(cartKey)).toBe(saved);
      expect(view.textContent).toContain('Subtotal 4.80');
    }
    edit('3');
    expect(view.querySelector('[role="alert"]')).toBeNull();
    expect(view.textContent).toContain('Line total 7.05');
    expect(view.textContent).toContain('Subtotal 7.15');
    expect(view.textContent).toContain('Cart (4)');
    expect(JSON.parse(localStorage.getItem(cartKey)!)[mug.id].quantity).toBe(3);
    view.querySelector<HTMLButtonElement>('button[aria-label="Remove Mug"]')!.click();
    fixture.detectChanges();
    expect(view.textContent).toContain('Cart (1)');
    TestBed.resetTestingModule();
    const restored = await openStore('/cart');
    expect(restored.view.querySelectorAll('li')).toHaveLength(1);
    expect(restored.view.textContent).toContain('Subtotal 0.10');
    restored.view.querySelector<HTMLButtonElement>('button[aria-label="Remove Bowl"]')!.click();
    restored.fixture.detectChanges();
    expect(restored.view.textContent).toContain('Your cart is empty');
    TestBed.resetTestingModule();
    const empty = await openStore('/cart');
    expect(empty.view.textContent).toContain('Cart (0)');
    expect(empty.view.textContent).toContain('Your cart is empty');
    expect(empty.view.querySelector('main a')?.getAttribute('href')).toBe('/');
  });
});
