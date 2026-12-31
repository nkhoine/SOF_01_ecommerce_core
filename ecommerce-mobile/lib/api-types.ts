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
  note?: string;
  full_address?: string;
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

export interface LoginResponse {
  access_token: string;
  token_type?: string;
  expires_in?: number;
  user: AuthUser;
}

export interface CategoriesResponse {
  items: string[];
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

export interface CheckoutPricing {
  subtotal: number;
  product_discount_amount: number;
  merchandise_after_promo: number;
  order_voucher_discount: number;
  shipping_fee: number;
  shipping_voucher_discount: number;
  total_discount_amount: number;
  total_amount: number;
}

export interface CheckoutShippingQuote {
  carrier_code: CarrierCode | string;
  service_name: string;
  estimated_delivery_date: string | null;
  total_weight_grams: number;
}

export interface AppliedVoucher {
  code: string;
  voucher_scope: 'ORDER' | 'SHIPPING';
  discount_applied: number;
}

export interface CheckoutPaymentMethodStatus {
  selected: PaymentMethod;
  is_zero_amount_order: boolean;
  cod_allowed: boolean;
  cod_disabled_reason: 'ACCOUNT_COD_BLOCKED' | 'COD_LIMIT_EXCEEDED' | string | null;
  max_cod_amount: number;
}

export interface CheckoutPreviewResponse {
  pricing: CheckoutPricing;
  shipping_quote: CheckoutShippingQuote;
  applied_vouchers: AppliedVoucher[];
  payment_method_status: CheckoutPaymentMethodStatus;
  pricing_token: string;
  pricing_token_expires_at: string;
}

export interface PaymentActionQrInfo {
  bank_code: string;
  account_number: string;
  account_name: string;
  amount: number;
  content: string;
}

export interface PaymentAction {
  type: 'VIETQR' | 'REDIRECT_URL';
  provider: string;
  merchant_txn_ref: string;
  payment_url: string;
  qr_info?: PaymentActionQrInfo;
}

export interface OrderListItem {
  order_code: string;
  order_status: OrderStatus;
  payment_status: PaymentStatus;
  payment_method: PaymentMethod;
  total_amount: number;
  item_count: number;
  first_thumbnail: string | null;
  carrier_code: CarrierCode | null;
  tracking_code: string | null;
  cancel_request_status: string;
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

export interface OrderHistoryEntry {
  from_status: string | null;
  to_status: string;
  actor_type: string;
  actor_id: number | null;
  reason: string | null;
  correlation_id: string | null;
  created_at: string;
}

export interface OrderTransaction {
  merchant_txn_ref: string;
  provider: string;
  provider_txn_ref: string | null;
  txn_type: string;
  status: string;
  amount: number;
  verified_at: string | null;
  created_at: string;
}

export interface OrderPermissions {
  can_cancel_directly: boolean;
  can_request_cancel: boolean;
  can_retry_payment: boolean;
  can_confirm_received: boolean;
}

export interface OrderPricing {
  subtotal: number;
  product_discount_amount: number;
  order_voucher_discount: number;
  shipping_fee: number;
  shipping_voucher_discount: number;
  total_amount: number;
}

export interface OrderShipping {
  carrier_code: CarrierCode | null;
  tracking_code: string | null;
  delivery_attempts: number;
  max_delivery_attempts: number;
  pod_url: string | null;
}

export interface OrderDetail {
  order_code: string;
  order_status: OrderStatus;
  payment_status: PaymentStatus;
  payment_method: PaymentMethod;
  has_payment_conflict: boolean;
  cancel_request_status: string;
  cancel_reason: string | null;
  permissions: OrderPermissions;
  pricing: OrderPricing;
  shipping_address_snapshot: SavedAddress;
  shipping: OrderShipping;
  items: OrderDetailItem[];
  histories: OrderHistoryEntry[];
  transactions: OrderTransaction[];
  created_at?: string;
  payment_expires_at?: string | null;
}

export interface CreateOrderResponse {
  order_id?: number;
  order_code: string;
  order_status: OrderStatus;
  payment_status: PaymentStatus;
  payment_method: PaymentMethod;
  total_amount: number;
  payment_expires_at?: string | null;
  payment_action?: PaymentAction | null;
}

export interface RetryPaymentResponse {
  order_code: string;
  payment_action: PaymentAction;
}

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
