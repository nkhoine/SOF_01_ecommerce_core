# E-Commerce Core Backend (PHP 8.2+ REST API)

Backend REST API thuần PHP tuân thủ đặc tả OpenAPI 3.0.3 (`docs/Dac_Ta_API_OpenAPI_Ma_Loi_Chuan_TMDT.docx`), 10 quy tắc nghiệp vụ (`BR-01`..`BR-10`), 7 kịch bản ngoại lệ (`EX-01`..`EX-07`) và schema 12 bảng MySQL (`mysql/DB_TMDT_MySQL.sql`).

## 1. Yêu cầu môi trường
- PHP >= 8.2 (đã cài sẵn extension: `pdo_mysql`, `bcmath`, `curl`, `openssl`, `mbstring`)
- MySQL 8.0.16+ (Docker: `sof_tmdt_mysql`, port `3307`)
- Redis 6+ (khuyến nghị cho Idempotency, Rate Limit & Pricing Token; nếu offline sẽ tự fallback DB)
- Composer (`vlucas/phpdotenv`, `firebase/php-jwt`, `predis/predis`)

## 2. Cấu hình môi trường
Sao chép `.env.example` thành `.env` và chỉnh thông số phù hợp:
- `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASS`
- `REDIS_HOST`, `REDIS_PORT`, `REDIS_PASSWORD` (để trống nếu Redis không đặt mật khẩu)
- `JWT_SECRET`, `JWT_ISSUER`, `JWT_TTL_SECONDS`
- `PAYMENT_HOLD_MINUTES=15`, `COD_MAX_AMOUNT=5000000`, `COD_BLOCK_FAILED_THRESHOLD=3`, `AUTO_COMPLETE_DAYS=7`
- `WEBHOOK_SECRET_*` cho các cổng thanh toán (`VNPAY`, `MOMO`, `ZALOPAY`, `CARD`) và hãng vận chuyển (`GHN`, `GHTK`, `VIETTEL_POST`, `JT`)

## 3. Tài khoản test (từ `mysql/seed.sql`)
Mật khẩu chung cho toàn bộ tài khoản seed: `password`

| Email | Role | Ghi chú |
|---|---|---|
| `an.buyer@test.vn` | `BUYER` | Tài khoản mua hàng mặc định |
| `binh.buyer@test.vn` | `BUYER` | Có sản phẩm hết/thiếu hàng trong giỏ |
| `bomhang1.buyer@test.vn` | `BUYER` | Bị khóa COD (`is_cod_blocked=1`) |
| `inactive.buyer@test.vn` | `BUYER` | Tạm khóa (`is_active=0`) |
| `kho1.wms@test.vn` | `WAREHOUSE` | Nhân viên kho HCM |
| `seller1@test.vn` | `SELLER` | Người bán |
| `admin@test.vn` | `ADMIN` | Quản trị hệ thống |

## 4. Khởi chạy Server Local
```powershell
docker start redis-local
& "C:\laragon\bin\php\php-8.3.38-Win32-vs16-x64\php.exe" -S 127.0.0.1:8080 -t BE/public
```
Kiểm tra: `GET http://127.0.0.1:8080/api/v1/health`

## 5. Danh sách Endpoints (`/api/v1`)
| Method | Path | Quyền / Middleware |
|---|---|---|
| GET | `/health` | Public |
| POST | `/auth/login`, `/auth/register` | RateLimit |
| GET/PATCH | `/auth/me` | Auth |
| POST | `/auth/change-password` | Auth |
| PUT | `/auth/addresses` | Auth |
| GET | `/products`, `/products/{id}` | Public |
| GET/POST | `/cart`, `/cart/items` | Auth, BUYER |
| PATCH/DELETE | `/cart/items/{cart_item_id}` | Auth, BUYER |
| POST | `/checkout/validate`, `/checkout/preview` | Auth, BUYER |
| GET | `/vouchers/available` | Auth, BUYER |
| POST | `/orders` | Auth, BUYER, RateLimit, Idempotency |
| GET | `/orders`, `/orders/{order_code}` | Auth |
| POST | `/orders/{order_code}/cancel` | Auth, BUYER, Idempotency |
| POST | `/orders/{order_code}/confirm-received` | Auth, BUYER |
| POST | `/orders/{order_code}/payments/retry` | Auth, BUYER |
| GET | `/orders/{order_code}/payment-status` | Auth, BUYER |
| POST | `/webhooks/payments/{provider}` | WebhookSignature (HMAC-SHA256) |
| POST | `/webhooks/shipping/{carrier}` | WebhookSignature (HMAC-SHA256) |
| POST | `/admin/orders/{order_code}/refunds` | Auth, ADMIN, Idempotency |
| GET/POST | `/admin/products` | Auth, ADMIN/SELLER |
| GET/PATCH/DELETE | `/admin/products/{product_id}` | Auth, ADMIN/SELLER (DELETE xóa mềm → `DISCONTINUED`) |
| POST | `/admin/products/{product_id}/skus` | Auth, ADMIN/SELLER |
| PATCH/DELETE | `/admin/skus/{sku_id}` | Auth, ADMIN/SELLER (DELETE xóa mềm → `DISCONTINUED`) |
| GET/POST | `/admin/vouchers` | Auth, ADMIN/SELLER |
| PATCH | `/admin/vouchers/{voucher_id}` | Auth, ADMIN/SELLER |
| GET | `/admin/users` | Auth, ADMIN |
| PATCH | `/admin/users/{user_id}` | Auth, ADMIN |
| POST | `/admin/skus/{sku_id}/image` | Auth, ADMIN/SELLER (`multipart/form-data`, field `image`) |
| GET | `/wms/orders` | Auth, WAREHOUSE/SELLER/ADMIN |
| POST | `/wms/orders/{order_code}/confirm` | Auth, WAREHOUSE/SELLER/ADMIN, Idempotency |
| POST | `/wms/orders/{order_code}/cancel-requests/decision` | Auth, WAREHOUSE/SELLER/ADMIN |
| POST | `/wms/orders/{order_code}/confirm-return-stock` | Auth, WAREHOUSE/ADMIN, Idempotency |
| POST | `/dev/mock-gateway/pay/{merchant_txn_ref}` | Chỉ `APP_ENV=local` |

## 6. Background Jobs (CLI)
Chạy định kỳ bằng Cron (Linux) hoặc Task Scheduler (Windows):
- `* * * * * php BE/bin/expire_pending_payments.php` — Quét đơn quá hạn 15 phút (`EX-02`, `TC-04`).
- `*/5 * * * * php BE/bin/reconcile_payments.php` — Đối soát giao dịch PENDING > 5 phút (`EX-03`).
- `0 * * * * php BE/bin/auto_complete_orders.php` — Tự động hoàn tất đơn `DELIVERED` sau 7 ngày (`BR-10`).

## 7. Chạy kiểm thử tích hợp
```powershell
# Đảm bảo MySQL (seed.sql sạch), Redis và server PHP 127.0.0.1:8080 đang chạy
& "C:\laragon\bin\php\php-8.3.38-Win32-vs16-x64\php.exe" BE/tests/run_integration_tests.php
```
Lưu ý: sau khi chạy test, nạp lại `mysql/seed.sql` để DB trở về trạng thái sạch ban đầu.
