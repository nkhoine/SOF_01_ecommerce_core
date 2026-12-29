import { apiFetch } from '@/lib/http';
import type { OnlinePaymentMethod } from '@/lib/api-types';
import type { PaymentStatusResponse, RetryPaymentResponse } from '@/features/payment/types';

export function getPaymentStatus(orderCode: string, signal?: AbortSignal) {
  return apiFetch<PaymentStatusResponse>(
    `/orders/${encodeURIComponent(orderCode)}/payment-status`,
    { signal }
  );
}

export function retryPayment(orderCode: string, paymentMethod?: OnlinePaymentMethod) {
  return apiFetch<RetryPaymentResponse>(
    `/orders/${encodeURIComponent(orderCode)}/payments/retry`,
    {
      method: 'POST',
      body: paymentMethod ? { payment_method: paymentMethod } : {},
    }
  );
}

export function triggerDevMockPay(merchantTxnRef: string, status: 'SUCCESS' | 'FAILED') {
  return apiFetch<{
    webhook_result: {
      acknowledged: boolean;
      idempotent_hit?: boolean;
      order_status: string;
      conflict_detected?: boolean;
      resolution?: string;
    };
  }>(`/dev/mock-gateway/pay/${encodeURIComponent(merchantTxnRef)}`, {
    method: 'POST',
    body: { status },
  });
}
