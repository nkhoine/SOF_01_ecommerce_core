# E-Commerce Core (`ecommerce_core`)

Hệ thống lõi Thương mại Điện tử đa nền tảng (Web + Mobile) bao gồm luồng **Sản phẩm, Giỏ hàng, Đồng bộ giá, Giữ chỗ tồn kho (Soft Lock), Đặt hàng, Mã giảm giá (Đơn hàng & Vận chuyển), Thanh toán trực tuyến (Mock Gateway & SePay VietQR), Vận chuyển 3PL, Quản trị kho (WMS) & Hoàn tiền**.

Hệ thống được xây dựng theo kiến trúc **Modular Monolith** (PHP 8.2+ + MySQL 8 ACID + Redis) kết hợp **Next.js BFF** (giữ JWT trong cookie `HttpOnly` cho Web) và **Expo React Native** (kết nối trực tiếp `/api/v1/*` cho Mobile).

---

## 1. Cấu trúc thư mục

| Thư mục / Tệp | Vai trò | Tài liệu chi tiết |
| :--- | :--- | :--- |
| `BE/` | Backend REST API viết bằng PHP 8.2+ thuần (`/api/v1/*`), Cron jobs, OpenAPI & Postman | [BE/README.md](./BE/README.md) |
| `ecommerce-fe/` | Web Frontend Next.js 16 (App Router, TypeScript, Tailwind CSS v4) + lớp BFF Proxy + WMS | [ecommerce-fe/README.md](./ecommerce-fe/README.md) |
| `ecommerce-mobile/` | Mobile App người mua (Expo SDK 52, React Native 0.76, Expo Router 4, Flat Native UI) | [ecommerce-mobile/README.md](./ecommerce-mobile/README.md) |
| `mysql/` | Schema 12 bảng MySQL 8 (`DB_TMDT_MySQL.sql`), dữ liệu mẫu (`seed.sql`) và Docker Compose dev | [mysql/README.md](./mysql/README.md) |
| `nginx/` | Cấu hình Reverse Proxy Nginx cho môi trường production (PHP-FPM, Next.js, static uploads) | [nginx/README.md](./nginx/README.md) |
| `docs/` | Bộ tài liệu đặc tả BRD, SRS, User Stories, OpenAPI 3.0.3 & bộ mã lỗi chuẩn | [docs/README.md](./docs/README.md) |
| `docker-compose.prod.yml` | Docker Compose triển khai đầy đủ 5 dịch vụ: `mysql`, `redis`, `be`, `fe`, `nginx` | — |

---

## 2. Kiến trúc tổng quan

```text
Web Browser ──► Nginx (80/443)
                  ├── /uploads/*  ──► Static files (BE/public/uploads)
                  ├── /api/v1/*   ──► PHP-FPM (be:9000) ◄── Mobile App (Expo / Bearer JWT)
                  │                     ▲                   & Webhooks từ Payment/3PL
                  └── /*          ──► Next.js (fe:3000)
                                        └── /api/bff/* (Cookie HttpOnly + Allowlist) ──► BE /api/v1/*
                                                                                            ├── MySQL 8 (ACID + Triggers)
                                                                                            └── Redis 7 (Idempotency, Rate Limit, Pricing Token)
```

- **Bảo mật phiên đăng nhập:**
  - **Web (`ecommerce-fe`):** Trình duyệt không lưu JWT trong `localStorage`. Next.js BFF (`/api/bff/auth/login`) lưu JWT vào cookie `ec_access_token` (`HttpOnly`, `SameSite=Lax`) và tự gắn header `Authorization: Bearer <JWT>` khi chuyển tiếp sang BE.
  - **Mobile (`ecommerce-mobile`):** Lưu JWT bằng `expo-secure-store` và gọi trực tiếp `BE /api/v1/*` kèm `Authorization: Bearer <JWT>`.
- **Chống bán vượt kho & gửi trùng:** Áp dụng Soft Lock tồn kho trong giao dịch MySQL, ràng buộc `CHECK (reserved <= on_hand)`, trigger kiểm tra máy trạng thái đơn hàng và cơ chế `Idempotency-Key` theo cặp `(user_id, key)`.
- **Thanh toán:** Hỗ trợ COD, đơn 0 ₫, Mock Payment Gateway (local dev) và SePay VietQR Webhook.

---

## 3. Khởi chạy nhanh (Local Development)

### Bước 1: Khởi chạy MySQL & Redis
```powershell
# Khởi chạy MySQL (port 3307)
docker compose -f mysql/docker-compose.yml up -d

# Nạp schema & dữ liệu mẫu (chi tiết xem mysql/README.md)
# Khởi chạy Redis local (port 6379, tùy chọn — BE tự fallback DB nếu Redis offline)
docker start redis-local
```

### Bước 2: Khởi chạy Backend (PHP)
```powershell
cd BE
copy .env.example .env
composer install
php -S 0.0.0.0:8000 -t public
```
*(Dùng `0.0.0.0:8000` nếu cần kết nối từ Android Emulator `10.0.2.2:8000` hoặc điện thoại thật qua IP LAN; hoặc `localhost:8000` nếu chỉ chạy Web.)*

Kiểm tra: `GET http://localhost:8000/api/v1/health`

### Bước 3: Khởi chạy Web Frontend (Next.js)
```powershell
cd ecommerce-fe
npm install
# Đảm bảo .env.local có: BE_API_BASE_URL=http://localhost:8000
npm run dev
```
Truy cập: `http://localhost:3000`

### Bước 4: Khởi chạy Mobile App (Expo / React Native)
```powershell
cd ecommerce-mobile
npm install
copy .env.example .env
# Android Emulator mặc định: EXPO_PUBLIC_API_URL=http://10.0.2.2:8000
npx expo start
```
Chi tiết cấu hình Emulator / iOS Simulator / Expo Go xem tại [ecommerce-mobile/README.md](./ecommerce-mobile/README.md).

---

## 4. Triển khai với Docker Compose (Production)

File `docker-compose.prod.yml` dựng trọn bộ `mysql`, `redis`, `be` (PHP-FPM), `fe` (Next.js standalone) và `nginx`:

1. Chuẩn bị file `BE/.env` và các biến môi trường cho compose (`MYSQL_ROOT_PASSWORD`, `DB_NAME`, `DB_USER`, `DB_PASS`, `REDIS_PASSWORD`).
2. Chạy lệnh:
   ```bash
   docker compose -f docker-compose.prod.yml up -d --build
   ```
3. Thiết lập Cron chạy 3 job nền trong `BE/bin/` (xem chi tiết tại [BE/README.md](./BE/README.md)).

---

## 5. Tài khoản thử nghiệm (`mysql/seed.sql`)

Mật khẩu chung cho toàn bộ tài khoản mẫu: **`password`**

| Email | Vai trò | Mục đích kiểm thử chính |
| :--- | :--- | :--- |
| `an.buyer@test.vn` | `BUYER` | Luồng mua sắm & đặt hàng tiêu chuẩn (Web & Mobile) |
| `binh.buyer@test.vn` | `BUYER` | Giỏ hàng có SKU hết hàng / thiếu tồn (`EX-01`) |
| `bomhang1.buyer@test.vn` | `BUYER` | Tài khoản bị khóa COD (`BR-09`) |
| `kho1.wms@test.vn` | `WAREHOUSE` | Xác nhận đơn, đóng gói, nhập hoàn kho (`WMS`) |
| `seller1@test.vn` | `SELLER` | Quản lý sản phẩm, danh mục, voucher & duyệt hủy |
| `admin@test.vn` | `ADMIN` | Toàn quyền WMS, hoàn tiền thủ công & quản trị user |
