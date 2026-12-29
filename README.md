ecommerce\_core/

├── BE/                          # PHP thuần REST API (/api/v1/...)

├── FE/                          # Next.js (App Router + TypeScript)

│   ├── next.config.ts           # output: 'standalone' (khi deploy Docker)

│   └── src/

│       ├── middleware.ts        # Chặn route chưa login / sai role (BUYER, WAREHOUSE)

│       ├── app/

│       │   ├── (storefront)/    # Trang công khai cần SEO sau này (Product, Category) -> RSC

│       │   ├── (buyer)/         # cart/, checkout/, checkout/return/, orders/\[code]/

│       │   ├── (wms)/           # wms/orders/ (nếu làm kho)

│       │   └── api/             # BFF Route Handlers (proxy có allowlist sang BE PHP)

│       │       ├── auth/        # login/logout -> lưu JWT vào cookie HttpOnly

│       │       └── proxy/\[...path]/route.ts

│       ├── core/

│       │   ├── api/             # serverFetch.ts (đọc cookie) \& clientHttp.ts (gọi /api/proxy)

│       │   ├── errors/          # uiActionRegistry.ts (map error.ui\_action -> handler)

│       │   └── hooks/           # useIdempotencyKey.ts, useServerCountdown.ts

│       ├── features/            # Cô lập theo nghiệp vụ: cart/, checkout/, payment/, orders/, wms/

│       └── shared/              # UI primitive (Modal, MoneyText, StatusBadge)

├── mysql/                    # DB\_TMDT\_MySQL.sql, seed.sql

├── docs/                        # BRD, SRS, OpenAPI

└── docker-compose.yml           # MySQL, Redis, PHP-FPM, Next.js Node, Nginx

```\[cite: 1, 2, 4, 5]



\---



\## 2. Những thay đổi cốt lõi khi chuyển từ Vite SPA sang Next.js



| Khía cạnh | React (Vite SPA) | Next.js (App Router) | Tác động trực tiếp lên dự án |

| :--- | :--- | :--- | :--- |

| \*\*Xác thực JWT \& CORS\*\* | Trình duyệt giữ token (dễ dính XSS nếu lưu `localStorage`) hoặc phải sửa BE để đọc Cookie. | BE PHP vẫn giữ nguyên chuẩn header `Authorization: Bearer <JWT>`; Next.js Route Handler (`/api/auth/login`) nhận JWT rồi cất vào cookie `HttpOnly; SameSite=Lax`, tự gắn lại header `Bearer` khi forward sang BE. | Không cần sửa cơ chế Auth của BE PHP, triệt tiêu CORS ở cả Dev lẫn Prod và chống XSS đánh cắp token. |

| \*\*Giao tiếp FE ↔ BE\*\* | Dev dùng `vite.config` proxy; Prod dùng Nginx định tuyến `/api/v1/\*`. | Mọi request từ trình duyệt đi qua Next.js BFF (`/api/proxy/\*` theo \*\*allowlist\*\*), Next.js gọi nội bộ tới BE PHP (qua mạng Docker hoặc localhost). | Giữ nguyên được các header đặc thù của hợp đồng API (`Idempotency-Key`, `X-Correlation-ID`) đi xuyên suốt từ client đến BE. |

| \*\*Ranh giới Render (SSR vs Client)\*\* | 100% Client-Side Rendering. | • \*\*Server Component (RSC):\*\* Render khung trang, dữ liệu danh mục/sản phẩm, tải nhanh lịch sử đơn ban đầu.<br>• \*\*Client Component (`'use client'`):\*\* Bắt buộc dùng cho Giỏ hàng, Checkout, Payment Return (polling) và các Modal xử lý ngoại lệ. | 6 Design Pattern đã bàn (`uiActionRegistry`, `useReducer` FSM, `useIdempotencyKey`, TanStack Query) \*\*vẫn giữ nguyên\*\*, nhưng đặt trọn ở tầng Client Component. |

| \*\*Triển khai (Ops)\*\* | Build ra file tĩnh `FE/dist/`, chỉ cần Nginx phục vụ (gần như 0 tốn thêm RAM). | Phải chạy thêm \*\*1 container/tiến trình Node.js\*\* (`next start` / `standalone`) đứng sau Nginx. | Thêm \~150–300MB RAM trên server và thêm 1 điểm cần giám sát healthcheck/restart. |\[cite: 2]



\---



\## 3. Ba rủi ro kỹ thuật bắt buộc chặn ngay từ tầng Core



Dùng Next.js cho luồng E-Commerce dễ phát sinh lỗi ngầm hơn Vite nếu không khóa chặt 3 điểm sau:



1\. \*\*Bẫy Cache dữ liệu giao dịch (Nghiêm trọng nhất):\*\*

&#x20;  \* Dữ liệu giỏ hàng, tồn kho khả dụng, giá checkout và trạng thái thanh toán thay đổi theo từng giây (EX-01, EX-05, BR-05)\[cite: 2].

&#x20;  \* \*\*Quy tắc bắt buộc:\*\* Mọi `fetch` ở tầng Server Component và BFF Route Handler cho phân hệ Core phải gắn `cache: 'no-store'` và đặt `export const dynamic = 'force-dynamic'` trên các route `/cart`, `/checkout`, `/checkout/return`, `/orders/\*`. Chỉ bật cache/ISR cho trang hiển thị sản phẩm công khai (nếu làm thêm).

2\. \*\*Không dùng `next.config` `rewrites()` thay cho BFF Proxy nếu dùng cookie `HttpOnly`:\*\*

&#x20;  \* `rewrites()` chỉ chuyển tiếp URL thô, không đọc cookie để tự chèn header `Authorization: Bearer <JWT>` theo đúng đặc tả BE\[cite: 2]. Phải dùng Route Handler (`/api/proxy/\[...path]`) có \*\*danh sách allowlist\*\* (chỉ cho đi qua các prefix `/cart`, `/checkout`, `/vouchers`, `/orders`, `/wms`, chặn tuyệt đối `/webhooks/\*` gọi từ trình duyệt).

3\. \*\*Không dùng Server Actions cho `POST /orders` và `POST /cancel`:\*\*

&#x20;  \* Server Actions của Next.js chạy tuần tự ngầm và khó kiểm soát header `Idempotency-Key` + `AbortController` + retry khi gặp `409 ERR\_IDEMPOTENCY\_IN\_PROGRESS` (EX-06)\[cite: 2]. Hãy gọi các API tạo đơn/hủy đơn/preview qua `clientHttp.ts` → BFF Route Handler để giữ nguyên kiểm soát Envelope và HTTP Status Code.



\---



\## 4. Vì sao chọn cách này, và khi nào không còn phù hợp?



\* \*\*Vì sao đáng chọn Next.js lúc này:\*\*

&#x20; \* Mở sẵn đường cho trang chủ, danh mục và chi tiết sản phẩm cần \*\*SEO mạnh\*\* mà không phải đập đi viết lại FE sau này.

&#x20; \* Giải quyết gọn bài toán bảo mật JWT (lưu `HttpOnly` cookie ở BFF) trong khi BE PHP vẫn tuân thủ 100% chuẩn `Authorization: Bearer` của đặc tả OpenAPI\[cite: 2].

\* \*\*Đánh đổi:\*\* Tăng độ phức tạp khi debug (phân biệt lỗi ở Server Component, BFF hay Client Component), tốn thêm RAM chạy Node.js trên môi trường deploy.

\* \*\*Khi nào không còn phù hợp:\*\* Nếu phạm vi thực tế chỉ làm các màn hình sau đăng nhập (Checkout, Quản lý đơn, WMS) không cần SEO, hoặc VPS triển khai bị bóp chặt RAM (dưới 1–2GB phải gánh chung MySQL + Redis + PHP) — khi đó Vite SPA build file tĩnh cho Nginx sẽ nhẹ và ít điểm lỗi hơn hẳn.



\---



\## 5. Cách kiểm chứng khung Next.js ↔ BE PHP trước khi code tính năng



Trước khi dựng giao diện Giỏ hàng hay Checkout, kiểm chứng 4 tiêu chí sau qua DevTools:

1\. \*\*Kiểm chứng Auth BFF:\*\* Gọi `POST /api/auth/login` → kiểm tra tab \*Application → Cookies\* có cookie `HttpOnly`, tuyệt đối không có token nào trong `localStorage`.

2\. \*\*Kiểm chứng xuyên suốt Header:\*\* Gọi thử một request qua `/api/proxy/v1/health` kèm header `Idempotency-Key` và `X-Correlation-ID` → xác nhận phía BE PHP nhận đủ 3 header (`Authorization`, `Idempotency-Key`, `X-Correlation-ID`) và không xuất hiện request CORS `OPTIONS`.

3\. \*\*Kiểm chứng không dính Cache:\*\* Sửa trực tiếp `available\_stock` của 1 SKU trong MySQL (từ `seed.sql`), bấm F5 trên trang `/cart` và `/checkout` → số tồn phải cập nhật tức thì, không giữ số cũ từ Router Cache\[cite: 5].

4\. \*\*Kiểm chứng chặn Allowlist:\*\* Gọi thử `/api/proxy/v1/webhooks/payments/vnpay` từ trình duyệt → Next.js BFF phải trả `403/404` chặn ngay trước khi chạm tới BE PHP.



Bạn muốn tôi khởi tạo trước bộ khung code \*\*Next.js BFF Core\*\* (`api/proxy`, `clientHttp.ts`, `uiActionRegistry.ts`, `useIdempotencyKey.ts`), hay dựng trước khung \*\*BE PHP\*\* (`/api/v1/health`, `Auth`, `Cart`) để có đầu cuối test thật luôn?

BE/
├── composer.json
├── .env.example
├── public/
│   ├── index.php                   # Front Controller duy nhất (entry point)
│   └── .htaccess                   # Rewrite mọi request về index.php (Apache)
└── src/
    ├── Core/
    │   ├── Config.php              # Load .env
    │   ├── Database.php            # PDO connection (tắt emulate prepares, timezone +07:00)
    │   ├── RedisClient.php         # Kết nối Redis cho Idempotency & Rate Limit
    │   ├── Request.php             # Parse JSON, query, headers (Bearer, Idempotency-Key)
    │   ├── Response.php            # Trả Envelope chuẩn (success/data/error/meta)
    │   ├── Router.php              # Điều hướng URL có path params ({order_code})
    │   └── ApiException.php        # Exception mang đủ code, exception_ref, ui_action, details
    ├── Middleware/
    │   ├── AuthMiddleware.php      # Verify JWT + phân quyền role (BUYER/WAREHOUSE/ADMIN)
    │   └── IdempotencyMiddleware.php # Chặn gửi lặp 60s theo (user_id, Idempotency-Key)
    ├── Modules/
    │   ├── Auth/                   # POST /api/v1/auth/login (để test JWT với seed.sql)
    │   ├── Cart/                   # Controller / Service / Repository (FR-01)
    │   ├── Checkout/               # Validate, Preview, Voucher tính tiền (FR-01, FR-02)
    │   ├── Order/                  # CreateOrder ACID + Soft Lock, Detail, Cancel (FR-03)
    │   ├── Payment/                # Polling status, Retry, Webhook HMAC (FR-04)
    │   └── Wms/                    # Confirm, CancelDecision, 3PL Webhook, ReturnStock (FR-05, FR-06)
    └── Console/                    # Script CLI chạy Cron (EX-02 timeout 15p, BR-10 7 ngày)
```[cite: 1, 2, 5]

---

## 2. Bước 1 — Khởi tạo dự án & biến môi trường

Chạy trong thư mục `BE/`:

```bash
composer init --name="ecommerce/core-be" --type="project" --no-interaction
composer require vlucas/phpdotenv firebase/php-jwt predis/predis


