import { apiFetch } from '@/lib/http';
import type { AddCartItemResponse, CartResponse, DeleteCartItemResponse } from '@/features/cart/types';

export function getCart() {
  return apiFetch<CartResponse>('/cart');
}

export function addCartItem(skuId: number, quantity: number) {
  return apiFetch<AddCartItemResponse>('/cart/items', {
    method: 'POST',
    body: { sku_id: skuId, quantity },
  });
}

export function updateCartItemQty(cartItemId: number, quantity: number) {
  return apiFetch<AddCartItemResponse>(`/cart/items/${cartItemId}`, {
    method: 'PATCH',
    body: { quantity },
  });
}

export function deleteCartItem(cartItemId: number) {
  return apiFetch<DeleteCartItemResponse>(`/cart/items/${cartItemId}`, {
    method: 'DELETE',
  });
}
