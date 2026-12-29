import type {
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  SavedAddress,
} from '@/lib/api-types';

export interface OrderListItem {
  order_code: string;
  order_status: OrderStatus;
  payment_status: PaymentStatus;
  payment_method: PaymentMethod;
  total_amount: number;
  item_count: number;
  first_thumbnail: string | null;
  carrier_code: string | null;
  tracking_code: string | null;
  cancel_request_status: 'NONE' | 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED';
  has_payment_conflict: boolean;
  created_at: string;
}

export interface OrderDetailItem {
  item_id: number;
  product_id: number;
  sku_id: number;
  product_name_snapshot: string;
  variant_snapshot: Record<string, string>;
  image_snapshot: string | null;
  original_price: number;
  unit_price: number;
  quantity: number;
  line_total: number;
}

export interface OrderStatusHistoryItem {
  from_status: string | null;
  to_status: string;
  actor_type: string;
  actor_id: string | null;
  reason: string | null;
  correlation_id: string | null;
  created_at: string;
}

export interface OrderPaymentTxnItem {
  merchant_txn_ref: string;
  provider: string;
  provider_txn_ref: string | null;
  txn_type: 'CHARGE' | 'REFUND';
  status: 'PENDING' | 'SUCCESS' | 'FAILED' | 'CONFLICT';
  amount: number;
  verified_at: string | null;
  created_at: string;
}

export interface OrderDetail {
  order_code: string;
  order_status: OrderStatus;
  payment_status: PaymentStatus;
  payment_method: PaymentMethod;
  has_payment_conflict: boolean;
  cancel_request_status: 'NONE' | 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED';
  cancel_reason: string | null;
  permissions: {
    can_cancel_directly: boolean;
    can_request_cancel: boolean;
    can_retry_payment: boolean;
    can_confirm_received: boolean;
  };
  pricing: {
    subtotal: number;
    product_discount_amount: number;
    order_voucher_discount: number;
    shipping_fee: number;
    shipping_voucher_discount: number;
    total_amount: number;
  };
  shipping_address_snapshot: SavedAddress & { full_address?: string; note?: string };
  shipping: {
    carrier_code: string | null;
    tracking_code: string | null;
    delivery_attempts: number;
    max_delivery_attempts: number;
    pod_url: string | null;
    returned_to_warehouse_at: string | null;
  };
  items: OrderDetailItem[];
  payment_transactions: OrderPaymentTxnItem[];
  timestamps: {
    created_at: string | null;
    payment_expires_at: string | null;
    paid_at: string | null;
    shipped_at: string | null;
    delivered_at: string | null;
    returned_at: string | null;
    completed_at: string | null;
    cancelled_at: string | null;
  };
  status_histories: OrderStatusHistoryItem[];
  refund_policy_note?: string;
}

export interface CancelOrderResponse {
  order_code: string;
  order_status: OrderStatus;
  cancel_mode: 'IMMEDIATE' | 'PENDING_APPROVAL';
  cancel_request_status?: string;
  message?: string;
  inventory_released?: boolean;
  vouchers_released?: boolean;
  released_vouchers?: string[];
  refund?: {
    initiated: boolean;
    refund_txn_ref: string;
    provider: string;
    amount: number;
    status: string;
    estimated_days: string;
  } | null;
}

export interface ConfirmReceivedResponse {
  order_code: string;
  order_status: OrderStatus;
  completed_at: string;
  can_review_products: boolean;
}
