import type { OnlinePaymentMethod, OrderStatus, PaymentStatus } from '@/lib/api-types';

export interface PaymentStatusResponse {
  order_code: string;
  order_status: OrderStatus;
  payment_status: PaymentStatus;
  provider: string;
  amount: number;
  payment_expires_at: string | null;
  has_payment_conflict: boolean;
  next_poll_after_ms: number | null;
  max_poll_attempts: number | null;
  reconciliation_note: string | null;
}

export interface PaymentQrInfo {
  bank_code: string;
  account_number: string;
  account_name: string;
  amount: number;
  content: string;
}

export interface PaymentAction {
  type: 'REDIRECT_URL' | 'VIETQR';
  provider: string;
  merchant_txn_ref: string;
  payment_url: string;
  qr_info?: PaymentQrInfo;
}

export interface RetryPaymentResponse {
  order_code: string;
  order_status: OrderStatus;
  payment_method: OnlinePaymentMethod;
  total_amount: number;
  payment_expires_at: string | null;
  payment_action: PaymentAction;
}
