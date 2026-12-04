import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';

export interface Product {
  id: string;
  name: string;
  price: number | null;
  description: string | null;
  category: { id?: string | null; name: string; description: string | null } | null;
  imageUrl: string | null;
}

@Injectable({ providedIn: 'root' })
export class CatalogApi {
  private readonly http = inject(HttpClient);
  private readonly products = '/api/catalog/products';

  list() {
    return this.http.get<Product[]>(this.products);
  }

  get(id: string) {
    return this.http.get<Product>(this.products + '/' + encodeURIComponent(id));
  }
}
