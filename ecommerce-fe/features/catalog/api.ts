import { apiFetch } from '@/lib/http';
import type { ProductDetail, ProductListItem } from '@/lib/api-types';

export function listProducts(params: {
  keyword?: string;
  category?: string;
  page?: number;
  page_size?: number;
} = {}) {
  const qs = new URLSearchParams();
  if (params.keyword) qs.set('keyword', params.keyword);
  if (params.category && params.category !== 'Tất cả') qs.set('category', params.category);
  if (params.page) qs.set('page', String(params.page));
  if (params.page_size) qs.set('page_size', String(params.page_size));
  const query = qs.toString();
  return apiFetch<{ items: ProductListItem[] }>(`/products${query ? `?${query}` : ''}`);
}

export function getProductDetail(slugOrId: string) {
  return apiFetch<ProductDetail>(`/products/${encodeURIComponent(slugOrId)}`);
}

export function getRelatedProducts(productIdOrSlug: string | number, limit = 4) {
  return apiFetch<{ items: ProductListItem[] }>(
    `/products/${encodeURIComponent(String(productIdOrSlug))}/related?limit=${limit}`
  );
}

export function listCategories() {
  return apiFetch<{ items: string[] }>('/products/categories');
}
