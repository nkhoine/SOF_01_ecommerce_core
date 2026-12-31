import { listProducts } from '@/features/catalog/api';
import { getCart } from '@/features/cart/api';
import { getAvailableVouchers } from '@/features/checkout/api';
import { getOrderDetail, listOrders } from '@/features/order/api';
import type {
  CartSummaryCard,
  OrderCardItem,
  ProductCardItem,
  VoucherCardItem,
} from '@/features/chat/types';

/**
 * Tool 1: Tìm kiếm sản phẩm thật trong kho (GET /api/bff/products?keyword=...&page_size=4)
 */
export async function searchProducts(keyword: string): Promise<ProductCardItem[]> {
  const res = await listProducts({
    keyword: keyword.trim() || undefined,
    page: 1,
    page_size: 4,
  });

  return res.data.items.map((item) => ({
    productId: item.product_id,
    name: item.product_name,
    slug: item.slug,
    categoryName: item.category_name,
    minPrice: item.min_sale_price,
    maxPrice: item.max_sale_price,
    thumbnailUrl: item.thumbnail_url,
    availableStock: item.total_available_stock,
  }));
}

/**
 * Tool 2: Lấy 5 đơn hàng gần nhất của user đang đăng nhập (GET /api/bff/orders?page=1&page_size=5)
 */
export async function getMyOrders(): Promise<OrderCardItem[]> {
  const res = await listOrders({ page: 1, page_size: 5 });

  return res.data.items.map((item) => ({
    orderCode: item.order_code,
    orderStatus: item.order_status,
    paymentStatus: item.payment_status,
    paymentMethod: item.payment_method,
    totalAmount: item.total_amount,
    itemCount: item.item_count,
    createdAt: item.created_at,
    carrierCode: item.carrier_code,
    trackingCode: item.tracking_code,
  }));
}

/**
 * Tool 3: Tra cứu chi tiết đơn hàng theo mã ORD-... (GET /api/bff/orders/{orderCode})
 */
export async function getOrderByCode(orderCode: string): Promise<OrderCardItem> {
  const res = await getOrderDetail(orderCode.toUpperCase());
  const d = res.data;

  return {
    orderCode: d.order_code,
    orderStatus: d.order_status,
    paymentStatus: d.payment_status,
    paymentMethod: d.payment_method,
    totalAmount: d.pricing.total_amount,
    itemCount: d.items.reduce((sum, i) => sum + i.quantity, 0),
    createdAt: d.timestamps.created_at ?? new Date().toISOString(),
    carrierCode: d.shipping.carrier_code,
    trackingCode: d.shipping.tracking_code,
  };
}

/**
 * Tool 4: Lấy thông tin giỏ hàng hiện tại của user (GET /api/bff/cart)
 */
export async function getMyCart(): Promise<CartSummaryCard> {
  const res = await getCart();
  const data = res.data;
  const subtotal = data.items.reduce((sum, item) => sum + item.line_total, 0);

  const warningItems = data.items
    .filter((item) => item.warning_code !== null)
    .map((item) => ({
      name: item.product_name,
      warningCode: item.warning_code as 'OUT_OF_STOCK' | 'INSUFFICIENT_STOCK' | 'SKU_UNAVAILABLE',
      availableStock: item.available_stock,
      requestedQty: item.quantity,
    }));

  return {
    totalItemsCount: data.total_items_count,
    totalQuantity: data.total_quantity,
    subtotal,
    warningCount: warningItems.length,
    warningItems,
  };
}

/**
 * Tool 5: Lấy danh sách voucher khả dụng cho user (GET /api/bff/vouchers/available)
 * Tự động lấy tổng tiền & danh sách SKU từ giỏ hàng nếu có để tính điều kiện áp dụng chính xác.
 */
export async function getAvailableVouchersForUser(): Promise<VoucherCardItem[]> {
  let orderAmount = 0;
  let skuIds: number[] = [];

  try {
    const cartRes = await getCart();
    const purchasable = cartRes.data.items.filter((i) => i.is_purchasable);
    orderAmount = purchasable.reduce((sum, i) => sum + i.line_total, 0);
    skuIds = purchasable.map((i) => i.sku_id);
  } catch {
    // Fallback với orderAmount = 0 nếu chưa có giỏ hoặc lỗi đọc giỏ
  }

  const res = await getAvailableVouchers(orderAmount, skuIds);
  const combined = [...res.data.order_vouchers, ...res.data.shipping_vouchers];

  return combined.slice(0, 8).map((v) => ({
    voucherId: v.voucher_id,
    code: v.code,
    scope: v.voucher_scope,
    discountType: v.discount_type,
    discountValue: v.discount_value,
    maxDiscount: v.max_discount,
    minOrderValue: v.min_order_value,
    isEligible: v.is_eligible,
    shortfallAmount: v.shortfall_amount,
  }));
}

/**
 * Giai đoạn 2 (AI Agent): Export danh sách tools để đăng ký Function Calling / tool execution phía server/client.
 */
export const chatTools = {
  searchProducts,
  getMyOrders,
  getOrderByCode,
  getMyCart,
  getAvailableVouchers: getAvailableVouchersForUser,
};
