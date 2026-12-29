import { apiFetch } from '@/lib/http';
import type {
  AvailableVouchersResponse,
  CheckoutPreviewRequest,
  CheckoutPreviewResponse,
  CheckoutValidateResponse,
  CreateOrderRequest,
  CreateOrderResponse,
  ValidateItemInput,
} from '@/features/checkout/types';

export function validateCheckout(items: ValidateItemInput[]) {
  return apiFetch<CheckoutValidateResponse>('/checkout/validate', {
    method: 'POST',
    body: { items },
  });
}

export function previewCheckout(payload: CheckoutPreviewRequest, signal?: AbortSignal) {
  return apiFetch<CheckoutPreviewResponse>('/checkout/preview', {
    method: 'POST',
    body: payload,
    signal,
  });
}

export function getAvailableVouchers(orderMerchandiseAmount: number, skuIds: number[]) {
  const qs = new URLSearchParams({
    order_merchandise_amount: String(Math.max(0, Math.round(orderMerchandiseAmount))),
  });
  if (skuIds.length > 0) {
    qs.set('sku_ids', skuIds.join(','));
  }
  return apiFetch<AvailableVouchersResponse>(`/vouchers/available?${qs.toString()}`);
}

export function createOrder(payload: CreateOrderRequest, idempotencyKey: string) {
  return apiFetch<CreateOrderResponse>('/orders', {
    method: 'POST',
    body: payload,
    idempotencyKey,
  });
}
