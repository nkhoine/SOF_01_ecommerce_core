import type { CartItem, CartResponse } from '@/lib/api-types';

export type { CartItem, CartResponse };

export interface AddCartItemResponse {
  cart_item_id: number;
  sku_id: number;
  quantity: number;
  available_stock: number;
}

export interface DeleteCartItemResponse {
  deleted: boolean;
  cart_item_id: number;
}
