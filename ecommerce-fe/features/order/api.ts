import { apiFetch } from '@/lib/http';
import type {
  CancelOrderResponse,
  ConfirmReceivedResponse,
  OrderDetail,
  OrderListItem,
} from '@/features/order/types';

export interface ListOrdersParams {
  status?: string;
  payment_method?: string;
  keyword?: string;
  has_payment_conflict?: string;
  page?: number;
  page_size?: number;
}

export function listOrders(params: ListOrdersParams = {}) {
  const qs = new URLSearchParams();
  if (params.status) qs.set('status', params.status);
  if (params.payment_method) qs.set('payment_method', params.payment_method);
  if (params.keyword) qs.set('keyword', params.keyword);
  if (params.has_payment_conflict) qs.set('has_payment_conflict', params.has_payment_conflict);
  if (params.page) qs.set('page', String(params.page));
  if (params.page_size) qs.set('page_size', String(params.page_size));

  const query = qs.toString();
  return apiFetch<{ items: OrderListItem[] }>(`/orders${query ? `?${query}` : ''}`);
}

export function getOrderDetail(orderCode: string) {
  return apiFetch<OrderDetail>(`/orders/${encodeURIComponent(orderCode)}`);
}

export function cancelOrder(
  orderCode: string,
  payload: { reason_code: string; reason_detail?: string },
  idempotencyKey: string
) {
  return apiFetch<CancelOrderResponse>(`/orders/${encodeURIComponent(orderCode)}/cancel`, {
    method: 'POST',
    body: payload,
    idempotencyKey,
  });
}

export function confirmOrderReceived(orderCode: string) {
  return apiFetch<ConfirmReceivedResponse>(
    `/orders/${encodeURIComponent(orderCode)}/confirm-received`,
    { method: 'POST' }
  );
}
