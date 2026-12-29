import type { CarrierCode, OnlinePaymentMethod, OrderStatus, PaymentMethod, PaymentStatus } from '@/lib/api-types';

export const PRODUCT_CATEGORIES = [
  'Tất cả',
  'Thời trang nam',
  'Thời trang nữ',
  'Giày dép',
  'Phụ kiện',
  'Công nghệ',
  'Gia dụng',
] as const;

export const ORDER_STATUS_META: Record<OrderStatus, { label: string; className: string }> = {
  PENDING_PAYMENT: {
    label: 'Chờ thanh toán',
    className: 'bg-amber-50 text-amber-800 ring-amber-600/20',
  },
  PENDING_CONFIRMATION: {
    label: 'Chờ xác nhận (COD)',
    className: 'bg-sky-50 text-sky-800 ring-sky-600/20',
  },
  PAID: {
    label: 'Đã thanh toán',
    className: 'bg-emerald-50 text-emerald-800 ring-emerald-600/20',
  },
  PROCESSING: {
    label: 'Đang chuẩn bị hàng',
    className: 'bg-indigo-50 text-indigo-800 ring-indigo-600/20',
  },
  SHIPPING: {
    label: 'Đang giao hàng',
    className: 'bg-blue-50 text-blue-800 ring-blue-600/20',
  },
  DELIVERED: {
    label: 'Đã giao hàng',
    className: 'bg-teal-50 text-teal-800 ring-teal-600/20',
  },
  COMPLETED: {
    label: 'Hoàn tất',
    className: 'bg-green-50 text-green-800 ring-green-600/20',
  },
  CANCELLED: {
    label: 'Đã hủy',
    className: 'bg-slate-100 text-slate-700 ring-slate-500/20',
  },
  FAILED_DELIVERY: {
    label: 'Giao thất bại',
    className: 'bg-rose-50 text-rose-800 ring-rose-600/20',
  },
  REFUNDED: {
    label: 'Đã hoàn tiền',
    className: 'bg-purple-50 text-purple-800 ring-purple-600/20',
  },
};

export const PAYMENT_STATUS_META: Record<PaymentStatus, { label: string; className: string }> = {
  UNPAID: {
    label: 'Chưa thanh toán',
    className: 'bg-slate-100 text-slate-700 ring-slate-500/20',
  },
  PENDING_VERIFICATION: {
    label: 'Đang xác thực',
    className: 'bg-amber-50 text-amber-800 ring-amber-600/20',
  },
  PAID: {
    label: 'Đã thu tiền',
    className: 'bg-emerald-50 text-emerald-800 ring-emerald-600/20',
  },
  REFUND_PENDING: {
    label: 'Đang hoàn tiền',
    className: 'bg-orange-50 text-orange-800 ring-orange-600/20',
  },
  REFUNDED: {
    label: 'Đã hoàn tiền',
    className: 'bg-purple-50 text-purple-800 ring-purple-600/20',
  },
  REFUND_FAILED: {
    label: 'Hoàn tiền lỗi',
    className: 'bg-red-50 text-red-800 ring-red-600/20',
  },
  CONFLICT: {
    label: 'Xung đột TT (EX-04)',
    className: 'bg-rose-50 text-rose-800 ring-rose-600/20',
  },
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  VNPAY: 'VNPay QR / Ngân hàng',
  MOMO: 'Ví MoMo',
  ZALOPAY: 'Ví ZaloPay',
  CARD: 'Thẻ nội địa / Quốc tế',
  COD: 'Thanh toán khi nhận hàng (COD)',
};

export const ONLINE_PAYMENT_METHODS: OnlinePaymentMethod[] = ['VNPAY', 'MOMO', 'ZALOPAY', 'CARD'];

export const CARRIER_OPTIONS: Array<{ code: CarrierCode; name: string; desc: string }> = [
  { code: 'GHN', name: 'GHN', desc: 'Giao hàng tiêu chuẩn' },
  { code: 'GHTK', name: 'GHTK', desc: 'Tiết kiệm GHTK' },
  { code: 'VIETTEL_POST', name: 'Viettel Post', desc: 'Chuyển phát nhanh VTP' },
  { code: 'JT', name: 'J&T Express', desc: 'Giao nhanh J&T' },
];

export const PROVINCE_PRESETS = [
  { province_code: '79', district_code: '764', ward_code: '26881', label: 'TP. Hồ Chí Minh (Nội thành - 22k gốc)' },
  { province_code: '01', district_code: '001', ward_code: '00001', label: 'Hà Nội (Liên vùng - 30k gốc)' },
  { province_code: '48', district_code: '492', ward_code: '20230', label: 'Đà Nẵng (Liên vùng - 30k gốc)' },
  { province_code: '56', district_code: '568', ward_code: '22330', label: 'Khánh Hòa (Tỉnh khác - 35k gốc)' },
];

export const CANCEL_REASON_OPTIONS = [
  { code: 'CHANGE_MIND', label: 'Đổi ý, không muốn mua nữa' },
  { code: 'WRONG_ADDRESS', label: 'Cập nhật lại địa chỉ / SĐT nhận hàng' },
  { code: 'CHANGE_VOUCHER', label: 'Muốn đổi mã giảm giá khác' },
  { code: 'CHANGE_VARIANT', label: 'Muốn đổi màu sắc / kích cỡ' },
  { code: 'OTHER', label: 'Lý do khác' },
];

export const DEMO_ACCOUNTS = [
  {
    email: 'an.buyer@test.vn',
    role: 'BUYER',
    label: 'An (Buyer chuẩn)',
    note: 'Có sẵn địa chỉ & giỏ hàng đầy đủ',
  },
  {
    email: 'binh.buyer@test.vn',
    role: 'BUYER',
    label: 'Bình (Test EX-01)',
    note: 'Giỏ hàng có SKU hết hàng & thiếu tồn',
  },
  {
    email: 'bomhang1.buyer@test.vn',
    role: 'BUYER',
    label: 'Phạm Văn Khóa COD',
    note: 'Tài khoản bị khóa COD (test BR-09)',
  },
  {
    email: 'kho1.wms@test.vn',
    role: 'WAREHOUSE',
    label: 'Lê Minh Kho (HCM)',
    note: 'Xác nhận đơn, tạo vận đơn, nhập hoàn',
  },
  {
    email: 'seller1@test.vn',
    role: 'SELLER',
    label: 'Thu Hương (Seller)',
    note: 'Xác nhận đơn & duyệt yêu cầu hủy',
  },
  {
    email: 'admin@test.vn',
    role: 'ADMIN',
    label: 'Quản trị hệ thống',
    note: 'Toàn quyền WMS + Hoàn tiền thủ công',
  },
] as const;

export const CHECKOUT_STORAGE_KEY = 'ec_checkout_selected_items_v1';
