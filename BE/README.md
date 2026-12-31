# E-Commerce Core Backend (`BE/`)

Backend REST API viết bằng **PHP 8.2+** thuần, tuân thủ đặc tả OpenAPI 3.0.3 (`openapi.yaml` & `docs/Dac_Ta_API_OpenAPI_Ma_Loi_Chuan_TMDT.docx`), 10 quy tắc nghiệp vụ (`BR-01`..`BR-10`), 7 kịch bản ngoại lệ (`EX-01`..`EX-07`) và schema 12 bảng MySQL (`mysql/DB_TMDT_MySQL.sql`).

---

## 1. Cấu trúc thư mục

```text
BE/
├── bin/                        # CLI scripts & Cron jobs
│   ├── expire_pending_payments.php   # Hủy đơn quá hạn thanh toán 15p (EX-02)
│   ├── reconcile_payments.php        # Đối soát giao dịch PENDING > 5p (EX-03)
│   ├── auto_complete_orders.php      # Tự động hoàn tất đơn DELIVERED sau 7 ngày (BR-10)
│   └── update_seed_images.php        # Nạp ảnh mẫu hàng loạt vào product_skus.thumbnail_url
├── public/
│   ├── index.php               # Front Controller duy nhất
│   ├── .htaccess               # Rewrite URL cho Apache
│   └── uploads/skus/           # Thư mục lưu ảnh SKU tải lên
├── routes/
│   └── api.php                 # Khai báo toàn bộ route /api/v1/*
├── src/
│   ├── Controllers/            # 16 Controller (Auth, Product, Cart, Checkout, Order, Payment, Webhook, Wms, Admin*, SkuImage, DevMockGateway)
│   ├── Core/                   # Config, Database (PDO), RedisClient, Request, Response, Router, Validator, ApiException
│   ├── Gateways/               # PaymentGatewayInterface, MockPaymentGateway, SePayGateway, MockCarrierGateway
│   ├── Middleware/             # Auth, Role, Idempotency, RateLimit, WebhookSignature
│   ├── Repositories/           # 11 Repository truy vấn PDO
│   ├── Services/               # 13 Service xử lý nghiệp vụ & OrderStateMachine
│   └── Support/                # ErrorCatalog, Money, OrderCode
├── tests/
│   └── run_integration_tests.php # Bộ kiểm thử tích hợp đầu-cuối
├── composer.json               # PSR-4 App\ -> src/, phpdotenv, firebase/php-jwt, predis
├── Dockerfile                  # php:8.2-fpm-alpine cho production
├── openapi.yaml                # Đặc tả OpenAPI 3.0.3
├── postman_collection.json     # Bộ collection Postman để test API
└── .env.example                # Mẫu cấu hình biến môi trường
```

---

## 2. Yêu cầu môi trường & Cài đặt

- **PHP >= 8.2** với các extension: `pdo_mysql`, `intl`, `mbstring`, `openssl`, `curl` (`opcache` cho prod).
- **MySQL 8.0.16+** (Docker dev mặc định: container `sof_tmdt_mysql`, port `3307`).
- **Redis 6+** (dùng cho Idempotency, Rate Limit & Pricing Token; nếu Redis không sẵn sàng, hệ thống tự fallback sang DB).
- **Composer 2**.

Sao chép `.env.example` thành `.env` và cài dependencies:
```powershell
cd BE
copy .env.example .env
composer install
```

### Các nhóm biến môi trường chính (`.env`)
- **Ứng dụng & Upload:** `APP_ENV` (`local`/`production`), `APP_TZ`, `APP_BASE_URL`, `UPLOAD_MAX_BYTES`, `UPLOAD_DIR`.
- **Database & Redis:** `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASS`, `REDIS_HOST`, `REDIS_PORT`, `REDIS_PASSWORD`.
- **JWT & Bảo mật:** `JWT_SECRET`, `JWT_ISSUER`, `JWT_TTL_SECONDS`, `PRICING_TOKEN_SECRET`, `PRICING_TOKEN_TTL_SECONDS`, `IDEMPOTENCY_TTL_SECONDS`, `IDEMPOTENCY_RESULT_TTL_SECONDS`.
- **Quy tắc nghiệp vụ:** `PAYMENT_HOLD_MINUTES=15`, `COD_MAX_AMOUNT=5000000`, `COD_BLOCK_FAILED_THRESHOLD=3`, `AUTO_COMPLETE_DAYS=7`.
- **Webhooks & Thanh toán:** `WEBHOOK_SECRET_*` (`VNPAY`, `MOMO`, `ZALOPAY`, `CARD`, `GHN`, `GHTK`, `VIETTEL_POST`, `JT`), `WEBHOOK_MAX_SKEW_SECONDS`, `PAYMENT_RETURN_URL`.
- **SePay VietQR:** `PAYMENT_GATEWAY` (`sepay` hoặc `mock`), `SEPAY_API_KEY`, `SEPAY_BANK_CODE`, `SEPAY_ACCOUNT_NUMBER`, `SEPAY_ACCOUNT_NAME`.

---

## 3. Khởi chạy Server Local

```powershell
# Chạy bằng PHP built-in server (khớp với FE .env.local dùng http://localhost:8000)
php -S localhost:8000 -t BE/public
```
Kiểm tra trạng thái DB & Redis: `GET http://localhost:8000/api/v1/health`

*(Trên production, `BE/Dockerfile` chạy `php-fpm` lắng nghe port `9000` đứng sau Nginx.)*

---

## 4. Danh sách Endpoints (`/api/v1`)

| Nhóm | Method | Path | Quyền / Middleware |
| :--- | :--- | :--- | :--- |
| **System** | `GET` | `/health` | Public |
| **Auth** | `POST` | `/auth/login`, `/auth/register` | RateLimit |
| | `GET`, `PATCH` | `/auth/me` | Auth |
| | `POST` | `/auth/change-password` | Auth |
| | `PUT` | `/auth/addresses` | Auth |
| **Catalog** | `GET` | `/products`, `/products/categories`, `/products/{id}`, `/products/{id}/related` | Public |
| **Cart** | `GET`, `POST` | `/cart`, `/cart/items` | Auth, `BUYER` |
| | `PATCH`, `DELETE` | `/cart/items/{cart_item_id}` | Auth, `BUYER` |
| **Checkout** | `POST` | `/checkout/validate`, `/checkout/preview` | Auth, `BUYER` |
| | `GET` | `/vouchers/available?order_merchandise_amount=<int>[&sku_ids=...]` | Auth, `BUYER` |
| **Orders** | `POST` | `/orders` | Auth, `BUYER`, RateLimit, Idempotency |
| | `GET` | `/orders`, `/orders/{order_code}` | Auth |
| | `POST` | `/orders/{order_code}/cancel` | Auth, `BUYER`, Idempotency |
| | `POST` | `/orders/{order_code}/confirm-received` | Auth, `BUYER` |
| **Payments** | `POST` | `/orders/{order_code}/payments/retry` | Auth, `BUYER` |
| | `GET` | `/orders/{order_code}/payment-status` | Auth, `BUYER` |
| **Webhooks** | `POST` | `/webhooks/payments/sepay` | Xác thực `SEPAY_API_KEY` |
| | `POST` | `/webhooks/payments/{provider}` | `WebhookSignature` (HMAC-SHA256) |
| | `POST` | `/webhooks/shipping/{carrier}` | `WebhookSignature` (HMAC-SHA256) |
| **Admin / Seller** | `POST` | `/admin/orders/{order_code}/refunds` | Auth, `ADMIN`, Idempotency |
| | `GET`, `POST` | `/admin/categories` | Auth, `ADMIN`/`SELLER` |
| | `PATCH`, `DELETE` | `/admin/categories/{category_id}` | Auth, `ADMIN`/`SELLER` |
| | `GET`, `POST` | `/admin/products` | Auth, `ADMIN`/`SELLER` |
| | `GET`, `PATCH`, `DELETE` | `/admin/products/{product_id}` | Auth, `ADMIN`/`SELLER` |
| | `POST` | `/admin/products/{product_id}/skus` | Auth, `ADMIN`/`SELLER` |
| | `PATCH`, `DELETE` | `/admin/skus/{sku_id}` | Auth, `ADMIN`/`SELLER` |
| | `POST` | `/admin/skus/{sku_id}/image` | Auth, `ADMIN`/`SELLER` (`multipart/form-data`, field `image`) |
| | `GET`, `POST`, `PATCH` | `/admin/vouchers`, `/admin/vouchers/{voucher_id}` | Auth, `ADMIN`/`SELLER` |
| | `GET`, `PATCH` | `/admin/users`, `/admin/users/{user_id}` | Auth, `ADMIN` |
| **WMS** | `GET` | `/wms/orders` | Auth, `WAREHOUSE`/`SELLER`/`ADMIN` |
| | `POST` | `/wms/orders/{order_code}/confirm` | Auth, `WAREHOUSE`/`SELLER`/`ADMIN`, Idempotency |
| | `POST` | `/wms/orders/{order_code}/cancel-requests/decision` | Auth, `WAREHOUSE`/`SELLER`/`ADMIN` |
| | `POST` | `/wms/orders/{order_code}/confirm-return-stock` | Auth, `WAREHOUSE`/`ADMIN`, Idempotency |
| **Dev** | `POST` | `/dev/mock-gateway/pay/{merchant_txn_ref}` | Chỉ bật khi `APP_ENV=local` |

---

## 5. CLI Scripts & Background Jobs (`BE/bin/`)

Cấu hình chạy định kỳ bằng Cron (Linux) hoặc Task Scheduler (Windows):

```cron
* * * * *   php /path/to/BE/bin/expire_pending_payments.php   # Hủy đơn quá hạn giữ chỗ 15 phút (EX-02)
*/5 * * * * php /path/to/BE/bin/reconcile_payments.php        # Đối soát giao dịch PENDING > 5 phút (EX-03)
0 * * * *   php /path/to/BE/bin/auto_complete_orders.php      # Tự động hoàn tất đơn DELIVERED sau 7 ngày (BR-10)
```

Script tiện ích nạp ảnh SKU mẫu hàng loạt (idempotent, khớp theo `{sku_id}.ext`, `{sku_id}-*.ext` hoặc `{sku_code}.ext`):
```powershell
php BE/bin/update_seed_images.php [duong-dan-thu-muc-anh]
```

---

## 6. Kiểm thử

- **Postman / OpenAPI:** Import `BE/postman_collection.json` hoặc xem đặc tả trong `BE/openapi.yaml`.
- **Integration Tests:** Đảm bảo MySQL (đã nạp `mysql/seed.sql` sạch), Redis và PHP server đang chạy, sau đó chạy:
  ```powershell
  php BE/tests/run_integration_tests.php
  ```
  *(Lưu ý: Nạp lại `mysql/seed.sql` sau khi chạy test để đưa dữ liệu về trạng thái sạch.)*
