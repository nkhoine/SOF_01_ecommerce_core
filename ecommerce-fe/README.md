# E-Commerce Core Frontend (`ecommerce-fe/`)

Ứng dụng web Thương mại Điện tử xây dựng bằng **Next.js 16 (App Router)**, **React 19**, **TypeScript** và **Tailwind CSS v4**, giao tiếp với Backend PHP (`BE/`) thông qua lớp trung gian **Next.js BFF** (lưu JWT trong cookie `HttpOnly` và lọc đường dẫn theo allowlist).

---

## 1. Cấu trúc thư mục

```text
ecommerce-fe/
├── app/
│   ├── (auth)/                 # /login, /register
│   ├── (shop)/                 # /cart, /checkout, /checkout/mock-gateway, /checkout/sepay,
│   │                           # /checkout/return, /orders, /orders/[orderCode],
│   │                           # /products/[slug], /profile
│   ├── (wms)/                  # /wms (Dashboard kho, sản phẩm, danh mục, voucher, người dùng)
│   ├── api/bff/                # Lớp BFF Route Handlers
│   │   ├── auth/login/route.ts       # Nhận JWT từ BE -> set cookie ec_access_token (HttpOnly)
│   │   ├── auth/logout/route.ts      # Xóa cookie phiên đăng nhập
│   │   ├── dev/simulate-3pl/route.ts # Giả lập webhook 3PL (chỉ dùng ở dev)
│   │   └── [...path]/route.ts        # Proxy theo allowlist sang BE /api/v1/* (chặn /webhooks/*)
│   ├── layout.tsx, page.tsx, globals.css
├── components/                 # UI dùng chung (SiteHeader, Modal, MoneyText, StatusBadge, Pagination, ToastProvider, ui/*)
├── features/                   # Cô lập theo domain nghiệp vụ
│   ├── auth/                   # AuthProvider, LoginForm, RegisterForm, ProfileView
│   ├── catalog/                # CatalogView, ProductDetailView, admin-api
│   ├── cart/                   # CartView (xử lý cảnh báo hết/thiếu hàng EX-01)
│   ├── chat/                   # Trợ lý chat hỗ trợ người dùng (chat-engine, tools, UI)
│   ├── checkout/               # CheckoutForm, CheckoutModals, VoucherPickerModal
│   ├── order/                  # OrdersListView, OrderDetail
│   ├── payment/                # MockGatewayView, SePayQrView, PaymentReturnView, usePaymentPolling
│   └── wms/                    # WmsDashboard, ProductManager, CategoryManager, SkuImageManager, VoucherManager, UserManager
├── hooks/                      # useIdempotencyKey, useServerCountdown
├── lib/                        # http, api-types, auth-cookie, env, format, constants, ui-action-registry
├── proxy.ts                    # Chặn route cần đăng nhập (/cart, /checkout, /orders, /wms) & phân quyền WMS
├── next.config.ts              # output: "standalone", cacheComponents, turbopack
└── Dockerfile                  # Multi-stage Node 20 Alpine build standalone
```

---

## 2. Cấu hình môi trường (`.env.local`)

```env
BE_API_BASE_URL=http://localhost:8000
# Đặt "true" trên production dùng HTTPS; để "false" khi chạy HTTP local
COOKIE_SECURE=false
```

> **Lưu ý Windows (IPv4 vs IPv6):** Nếu BE chạy bằng `php -S localhost:8000 -t BE/public`, PHP lắng nghe trên `[::1]:8000` (IPv6), vì vậy hãy đặt `BE_API_BASE_URL=http://localhost:8000`. Nếu muốn dùng `127.0.0.1`, hãy chạy BE với `php -S 127.0.0.1:8000 -t BE/public`.

> **Lưu ý đường dẫn:** Route Handler `app/api/bff/[...path]/route.ts` tự nối `/api/v1/` vào sau `BE_API_BASE_URL` (ví dụ `http://localhost:8000` → `http://localhost:8000/api/v1/...`).

---

## 3. Khởi chạy phát triển

```powershell
cd ecommerce-fe
npm install
npm run dev
```
Mở trình duyệt tại `http://localhost:3000`.

### Các lệnh kiểm tra & build
```powershell
npx tsc --noEmit   # Kiểm tra kiểu TypeScript
npm run lint       # Kiểm tra ESLint
npm run build      # Build production (standalone)
```

---

## 4. Các phân hệ & tính năng chính

- **Cửa hàng & Giỏ hàng:** Danh sách sản phẩm, lọc theo danh mục, chi tiết biến thể SKU, giỏ hàng đồng bộ tồn kho thời gian thực và hỗ trợ xử lý nhanh khi thiếu/hết hàng (`EX-01`).
- **Checkout & Voucher:** Kiểm tra giỏ hàng, chọn địa chỉ giao hàng, áp dụng đồng thời voucher đơn hàng & voucher vận chuyển, hiển thị rõ số tiền thiếu (`shortfall_amount`) khi chưa đủ điều kiện.
- **Thanh toán:**
  - `COD` (kiểm tra giới hạn tiền mặt & trạng thái khóa COD).
  - `Mock Gateway` (`/checkout/mock-gateway`) để test nhanh thành công/thất bại/webhook đến chậm.
  - `SePay VietQR` (`/checkout/sepay`) hiển thị mã QR chuyển khoản và tự động polling trạng thái thanh toán (`/checkout/return`).
- **Đơn hàng & Hồ sơ:** Theo dõi lịch sử đơn, chi tiết vận đơn, hủy đơn (có `Idempotency-Key`), xác nhận đã nhận hàng, quản lý hồ sơ & sổ địa chỉ.
- **Cổng quản trị & WMS (`/wms`):** Dành cho `WAREHOUSE`, `SELLER`, `ADMIN` với các tab:
  - Xử lý đơn hàng: Chờ xác nhận & đóng gói, Duyệt yêu cầu hủy, Đang chuẩn bị, Đang giao hàng, Chờ nhập hoàn kho, Xung đột thanh toán (`EX-04`), giả lập 3PL (dev).
  - Quản trị: Sản phẩm & ảnh SKU (`SELLER`/`ADMIN`), Danh mục (`SELLER`/`ADMIN`), Voucher (`SELLER`/`ADMIN`), Người dùng & trạng thái COD (`ADMIN`).

---

## 5. Kịch bản kiểm thử nhanh

Mật khẩu chung cho các tài khoản demo trong `mysql/seed.sql`: **`password`**

- **Auth BFF & Cookie HttpOnly:** Đăng nhập tại `/login` → kiểm tra DevTools *Application → Cookies* có `ec_access_token` (`HttpOnly`), `localStorage` không lưu token.
- **Chặn Allowlist BFF:** Truy cập `http://localhost:3000/api/bff/webhooks/payments/vnpay` → trả `403 ERR_BFF_FORBIDDEN_PATH`.
- **Luồng mua hàng chuẩn (`an.buyer@test.vn`):** Thêm sản phẩm → `/cart` → `/checkout` → chọn `GHN`, mã `GIAM50K` + `FREESHIP30K` → thanh toán online hoặc COD.
- **Hết/thiếu hàng (`binh.buyer@test.vn`):** Vào `/cart` để kiểm tra cảnh báo SKU hết hàng (`2088`) và thiếu tồn (`2090`).
- **Khóa COD (`bomhang1.buyer@test.vn`):** Thử chọn phương thức `COD` tại `/checkout` (`BR-09`).
- **WMS & 3PL (`kho1.wms@test.vn` / `admin@test.vn`):** Vào `/wms` → Xác nhận đơn → giả lập sự kiện 3PL (`PICKED_UP`, `DELIVERY_FAILED` 3 lần → `FAILED_DELIVERY`) → xác nhận nhập hoàn kho.
