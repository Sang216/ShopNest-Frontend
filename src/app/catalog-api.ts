import { protectedRequest } from './auth';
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

export type ProductWrite = Partial<Omit<Product, 'id'>>;

export interface MeaningHit {
  name: string;
  score: number | null;
}

export interface SearchCriteria {
  mode: 'text' | 'range';
  query: string;
  minPrice: string;
  maxPrice: string;
  sortBy: 'name' | 'price';
  size: number;
}

export interface PageInfo {
  number: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

interface ProductPage {
  content: Product[];
  page: PageInfo;
}

@Injectable({ providedIn: 'root' })
export class CatalogApi {
  private readonly http = inject(HttpClient);
  private readonly products = '/api/catalog/products';

  create(body: ProductWrite) {
    return this.http.post<Product>(this.products, body, protectedRequest());
  }

  update(id: string, body: ProductWrite, method: 'PUT' | 'PATCH') {
    return this.http.request<Product>(method, this.products + '/' + encodeURIComponent(id), { ...protectedRequest(), body });
  }

  remove(id: string) {
    return this.http.delete<void>(this.products + '/' + encodeURIComponent(id), protectedRequest());
  }

  list() {
    return this.http.get<Product[]>(this.products);
  }

  search(criteria: SearchCriteria, page: number, submitted: boolean) {
    const { query, minPrice, maxPrice, sortBy, size } = criteria;
    if (criteria.mode === 'range') {
      return this.http.get<ProductPage>(this.products + '/search', {
        params: { minPrice, maxPrice, page, size, sort: sortBy + ',asc' },
      });
    }
    const fields = { query: query.trim(), ...(maxPrice ? { maxPrice: Number(maxPrice) } : {}), page, size, sortBy };
    const url = this.products + '/v1/search';
    return submitted ? this.http.post<ProductPage>(url, fields) : this.http.get<ProductPage>(url, { params: fields });
  }

  meaning(query: string) {
    return this.http.get<MeaningHit[]>(this.products + '/v1/search/meaning', { params: { query } });
  }

  pitch(id: string) {
    return this.http.get<{ id: string; message: string | null }>(this.products + '/' + encodeURIComponent(id) + '/pitch');
  }

  categoryAverage(name: string) {
    return this.http.get<number | null>('/api/catalog/categories/' + encodeURIComponent(name));
  }

  get(id: string) {
    return this.http.get<Product>(this.products + '/' + encodeURIComponent(id));
  }
}
