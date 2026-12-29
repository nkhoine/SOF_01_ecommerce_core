import type { OrderStatus, PaymentMethod, PaymentStatus } from '@/lib/api-types';

export interface WmsOrderItem {
  order_code: string;
  order_status: OrderStatus;
  payment_status: PaymentStatus;
  payment_method: PaymentMethod;
  total_amount: number;
  carrier_code: string | null;
  tracking_code: string | null;
  delivery_attempts: number;
  cancel_request_status: 'NONE' | 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED';
  has_payment_conflict: boolean;
  created_at: string;
}

export interface WmsConfirmResponse {
  order_code: string;
  order_status: OrderStatus;
  carrier_code: string;
  tracking_code: string;
  waybill_print_url: string;
}

export interface WmsCancelDecisionResponse {
  order_code: string;
  cancel_request_status: 'APPROVED' | 'REJECTED';
  order_status: OrderStatus;
  waybill_cancelled: boolean;
  inventory_released: boolean;
  refund_initiated: boolean;
}

export interface WmsReturnStockResponse {
  order_code: string;
  returned_at: string;
  inventory_action: string;
  refund_initiated: boolean;
  refund_txn_ref: string | null;
}

export interface AdminRefundResponse {
  initiated: boolean;
  refund_txn_ref: string;
  provider: string;
  amount: number;
  status: string;
  estimated_days: string;
}
