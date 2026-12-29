import { apiFetch } from '@/lib/http';
import type {
  AdminRefundResponse,
  WmsCancelDecisionResponse,
  WmsConfirmResponse,
  WmsOrderItem,
  WmsReturnStockResponse,
} from '@/features/wms/types';

export interface ListWmsOrdersParams {
  status?: string;
  cancel_request_status?: string;
  keyword?: string;
  page?: number;
  page_size?: number;
}

export function listWmsOrders(params: ListWmsOrdersParams = {}) {
  const qs = new URLSearchParams();
  if (params.status) qs.set('status', params.status);
  if (params.cancel_request_status) qs.set('cancel_request_status', params.cancel_request_status);
  if (params.keyword) qs.set('keyword', params.keyword);
  if (params.page) qs.set('page', String(params.page));
  if (params.page_size) qs.set('page_size', String(params.page_size));
  const query = qs.toString();
  return apiFetch<{ items: WmsOrderItem[] }>(`/wms/orders${query ? `?${query}` : ''}`);
}

export function confirmWmsOrder(
  orderCode: string,
  payload: {
    warehouse_id: string;
    pickup_shift?: string;
    package_weight_grams?: number;
    note?: string;
  },
  idempotencyKey: string
) {
  return apiFetch<WmsConfirmResponse>(`/wms/orders/${encodeURIComponent(orderCode)}/confirm`, {
    method: 'POST',
    body: payload,
    idempotencyKey,
  });
}

export function decideWmsCancelRequest(
  orderCode: string,
  payload: { decision: 'APPROVED' | 'REJECTED'; reason: string }
) {
  return apiFetch<WmsCancelDecisionResponse>(
    `/wms/orders/${encodeURIComponent(orderCode)}/cancel-requests/decision`,
    {
      method: 'POST',
      body: payload,
    }
  );
}

export function confirmWmsReturnStock(
  orderCode: string,
  payload: { condition: 'INTACT' | 'DAMAGED' | 'LOST'; note?: string },
  idempotencyKey: string
) {
  return apiFetch<WmsReturnStockResponse>(
    `/wms/orders/${encodeURIComponent(orderCode)}/confirm-return-stock`,
    {
      method: 'POST',
      body: payload,
      idempotencyKey,
    }
  );
}

export function createAdminRefund(
  orderCode: string,
  payload: { amount: number; reason: string },
  idempotencyKey: string
) {
  return apiFetch<AdminRefundResponse>(
    `/admin/orders/${encodeURIComponent(orderCode)}/refunds`,
    {
      method: 'POST',
      body: payload,
      idempotencyKey,
    }
  );
}

export function simulate3plEvent(payload: {
  carrier_code: string;
  tracking_code?: string | null;
  order_code: string;
  event_type: 'PICKED_UP' | 'IN_TRANSIT' | 'DELIVERY_FAILED' | 'DELIVERED' | 'RETURNED';
  cod_collected_amount?: number;
  failure_reason?: string;
}) {
  return apiFetch<{
    acknowledged: boolean;
    idempotent_hit?: boolean;
    order_status?: string;
    delivery_attempts?: number;
    event_type: string;
  }>('/dev/simulate-3pl', {
    method: 'POST',
    body: payload,
  });
}

export interface UploadSkuImageResponse {
  sku_id: number;
  sku_code: string;
  thumbnail_url: string;
  old_thumbnail_url: string | null;
  size_bytes: number;
  mime_type: string;
}

export function uploadSkuImage(skuId: number, file: File) {
  const formData = new FormData();
  formData.append('image', file);
  return apiFetch<UploadSkuImageResponse>(`/admin/skus/${skuId}/image`, {
    method: 'POST',
    body: formData,
  });
}
