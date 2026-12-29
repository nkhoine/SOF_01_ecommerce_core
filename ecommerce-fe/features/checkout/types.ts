import type {
  AvailableVouchersResponse,
  CarrierCode,
  PaymentMethod,
  SavedAddress,
  VoucherItem,
} from '@/lib/api-types';

export type { AvailableVouchersResponse, VoucherItem };

export interface ValidateItemInput {
  sku_id: number;
  quantity: number;
  client_unit_price?: number;
}

export interface ValidatedItem {
  product_id: number;
  sku_id: number;
  sku_code: string;
  product_name: string;
  variant_attributes: Record<string, string>;
  thumbnail_url: string | null;
  quantity: number;
  base_price: number;
  sale_price: number;
  price_changed_from_cart: boolean;
  available_stock: number;
  weight_grams: number;
  dimensions_cm: { l?: number; w?: number; h?: number } | null;
}

export interface CheckoutValidateResponse {
  is_valid: boolean;
  validated_items: ValidatedItem[];
  cod_eligibility: {
    allowed: boolean;
    max_cod_amount: number;
    blocked_reason: string | null;
  };
  warnings: Array<{
    code: string;
    sku_id: number;
    old_price: number;
    new_price: number;
  }>;
}

export interface CheckoutPreviewRequest {
  items: Array<{ sku_id: number; quantity: number }>;
  shipping_address: SavedAddress;
  carrier_code: CarrierCode;
  order_voucher_code?: string | null;
  shipping_voucher_code?: string | null;
  payment_method: PaymentMethod;
}

export interface AppliedVoucher {
  voucher_id: number;
  code: string;
  scope: 'ORDER' | 'SHIPPING';
  discount_applied: number;
}

export interface CheckoutPreviewResponse {
  pricing: {
    subtotal: number;
    product_discount_amount: number;
    merchandise_after_promo: number;
    order_voucher_discount: number;
    shipping_fee: number;
    shipping_voucher_discount: number;
    total_discount_amount: number;
    total_amount: number;
  };
  shipping_quote: {
    carrier_code: CarrierCode;
    service_name: string;
    estimated_delivery_date: string;
    total_weight_grams: number;
  };
  applied_vouchers: AppliedVoucher[];
  payment_method_status: {
    selected: PaymentMethod;
    is_zero_amount_order: boolean;
    cod_allowed: boolean;
    cod_disabled_reason: 'ACCOUNT_COD_BLOCKED' | 'COD_LIMIT_EXCEEDED' | string | null;
    max_cod_amount: number;
  };
  pricing_token: string;
  pricing_token_expires_at: string;
}

export interface CreateOrderRequest {
  items: ValidateItemInput[];
  shipping_address: SavedAddress;
  carrier_code: CarrierCode;
  payment_method: PaymentMethod;
  order_voucher_code?: string | null;
  shipping_voucher_code?: string | null;
  expected_total_amount: number;
  pricing_token?: string | null;
  note?: string | null;
}

export interface CreateOrderResponse {
  order_code: string;
  order_status: string;
  payment_status: string;
  payment_method: PaymentMethod;
  total_amount: number;
  payment_expires_at: string | null;
  payment_action: {
    type: 'REDIRECT_URL';
    provider: string;
    merchant_txn_ref: string;
    payment_url: string;
  } | null;
}
