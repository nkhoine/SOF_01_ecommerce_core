import type { CarrierCode, OrderStatus, PaymentMethod, PaymentStatus } from '@/lib/api-types';

export interface StatusStyle {
  label: string;
  bg: string;
  text: string;
  border: string;
}

export const ORDER_STATUS_META: Record<OrderStatus, StatusStyle> = {
  PENDING_PAYMENT: {
    label: 'Chờ thanh toán',
    bg: '#FEF3C7',
    text: '#92400E',
    border: '#FCD34D',
  },
  PENDING_CONFIRMATION: {
    label: 'Chờ xác nhận (COD)',
    bg: '#E0F2FE',
    text: '#075985',
    border: '#7DD3FC',
  },
  PAID: {
    label: 'Đã thanh toán',
    bg: '#D1FAE5',
    text: '#065F46',
    border: '#6EE7B7',
  },
  PROCESSING: {
    label: 'Đang chuẩn bị hàng',
    bg: '#E0E7FF',
    text: '#3730A3',
    border: '#A5B4FC',
  },
  SHIPPING: {
    label: 'Đang giao hàng',
    bg: '#DBEAFE',
    text: '#1E40AF',
    border: '#93C5FD',
  },
  DELIVERED: {
    label: 'Đã giao hàng',
    bg: '#CCFBF1',
    text: '#115E59',
    border: '#5EEAD4',
  },
  COMPLETED: {
    label: 'Hoàn tất',
    bg: '#DCFCE7',
    text: '#166534',
    border: '#86EFAC',
  },
  CANCELLED: {
    label: 'Đã hủy',
    bg: '#F1F5F9',
    text: '#334155',
    border: '#CBD5E1',
  },
  FAILED_DELIVERY: {
    label: 'Giao thất bại',
    bg: '#FFE4E6',
    text: '#9F1239',
    border: '#FDA4AF',
  },
  REFUNDED: {
    label: 'Đã hoàn tiền',
    bg: '#F3E8FF',
    text: '#6B21A8',
    border: '#D8B4FE',
  },
};

export const PAYMENT_STATUS_META: Record<PaymentStatus, StatusStyle> = {
  UNPAID: {
    label: 'Chưa thanh toán',
    bg: '#F1F5F9',
    text: '#334155',
    border: '#CBD5E1',
  },
  PENDING_VERIFICATION: {
    label: 'Đang xác thực',
    bg: '#FEF3C7',
    text: '#92400E',
    border: '#FCD34D',
  },
  PAID: {
    label: 'Đã thu tiền',
    bg: '#D1FAE5',
    text: '#065F46',
    border: '#6EE7B7',
  },
  REFUND_PENDING: {
    label: 'Đang hoàn tiền',
    bg: '#FFEDD5',
    text: '#9A3412',
    border: '#FDBA74',
  },
  REFUNDED: {
    label: 'Đã hoàn tiền',
    bg: '#F3E8FF',
    text: '#6B21A8',
    border: '#D8B4FE',
  },
  REFUND_FAILED: {
    label: 'Hoàn tiền lỗi',
    bg: '#FEE2E2',
    text: '#991B1B',
    border: '#FCA5A5',
  },
  CONFLICT: {
    label: 'Xung đột TT (EX-04)',
    bg: '#FFE4E6',
    text: '#9F1239',
    border: '#FDA4AF',
  },
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  VNPAY: 'Chuyển khoản ngân hàng (VietQR / SePay)',
  MOMO: 'Ví MoMo',
  ZALOPAY: 'Ví ZaloPay',
  CARD: 'Thẻ nội địa / Quốc tế',
  COD: 'Thanh toán khi nhận hàng (COD)',
};

export const CARRIER_OPTIONS: Array<{ code: CarrierCode; name: string; desc: string }> = [
  { code: 'GHN', name: 'GHN', desc: 'Giao hàng tiêu chuẩn' },
  { code: 'GHTK', name: 'GHTK', desc: 'Tiết kiệm GHTK' },
  { code: 'VIETTEL_POST', name: 'Viettel Post', desc: 'Chuyển phát nhanh VTP' },
  { code: 'JT', name: 'J&T Express', desc: 'Giao nhanh J&T' },
];

export const PROVINCE_PRESETS = [
  { province_code: '79', district_code: '764', ward_code: '26881', label: 'TP. Hồ Chí Minh' },
  { province_code: '01', district_code: '001', ward_code: '00001', label: 'Hà Nội' },
  { province_code: '48', district_code: '492', ward_code: '20230', label: 'Đà Nẵng' },
  { province_code: '56', district_code: '568', ward_code: '22330', label: 'Khánh Hòa' },
];

export const CANCEL_REASON_OPTIONS = [
  { code: 'CHANGE_MIND', label: 'Đổi ý, không muốn mua nữa' },
  { code: 'WRONG_ADDRESS', label: 'Cập nhật lại địa chỉ / SĐT nhận hàng' },
  { code: 'CHANGE_VOUCHER', label: 'Muốn đổi mã giảm giá khác' },
  { code: 'CHANGE_VARIANT', label: 'Muốn đổi màu sắc / kích cỡ' },
  { code: 'OTHER', label: 'Lý do khác' },
];

export const ORDER_FILTER_TABS: Array<{ key: 'ALL' | OrderStatus; label: string }> = [
  { key: 'ALL', label: 'Tất cả' },
  { key: 'PENDING_PAYMENT', label: 'Chờ TT' },
  { key: 'PENDING_CONFIRMATION', label: 'Chờ xác nhận' },
  { key: 'PROCESSING', label: 'Đang chuẩn bị' },
  { key: 'SHIPPING', label: 'Đang giao' },
  { key: 'DELIVERED', label: 'Đã giao' },
  { key: 'COMPLETED', label: 'Hoàn tất' },
  { key: 'CANCELLED', label: 'Đã hủy' },
];

export const DEMO_BUYER_ACCOUNTS = [
  {
    email: 'an.buyer@test.vn',
    label: 'An (Buyer chuẩn)',
    note: 'Có sẵn địa chỉ & giỏ hàng đầy đủ',
  },
  {
    email: 'binh.buyer@test.vn',
    label: 'Bình (Test EX-01)',
    note: 'Giỏ hàng có SKU hết hàng & thiếu tồn',
  },
  {
    email: 'bomhang1.buyer@test.vn',
    label: 'Khóa COD (Test BR-09)',
    note: 'Tài khoản bị khóa COD',
  },
] as const;
