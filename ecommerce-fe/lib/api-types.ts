export interface ApiPagination {
  page: number;
  page_size: number;
  total_items: number;
  total_pages: number;
}

export interface ApiMeta {
  correlation_id: string;
  timestamp: string;
  idempotency_replayed?: boolean;
  pagination?: ApiPagination;
}

export interface ApiSuccess<T> {
  success: true;
  data: T;
  meta: ApiMeta;
}

export interface ApiErrorDetail {
  code: string;
  message: string;
  ui_action?: string;
  exception_ref?: string;
  details?: Record<string, unknown>;
}

export interface ApiFailure {
  success: false;
  error: ApiErrorDetail;
  meta: ApiMeta;
}

export type ApiEnvelope<T> = ApiSuccess<T> | ApiFailure;

export type UserRole = 'BUYER' | 'SELLER' | 'WAREHOUSE' | 'ADMIN';

export type OrderStatus =
  | 'PENDING_PAYMENT'
  | 'PENDING_CONFIRMATION'
  | 'PAID'
  | 'PROCESSING'
  | 'SHIPPING'
  | 'DELIVERED'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'FAILED_DELIVERY'
  | 'REFUNDED';

export type PaymentStatus =
  | 'UNPAID'
  | 'PENDING_VERIFICATION'
  | 'PAID'
  | 'REFUND_PENDING'
  | 'REFUNDED'
  | 'REFUND_FAILED'
  | 'CONFLICT';

export type PaymentMethod = 'COD' | 'VNPAY' | 'MOMO' | 'ZALOPAY' | 'CARD';
export type OnlinePaymentMethod = 'VNPAY' | 'MOMO' | 'ZALOPAY' | 'CARD';
export type CarrierCode = 'GHN' | 'GHTK' | 'VIETTEL_POST' | 'JT';

export interface SavedAddress {
  label?: string;
  recipient_name: string;
  phone: string;
  province_code: string;
  district_code: string;
  ward_code: string;
  street_address: string;
  is_default?: boolean;
}

export interface UserSummary {
  user_id: number;
  email: string;
  full_name: string;
  role: UserRole;
}

export interface AuthUser extends UserSummary {
  phone: string;
  is_cod_blocked: boolean;
  failed_delivery_count: number;
  saved_addresses: SavedAddress[];
}

export interface ProductListItem {
  product_id: number;
  product_name: string;
  slug: string;
  category_name: string | null;
  description: string | null;
  min_sale_price: number;
  max_sale_price: number;
  thumbnail_url: string | null;
  total_available_stock: number;
}

export interface ProductSku {
  sku_id: number;
  product_id: number;
  sku_code: string;
  variant_attributes: Record<string, string>;
  thumbnail_url: string | null;
  base_price: number;
  sale_price: number;
  weight_grams: number;
  dimensions_cm: { l?: number; w?: number; h?: number } | null;
  available_stock: number;
  status: string;
}

export interface ProductDetail {
  product_id: number;
  product_name: string;
  slug: string;
  category_name: string | null;
  description: string | null;
  status: string;
  skus: ProductSku[];
}

export interface CartItem {
  cart_item_id: number;
  product_id: number;
  sku_id: number;
  sku_code: string;
  product_name: string;
  variant_attributes: Record<string, string>;
  thumbnail_url: string | null;
  quantity: number;
  base_price: number;
  sale_price: number;
  line_total: number;
  available_stock: number;
  sku_status: string;
  is_purchasable: boolean;
  warning_code: 'OUT_OF_STOCK' | 'INSUFFICIENT_STOCK' | 'SKU_UNAVAILABLE' | null;
}

export interface CartResponse {
  items: CartItem[];
  total_items_count: number;
  total_quantity: number;
}

export interface VoucherItem {
  voucher_id: number;
  code: string;
  voucher_scope: 'ORDER' | 'SHIPPING';
  discount_type: 'FIXED_AMOUNT' | 'PERCENTAGE';
  discount_value: number;
  max_discount: number | null;
  min_order_value: number;
  remaining_uses: number;
  end_at: string;
  is_eligible: boolean;
  ineligible_reason: 'MIN_ORDER_NOT_MET' | 'QUOTA_EXCEEDED' | 'USER_LIMIT_REACHED' | 'NOT_APPLICABLE' | null;
  shortfall_amount: number;
}

export interface AvailableVouchersResponse {
  order_vouchers: VoucherItem[];
  shipping_vouchers: VoucherItem[];
}

export interface Ex01OutOfStockItem {
  sku_id: number;
  sku_code?: string;
  product_name?: string;
  variant_text?: string;
  image_url?: string | null;
  requested_qty: number;
  available_qty: number;
  sku_status?: string;
  reason: 'OUT_OF_STOCK' | 'INSUFFICIENT_STOCK' | string;
}

export interface Ex01OutOfStockDetails {
  items: Ex01OutOfStockItem[];
}

export interface Ex02TimeoutDetails {
  order_code?: string;
  order_status?: string;
  payment_expires_at?: string | null;
  cancelled_at?: string | null;
  inventory_released?: boolean;
  vouchers_released?: string[];
  can_reorder?: boolean;
}

export interface Ex04ConflictDetails {
  order_code?: string;
  order_status?: string;
  has_payment_conflict?: boolean;
  resolution?: 'ORDER_RESTORED' | 'AUTO_REFUND_INITIATED';
  refund?: {
    refund_txn_ref: string;
    provider?: string;
    amount: number;
    status: string;
    estimated_days?: string;
  };
}

export interface Ex05PriceDiffItem {
  sku_id: number;
  sku_code: string;
  product_name: string;
  variant_text: string;
  quantity: number;
  old_price: number;
  new_price: number;
  diff_amount: number;
}

export interface Ex05PriceChangedDetails {
  price_diffs: Ex05PriceDiffItem[];
  shipping_fee_diff: {
    old_shipping_fee: number;
    new_shipping_fee: number;
  };
  voucher_impact: {
    still_valid: boolean;
    order_voucher_discount: number;
    shipping_voucher_discount: number;
  };
  client_expected_total: number;
  recalculated_total: number;
  new_pricing_token: string;
}

export interface VoucherMinOrderDetails {
  code: string;
  min_order_value: number;
  current_order_value: number;
  shortfall_amount: number;
}

export interface CheckoutSelectedItem {
  sku_id: number;
  sku_code?: string;
  product_name: string;
  variant_attributes?: Record<string, string>;
  thumbnail_url?: string | null;
  quantity: number;
  base_price: number;
  sale_price: number;
  available_stock: number;
  weight_grams?: number;
}
