import { chatTools } from '@/features/chat/tools';
import type { ChatContext, ChatProvider, ChatReply, QuickAction } from '@/features/chat/types';
import { ApiClientError } from '@/lib/http';

export const DEFAULT_QUICK_REPLIES: QuickAction[] = [
  {
    id: 'qa-products',
    label: 'Tìm sản phẩm',
    prompt: 'Gợi ý sản phẩm nổi bật',
    intent: 'SEARCH_PRODUCTS',
  },
  {
    id: 'qa-orders',
    label: 'Đơn hàng của tôi',
    prompt: 'Xem đơn hàng của tôi',
    intent: 'MY_ORDERS',
  },
  {
    id: 'qa-cart',
    label: 'Giỏ hàng của tôi',
    prompt: 'Kiểm tra giỏ hàng của tôi',
    intent: 'MY_CART',
  },
  {
    id: 'qa-vouchers',
    label: 'Mã giảm giá',
    prompt: 'Có mã giảm giá voucher nào?',
    intent: 'AVAILABLE_VOUCHERS',
  },
  {
    id: 'qa-cod',
    label: 'COD & Giữ chỗ 15p',
    prompt: 'Chính sách COD và giữ hàng 15 phút',
    intent: 'POLICY_COD_HOLD',
  },
  {
    id: 'qa-sepay',
    label: 'Thanh toán SePay',
    prompt: 'Hướng dẫn thanh toán SePay VietQR',
    intent: 'POLICY_SEPAY',
  },
];

function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function includesAny(normalized: string, keywords: string[]): boolean {
  return keywords.some((kw) => normalized.includes(kw));
}

function extractOrderCode(raw: string): string | null {
  const match = raw.toUpperCase().match(/\bORD-[A-Z0-9-]+\b/);
  return match ? match[0] : null;
}

function extractProductKeyword(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(
      /^(tìm|tim|kiếm|kiem|mua|xem|có|co|cho mình|cho minh|tôi muốn|toi muon|bạn có|ban co|gợi ý|goi y)\s+/i,
      ''
    )
    .replace(/^(sản phẩm|san pham|mẫu|mau|đồ|do|mặt hàng|mat hang)\s+/i, '')
    .replace(/\s+(nào|nao|không|khong|nhé|nhe|ạ|a|với|voi|đi|di|nổi bật|noi bat)$/i, '')
    .trim();

  const norm = normalizeText(cleaned);
  if (
    !cleaned ||
    norm === 'san pham' ||
    norm === 'goi y san pham' ||
    norm === 'noi bat' ||
    norm === 'hang'
  ) {
    return '';
  }
  return cleaned;
}

function requireLoginReply(featureLabel: string): ChatReply {
  return {
    text: `Bạn vui lòng đăng nhập để mình kiểm tra ${featureLabel} đúng theo tài khoản của bạn nhé.`,
    actions: [{ label: 'Đăng nhập ngay', href: '/login', variant: 'primary' }],
    quickReplies: DEFAULT_QUICK_REPLIES.slice(0, 4),
  };
}

function requireBuyerReply(featureLabel: string, role: string): ChatReply {
  return {
    text: `Tài khoản hiện tại của bạn đang ở vai trò ${role}. Chức năng tra cứu ${featureLabel} dành cho tài khoản khách mua hàng (BUYER).`,
    actions: [{ label: 'Mở cổng quản trị WMS', href: '/wms', variant: 'secondary' }],
  };
}

function handleApiError(err: unknown, fallbackMessage: string): ChatReply {
  if (err instanceof ApiClientError) {
    if (err.status === 401) {
      return requireLoginReply('dữ liệu tài khoản');
    }
    if (err.status === 404) {
      return {
        text: err.message || 'Mình không tìm thấy dữ liệu bạn yêu cầu.',
      };
    }
    return {
      text: err.message || fallbackMessage,
    };
  }
  return { text: fallbackMessage };
}

function replyPolicyCodHold(): ChatReply {
  return {
    text:
      'Chính sách COD & Giữ chỗ tồn kho (Soft Lock):\n' +
      '• COD hỗ trợ đơn tối đa 5.000.000 ₫. Đơn lớn hơn cần thanh toán trực tuyến.\n' +
      '• Tài khoản có từ 3 lần giao thất bại trở lên sẽ tạm khóa COD để tránh hoàn hàng.\n' +
      '• Khi tạo đơn thanh toán online, hệ thống giữ chỗ tồn kho tạm thời (Soft Lock) trong 15 phút. Quá hạn chưa thanh toán, đơn tự động hủy và nhả lại tồn kho + voucher.',
    actions: [{ label: 'Xem sản phẩm', href: '/', variant: 'secondary' }],
  };
}

function replyPolicySePay(): ChatReply {
  return {
    text:
      'Hướng dẫn thanh toán SePay VietQR:\n' +
      '1. Tại trang Thanh toán, chọn phương thức chuyển khoản online (VNPAY/MOMO/ZALOPAY/CARD).\n' +
      '2. Quét mã VietQR hiển thị trên màn hình hoặc chuyển khoản đúng số tiền & nội dung mã đơn.\n' +
      '3. Hệ thống tự động đối chiếu qua Webhook SePay và cập nhật trạng thái đơn sang Đã thanh toán ngay lập tức (trang chờ tự động polling mỗi vài giây).',
    actions: [{ label: 'Đi tới giỏ hàng', href: '/cart', variant: 'secondary' }],
  };
}

function replyPolicyCancelRefund(): ChatReply {
  return {
    text:
      'Chính sách Hủy đơn & Hoàn tiền:\n' +
      '• Đơn chưa đóng gói (Chờ thanh toán / Chờ xác nhận / Đã thanh toán) có thể hủy ngay trên trang chi tiết đơn.\n' +
      '• Khi hủy thành công, tồn kho giữ chỗ và mã giảm giá (voucher) được hoàn trả tự động.\n' +
      '• Với đơn đã thanh toán online, hệ thống chuyển sang trạng thái chờ hoàn tiền (dự kiến 1–14 ngày làm việc tùy ngân hàng/ví).',
    actions: [{ label: 'Xem đơn hàng', href: '/orders', variant: 'secondary' }],
  };
}

async function handleOrdersLookup(context: ChatContext): Promise<ChatReply> {
  if (!context.user) return requireLoginReply('đơn hàng của bạn');
  try {
    const orders = await chatTools.getMyOrders();
    if (orders.length === 0) {
      return {
        text: 'Bạn chưa có đơn hàng nào. Mình gợi ý bạn dạo xem sản phẩm nhé!',
        actions: [{ label: 'Khám phá sản phẩm', href: '/', variant: 'primary' }],
      };
    }
    return {
      text: `Mình tìm thấy ${orders.length} đơn hàng gần nhất của bạn. Bấm vào từng đơn để xem chi tiết:`,
      orders,
      actions: [{ label: 'Xem tất cả đơn hàng', href: '/orders', variant: 'secondary' }],
    };
  } catch (err) {
    return handleApiError(err, 'Hiện chưa tải được danh sách đơn hàng. Bạn thử lại sau nhé.');
  }
}

async function handleOrderByCode(orderCode: string, context: ChatContext): Promise<ChatReply> {
  if (!context.user) return requireLoginReply(`đơn hàng ${orderCode}`);
  try {
    const order = await chatTools.getOrderByCode(orderCode);
    return {
      text: `Đây là thông tin đơn hàng ${order.orderCode}:`,
      orders: [order],
      actions: [
        { label: `Mở chi tiết ${order.orderCode}`, href: `/orders/${order.orderCode}`, variant: 'primary' },
      ],
    };
  } catch (err) {
    return handleApiError(err, `Không tìm thấy đơn hàng ${orderCode} hoặc bạn không có quyền xem đơn này.`);
  }
}

async function handleCartLookup(context: ChatContext): Promise<ChatReply> {
  if (!context.user) return requireLoginReply('giỏ hàng của bạn');
  if (context.user.role !== 'BUYER') {
    return requireBuyerReply('giỏ hàng', context.user.role);
  }
  try {
    const cart = await chatTools.getMyCart();
    if (cart.totalItemsCount === 0) {
      return {
        text: 'Giỏ hàng của bạn đang trống. Hãy chọn vài món yêu thích nhé!',
        actions: [{ label: 'Mua sắm ngay', href: '/', variant: 'primary' }],
      };
    }
    const warningNote =
      cart.warningCount > 0
        ? ` Lưu ý: Có ${cart.warningCount} sản phẩm đang thiếu hoặc hết hàng, bạn nên kiểm tra lại trước khi đặt.`
        : ' Tất cả sản phẩm đều sẵn sàng để đặt hàng.';
    return {
      text: `Giỏ hàng hiện có ${cart.totalItemsCount} mặt hàng (${cart.totalQuantity} sản phẩm).${warningNote}`,
      cartSummary: cart,
      actions: [
        { label: 'Mở giỏ hàng', href: '/cart', variant: 'primary' },
        ...(cart.warningCount === 0
          ? [{ label: 'Thanh toán ngay', href: '/checkout', variant: 'secondary' as const }]
          : []),
      ],
    };
  } catch (err) {
    return handleApiError(err, 'Hiện chưa tải được giỏ hàng của bạn. Bạn thử lại sau nhé.');
  }
}

async function handleVouchersLookup(context: ChatContext): Promise<ChatReply> {
  if (!context.user) return requireLoginReply('mã giảm giá (voucher)');
  if (context.user.role !== 'BUYER') {
    return requireBuyerReply('voucher cá nhân', context.user.role);
  }
  try {
    const vouchers = await chatTools.getAvailableVouchers();
    if (vouchers.length === 0) {
      return {
        text: 'Hiện tại chưa có mã giảm giá nào khả dụng cho tài khoản của bạn.',
      };
    }
    const eligibleCount = vouchers.filter((v) => v.isEligible).length;
    return {
      text:
        eligibleCount > 0
          ? `Có ${eligibleCount}/${vouchers.length} mã giảm giá đủ điều kiện áp dụng ngay cho giỏ hàng hiện tại của bạn. Bấm vào nút sao chép để dùng tại trang Thanh toán:`
          : `Hiện có ${vouchers.length} mã giảm giá (chưa đủ điều kiện đơn tối thiểu với giỏ hàng hiện tại). Bạn có thể xem số tiền cần mua thêm bên dưới:`,
      vouchers,
      actions: [{ label: 'Đi tới thanh toán', href: '/checkout', variant: 'secondary' }],
    };
  } catch (err) {
    return handleApiError(err, 'Hiện chưa tải được danh sách mã giảm giá. Bạn thử lại sau nhé.');
  }
}

async function handleProductSearch(keyword: string): Promise<ChatReply> {
  try {
    const products = await chatTools.searchProducts(keyword);
    if (products.length === 0) {
      return {
        text: keyword
          ? `Mình chưa tìm thấy sản phẩm nào khớp với "${keyword}". Bạn thử từ khóa khác ngắn hơn nhé (ví dụ: áo thun, giày, laptop, bàn phím).`
          : 'Hiện cửa hàng chưa có sản phẩm nào đang mở bán.',
        quickReplies: DEFAULT_QUICK_REPLIES,
      };
    }
    return {
      text: keyword
        ? `Mình tìm thấy ${products.length} sản phẩm phù hợp với "${keyword}":`
        : 'Một số sản phẩm đang có sẵn tại cửa hàng:',
      products,
      actions: [
        {
          label: keyword ? `Xem thêm "${keyword}"` : 'Xem tất cả sản phẩm',
          href: keyword ? `/?keyword=${encodeURIComponent(keyword)}` : '/',
          variant: 'secondary',
        },
      ],
    };
  } catch (err) {
    return handleApiError(err, 'Hiện chưa tìm được sản phẩm. Bạn thử lại sau nhé.');
  }
}

export class RuleBasedChatProvider implements ChatProvider {
  readonly name = 'rule-based-v1';

  async sendMessage(input: string, context: ChatContext): Promise<ChatReply> {
    const raw = input.trim();
    const norm = normalizeText(raw);

    // 1. Ưu tiên intent gắn sẵn từ nút bấm nhanh (Quick Reply)
    switch (context.intent) {
      case 'SEARCH_PRODUCTS':
        return handleProductSearch('');
      case 'MY_ORDERS':
        return handleOrdersLookup(context);
      case 'MY_CART':
        return handleCartLookup(context);
      case 'AVAILABLE_VOUCHERS':
        return handleVouchersLookup(context);
      case 'POLICY_COD_HOLD':
        return replyPolicyCodHold();
      case 'POLICY_SEPAY':
        return replyPolicySePay();
      case 'POLICY_CANCEL_REFUND':
        return replyPolicyCancelRefund();
      default:
        break;
    }

    if (!norm) {
      return {
        text: 'Bạn cần mình hỗ trợ gì ạ? Chọn nhanh một mục bên dưới hoặc gõ tên sản phẩm / mã đơn hàng (ORD-...).',
        quickReplies: DEFAULT_QUICK_REPLIES,
      };
    }

    // 2. Chào hỏi
    if (
      includesAny(norm, ['xin chao', 'hello', 'hi ', 'chao ban', 'chao shop', 'alo']) ||
      norm === 'hi' ||
      norm === 'chao'
    ) {
      const greetingName = context.user ? ` ${context.user.full_name}` : '';
      return {
        text: `Chào${greetingName}! Mình là trợ lý ECom. Mình có thể tra cứu sản phẩm, đơn hàng, giỏ hàng, mã giảm giá và giải đáp chính sách thanh toán cho bạn.`,
        quickReplies: DEFAULT_QUICK_REPLIES,
      };
    }

    // 3. Tra cứu mã đơn hàng cụ thể ORD-...
    const orderCode = extractOrderCode(raw);
    if (orderCode) {
      return handleOrderByCode(orderCode, context);
    }

    // 4. Hỏi về giỏ hàng
    if (includesAny(norm, ['gio hang', 'cart', 'trong gio'])) {
      return handleCartLookup(context);
    }

    // 5. Hỏi về đơn hàng / vận đơn / giao hàng
    if (
      includesAny(norm, [
        'don hang',
        'van don',
        'tra cuu don',
        'tinh trang don',
        'lich su mua',
        'order',
      ])
    ) {
      return handleOrdersLookup(context);
    }

    // 6. Hỏi về voucher / mã giảm giá / freeship
    if (includesAny(norm, ['voucher', 'ma giam gia', 'khuyen mai', 'freeship', 'giam gia', 'coupon'])) {
      return handleVouchersLookup(context);
    }

    // 7. Hỏi về chính sách hủy đơn / hoàn tiền
    if (includesAny(norm, ['huy don', 'hoan tien', 'refund', 'cancel', 'doi tra'])) {
      return replyPolicyCancelRefund();
    }

    // 8. Hỏi về SePay / QR / thanh toán online
    if (includesAny(norm, ['sepay', 'vietqr', 'ma qr', 'chuyen khoan', 'vnpay', 'momo', 'zalopay', 'thanh toan'])) {
      return replyPolicySePay();
    }

    // 9. Hỏi về COD / phí ship / giữ chỗ 15 phút
    if (includesAny(norm, ['cod', 'tien mat', 'giu cho', 'giu hang', '15 phut', '15p', 'soft lock', 'phi ship', 'giao hang'])) {
      return replyPolicyCodHold();
    }

    // 10. Hỏi tìm sản phẩm rõ ràng hoặc câu tự do -> thử tìm sản phẩm trong kho
    const isExplicitSearch = includesAny(norm, ['tim ', 'kiem ', 'san pham', 'mua ', 'goi y', 'co ban']);
    const keyword = extractProductKeyword(raw);

    try {
      const products = await chatTools.searchProducts(keyword);
      if (products.length > 0) {
        return {
          text: keyword
            ? `Mình tìm thấy ${products.length} sản phẩm liên quan đến "${keyword}":`
            : 'Một số sản phẩm đang có sẵn tại cửa hàng:',
          products,
          actions: [
            {
              label: keyword ? `Xem tất cả "${keyword}"` : 'Xem tất cả sản phẩm',
              href: keyword ? `/?keyword=${encodeURIComponent(keyword)}` : '/',
              variant: 'secondary',
            },
          ],
        };
      }
    } catch {
      // Bỏ qua lỗi mạng khi fallback search để rơi xuống gợi ý mặc định
    }

    if (isExplicitSearch && keyword) {
      return {
        text: `Mình chưa tìm thấy sản phẩm nào khớp với "${keyword}". Bạn thử gõ tên ngắn hơn (VD: áo thun, giày, laptop, bàn phím) hoặc chọn nhanh bên dưới nhé.`,
        quickReplies: DEFAULT_QUICK_REPLIES,
      };
    }

    // 11. Không khớp kịch bản & không tìm thấy sản phẩm
    return {
      text: 'Mình chưa hiểu rõ câu hỏi này lắm. Bạn có thể chọn nhanh một chức năng bên dưới hoặc gõ tên sản phẩm / mã đơn hàng (ví dụ: ORD-...) nhé!',
      quickReplies: DEFAULT_QUICK_REPLIES,
    };
  }
}

/**
 * Instance mặc định dùng cho ChatbotWidget.
 * Giai đoạn 2: Đổi dòng này sang `new AiAgentChatProvider()` để bật AI Agent.
 */
export const defaultChatProvider: ChatProvider = new RuleBasedChatProvider();
