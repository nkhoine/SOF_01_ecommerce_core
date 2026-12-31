import type { AuthUser, OrderStatus, PaymentStatus } from '@/lib/api-types';

export type ChatRole = 'bot' | 'user';

export interface QuickAction {
  id: string;
  label: string;
  prompt: string;
  intent?: ChatIntentKey;
}

export type ChatIntentKey =
  | 'SEARCH_PRODUCTS'
  | 'MY_ORDERS'
  | 'MY_CART'
  | 'AVAILABLE_VOUCHERS'
  | 'POLICY_COD_HOLD'
  | 'POLICY_SEPAY'
  | 'POLICY_CANCEL_REFUND';

export interface ChatLinkAction {
  label: string;
  href: string;
  variant?: 'primary' | 'secondary';
}

export interface ProductCardItem {
  productId: number;
  name: string;
  slug: string;
  categoryName: string | null;
  minPrice: number;
  maxPrice: number;
  thumbnailUrl: string | null;
  availableStock: number;
}

export interface OrderCardItem {
  orderCode: string;
  orderStatus: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: string;
  totalAmount: number;
  itemCount: number;
  createdAt: string;
  carrierCode?: string | null;
  trackingCode?: string | null;
}

export interface VoucherCardItem {
  voucherId: number;
  code: string;
  scope: 'ORDER' | 'SHIPPING';
  discountType: 'FIXED_AMOUNT' | 'PERCENTAGE';
  discountValue: number;
  maxDiscount: number | null;
  minOrderValue: number;
  isEligible: boolean;
  shortfallAmount: number;
}

export interface CartSummaryCard {
  totalItemsCount: number;
  totalQuantity: number;
  subtotal: number;
  warningCount: number;
  warningItems: Array<{
    name: string;
    warningCode: 'OUT_OF_STOCK' | 'INSUFFICIENT_STOCK' | 'SKU_UNAVAILABLE';
    availableStock: number;
    requestedQty: number;
  }>;
}

export interface ChatReply {
  text: string;
  products?: ProductCardItem[];
  orders?: OrderCardItem[];
  vouchers?: VoucherCardItem[];
  cartSummary?: CartSummaryCard;
  actions?: ChatLinkAction[];
  quickReplies?: QuickAction[];
}

export interface ChatMessage extends ChatReply {
  id: string;
  role: ChatRole;
  createdAt: string;
}

export interface ChatContext {
  user: AuthUser | null;
  history?: ChatMessage[];
  intent?: ChatIntentKey;
}

/**
 * Giao diện chuẩn cho bộ xử lý chatbot.
 * Giai đoạn 1: RuleBasedChatProvider (chat-engine.ts).
 * Giai đoạn 2: Thay thế bằng AiAgentChatProvider gọi POST /api/chat (Function Calling) mà không cần sửa UI.
 */
export interface ChatProvider {
  readonly name: string;
  sendMessage(input: string, context: ChatContext): Promise<ChatReply>;
}
