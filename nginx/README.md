# Cấu hình Reverse Proxy Nginx (`nginx/`)

Thư mục chứa cấu hình Nginx được mount vào container `ecom_nginx` (`nginx:1.27-alpine`) trong `docker-compose.prod.yml`.

---

## 1. Tệp cấu hình

- `default.conf` — Được mount vào `/etc/nginx/conf.d/default.conf:ro`.

---

## 2. Quy tắc định tuyến (Routing)

| Location | Đích xử lý | Mục đích |
| :--- | :--- | :--- |
| `/uploads/` | `/var/www/html/public/uploads/` (static alias) | Phục vụ trực tiếp ảnh SKU do Backend tải lên, bật cache trình duyệt `30d` và tắt access log. |
| `/api/v1/` | `fastcgi_pass be:9000` (PHP-FPM) | Chuyển tiếp trực tiếp tới Front Controller `/var/www/html/public/index.php` của BE (dùng cho webhook server-to-server từ cổng thanh toán/3PL và gọi API nội bộ). |
| `/` | `proxy_pass http://fe:3000` (Next.js) | Toàn bộ traffic web, trang SSR/RSC và các route BFF của Next.js (`/api/bff/*`). |

---

## 3. Các thiết lập quan trọng & Lưu ý Production

- **Giới hạn upload:** `client_max_body_size 10M;` (đủ cho ảnh sản phẩm tải lên qua API upload SKU).
- **Proxy headers:** Chuyển tiếp đầy đủ `Host`, `X-Real-IP`, `X-Forwarded-For`, `X-Forwarded-Proto` và hỗ trợ WebSocket (`Upgrade`, `Connection`).
- **Tên miền & HTTPS:** Mặc định `default.conf` đang lắng nghe port `80` với `server_name _;`. Khi triển khai production thực tế:
  1. Đổi `server_name _;` thành tên miền chính thức.
  2. Bổ sung chứng chỉ TLS/SSL (port `443`) và chuyển hướng HTTP → HTTPS.
  3. Bật `COOKIE_SECURE="true"` cho container `fe` trong `docker-compose.prod.yml`.
