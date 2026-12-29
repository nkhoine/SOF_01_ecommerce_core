# E-Commerce Core Frontend (Next.js 16 + TypeScript + Tailwind v4)

Giao diện Thương mại Điện tử kết nối đầu-cuối với Backend PHP (`BE/`) qua lớp trung gian **Next.js BFF** (cookie `HttpOnly` + allowlist chặn `/webhooks/*`).

## 1. Cấu hình môi trường (`.env.local`)

```env
BE_API_BASE_URL=http://localhost:8000
```

> **Lưu ý Windows (IPv4 vs IPv6):** Nếu BE chạy bằng `php -S localhost:8000 -t BE/public`, PHP lắng nghe trên `[::1]:8000` (IPv6). Vì vậy hãy dùng `http://localhost:8000` (không dùng `127.0.0.1:8000`). Nếu muốn dùng `127.0.0.1`, hãy chạy BE với `php -S 127.0.0.1:8000 -t BE/public`.

Tùy chọn cho mô phỏng 3PL ở môi trường dev (`app/api/bff/dev/simulate-3pl`):
- Mặc định dùng các secret dev khớp với `BE/.env.example` (`WEBHOOK_SECRET_GHN`, `WEBHOOK_SECRET_GHTK`, `WEBHOOK_SECRET_VIETTEL_POST`, `WEBHOOK_SECRET_JT`).

## 2. Chạy dự án (BE + FE song song)

**Terminal 1 — Backend & Docker:**
```powershell
docker start sof_tmdt_mysql redis-local
& "C:\laragon\bin\php\php-8.3.38-Win32-vs16-x64\php.exe" -S localhost:8000 -t BE/public
```

**Terminal 2 — Frontend:**
```powershell
cd ecommerce-fe
npm.cmd run dev
```
Mở [http://localhost:3000](http://localhost:3000).

## 3. Tài khoản Demo (`mysql/seed.sql`, mật khẩu chung: `password`)

| Email | Role | Mục đích kiểm thử |
|---|---|---|
| `an.buyer@test.vn` | `BUYER` | Luồng mua hàng chuẩn, có sẵn địa chỉ & giỏ hàng |
| `binh.buyer@test.vn` | `BUYER` | Giỏ hàng có SKU hết hàng (`2088`) & thiếu tồn (`2090`) — test `EX-01` |
| `bomhang1.buyer@test.vn` | `BUYER` | Tài khoản bị khóa COD — test `BR-09` |
| `kho1.wms@test.vn` | `WAREHOUSE` | Xác nhận đơn, tạo vận đơn, duyệt hủy, nhập hoàn kho |
| `seller1@test.vn` | `SELLER` | Xác nhận đơn & duyệt hủy |
| `admin@test.vn` | `ADMIN` | Toàn quyền WMS + Hoàn tiền thủ công |

## 4. Kịch bản kiểm thử nhanh trên giao diện

- **Auth BFF & Cookie HttpOnly:** Đăng nhập ở `/login` → DevTools *Application → Cookies* có `ec_access_token` (`HttpOnly`), `localStorage` không chứa token.
- **Chặn Allowlist BFF:** Mở `http://localhost:3000/api/bff/webhooks/payments/vnpay` → trả `403 ERR_BFF_FORBIDDEN_PATH`.
- **TC-01 (Online Payment):** Đăng nhập An → `/cart` → *Tiến hành đặt hàng* → chọn `GHN`, mã `GIAM50K` + `FREESHIP30K`, `VNPAY` → *Đặt hàng ngay* → ở `/checkout/mock-gateway` bấm *Thanh toán thành công* → `/checkout/return` xác thực `PAID`.
- **TC-02 (COD):** Ở Checkout chọn `COD` → tạo đơn thẳng ở `PENDING_CONFIRMATION`.
- **TC-05 (Voucher thiếu min):** Vào `/checkout` → bấm *Chọn mã* → thử mã chưa đủ điều kiện → hiển thị rõ số tiền cần mua thêm (`shortfall_amount`).
- **TC-08 (Hủy đơn PAID):** Vào chi tiết đơn vừa `PAID` → bấm *Hủy đơn hàng* → `CANCELLED` + `REFUND_PENDING` + hoàn tồn kho.
- **EX-01 (Hết/thiếu hàng):** Đăng nhập `binh.buyer@test.vn` → vào `/cart` → xem cảnh báo vàng/đỏ & nút 1 chạm *Giảm về X* / *Xóa*.
- **EX-03 & BR-05 (Polling):** Ở `/checkout/mock-gateway` bấm *Giả lập rớt mạng / Webhook đến chậm* → ở `/checkout/return` quan sát spinner polling (3s/lần) → bấm *Dev: Kích hoạt Webhook thanh toán ngay* để thấy tự động chuyển sang Thành công.
- **EX-07 (Giao thất bại 3 lần & nhập hoàn kho):** Đăng nhập `kho1.wms@test.vn` → `/wms` → *Xác nhận kho* → bấm *3PL Dev* → `PICKED_UP` → bấm `DELIVERY_FAILED` 3 lần → đơn chuyển `FAILED_DELIVERY` → bấm *Nhập hoàn* (`INTACT` chỉ giảm `reserved`, giữ nguyên `on_hand`).
- **Đơn 0 ₫:** Chọn 1 sản phẩm giá ≤ 500k + mã `GIAM500KZERO` + `FREESHIP30K` → tự động chuyển thẳng `PAID`.

## 5. Kiểm tra build & static checks

```powershell
cd ecommerce-fe
npx.cmd tsc --noEmit
npm.cmd run lint
npm.cmd run build
```
