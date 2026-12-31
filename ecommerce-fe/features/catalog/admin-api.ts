import { apiFetch } from '@/lib/http';

export type CatalogStatus = 'ACTIVE' | 'HIDDEN' | 'DISCONTINUED';

export interface AdminSku {
  sku_id: number;
  product_id: number;
  sku_code: string;
  variant_attributes: Record<string, string>;
  thumbnail_url: string | null;
  base_price: number;
  sale_price: number;
  weight_grams: number;
  dimensions_cm: { l?: number; w?: number; h?: number } | null;
  on_hand: number;
  reserved: number;
  available_stock: number;
  status: CatalogStatus;
}

export interface AdminCategory {
  category_id: number;
  name: string;
  slug: string;
  description: string | null;
  is_active: boolean;
  product_count: number;
  created_at: string;
  updated_at: string;
}

export interface AdminProduct {
  product_id: number;
  product_name: string;
  slug: string;
  category_id: number | null;
  category_name: string | null;
  description: string | null;
  status: CatalogStatus;
  created_at: string;
  updated_at: string;
  skus: AdminSku[];
}

export interface CreateSkuInput {
  sku_code: string;
  variant_attributes: Record<string, string>;
  base_price: number;
  sale_price: number;
  weight_grams?: number;
  dimensions_cm?: { l: number; w: number; h: number } | null;
  on_hand: number;
  status?: CatalogStatus;
}

export interface CreateProductInput {
  product_name: string;
  slug?: string;
  category_id?: number | null;
  category_name?: string | null;
  description?: string | null;
  status?: CatalogStatus;
  skus?: CreateSkuInput[];
}

export interface UpdateProductInput {
  product_name?: string;
  slug?: string;
  category_id?: number | null;
  category_name?: string | null;
  description?: string | null;
  status?: CatalogStatus;
}

export interface UpdateSkuInput {
  sku_code?: string;
  variant_attributes?: Record<string, string>;
  base_price?: number;
  sale_price?: number;
  weight_grams?: number;
  dimensions_cm?: { l: number; w: number; h: number } | null;
  on_hand?: number;
  status?: CatalogStatus;
}

export function listAdminProducts(params: {
  keyword?: string;
  category?: string;
  status?: string;
  page?: number;
  page_size?: number;
} = {}) {
  const qs = new URLSearchParams();
  if (params.keyword) qs.set('keyword', params.keyword);
  if (params.category && params.category !== 'Tất cả') qs.set('category', params.category);
  if (params.status) qs.set('status', params.status);
  if (params.page) qs.set('page', String(params.page));
  if (params.page_size) qs.set('page_size', String(params.page_size));
  const query = qs.toString();
  return apiFetch<{ items: AdminProduct[] }>(`/admin/products${query ? `?${query}` : ''}`);
}

export function createAdminProduct(payload: CreateProductInput) {
  return apiFetch<AdminProduct>('/admin/products', {
    method: 'POST',
    body: payload,
  });
}

export function updateAdminProduct(productId: number, payload: UpdateProductInput) {
  return apiFetch<AdminProduct>(`/admin/products/${productId}`, {
    method: 'PATCH',
    body: payload,
  });
}

export function deleteAdminProduct(productId: number) {
  return apiFetch<{ product_id: number; status: CatalogStatus; soft_deleted: boolean }>(
    `/admin/products/${productId}`,
    { method: 'DELETE' }
  );
}

export function createAdminSku(productId: number, payload: CreateSkuInput) {
  return apiFetch<AdminSku>(`/admin/products/${productId}/skus`, {
    method: 'POST',
    body: payload,
  });
}

export function updateAdminSku(skuId: number, payload: UpdateSkuInput) {
  return apiFetch<AdminSku>(`/admin/skus/${skuId}`, {
    method: 'PATCH',
    body: payload,
  });
}

export function deleteAdminSku(skuId: number) {
  return apiFetch<{ sku_id: number; status: CatalogStatus; soft_deleted: boolean }>(
    `/admin/skus/${skuId}`,
    { method: 'DELETE' }
  );
}

export function listAdminCategories() {
  return apiFetch<{ items: AdminCategory[] }>('/admin/categories');
}

export function createAdminCategory(payload: {
  name: string;
  slug?: string;
  description?: string | null;
  is_active?: boolean;
}) {
  return apiFetch<AdminCategory>('/admin/categories', {
    method: 'POST',
    body: payload,
  });
}

export function updateAdminCategory(
  categoryId: number,
  payload: {
    name?: string;
    slug?: string;
    description?: string | null;
    is_active?: boolean;
  }
) {
  return apiFetch<AdminCategory>(`/admin/categories/${categoryId}`, {
    method: 'PATCH',
    body: payload,
  });
}

export function deleteAdminCategory(categoryId: number) {
  return apiFetch<{ category_id: number; deleted: boolean }>(
    `/admin/categories/${categoryId}`,
    { method: 'DELETE' }
  );
}
