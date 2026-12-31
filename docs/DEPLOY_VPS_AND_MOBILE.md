# Hướng dẫn Deploy VPS & Build App Mobile (`.apk` / `.ipa`)

Tài liệu này hướng dẫn triển khai trọn bộ **Backend (PHP-FPM) + Web (Next.js) + MySQL + Redis + Nginx** lên VPS Ubuntu và build **Mobile App độc lập (`.apk`)** bằng EAS Build.

> **Lưu ý về SSL (Certbot):** Let's Encrypt / Certbot **yêu cầu tên miền (Domain)**, không cấp chứng chỉ cho IP thuần. Vì vậy quy trình chia làm 2 giai đoạn:
> 1. **Giai đoạn 1 (Chạy ngay bằng IP VPS — HTTP port 80)** + Build `.apk` cài điện thoại thật.
> 2. **Giai đoạn 2 (Khi đã mua Domain)** — Bật HTTPS với Certbot chỉ trong vài lệnh.

---

## Giai đoạn 1: Deploy Server lên VPS (Chạy tạm bằng IP — HTTP)

### Bước 1: Chuẩn bị VPS Ubuntu 22.04/24.04
SSH vào VPS, cài Docker & Docker Compose và mở firewall:
```bash
sudo apt update && sudo apt install -y ca-certificates curl git
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER
newgrp docker

# Mở cổng SSH, HTTP và HTTPS
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
```

### Bước 2: Lấy mã nguồn & Cấu hình môi trường
```bash
git clone <URL_REPO_CUA_BAN> /opt/ecommerce_core
cd /opt/ecommerce_core

# 1. Tạo thư mục chuẩn bị sẵn cho Certbot & thư mục ảnh upload
mkdir -p certbot/www certbot/conf BE/public/uploads/skus

# 2. Tạo file .env ở thư mục gốc (cho docker-compose.prod.yml)
cp .env.prod.example .env
nano .env
```
Sửa các mật khẩu mạnh trong `.env` (giữ `COOKIE_SECURE=false` khi đang chạy HTTP bằng IP).

Tiếp theo tạo `BE/.env`:
```bash
cp BE/.env.example BE/.env
nano BE/.env
```
Chỉnh các dòng quan trọng trong `BE/.env` (thay `<IP_VPS>` bằng IP thật của VPS, mật khẩu DB/Redis khớp với `.env` ở thư mục gốc):
```env
APP_ENV=production
APP_BASE_URL=http://<IP_VPS>
PAYMENT_RETURN_URL=http://<IP_VPS>/checkout/return

DB_HOST=mysql
DB_PORT=3306
DB_NAME=ecommerce_core
DB_USER=ecom_user
DB_PASS=<KHOP_VOI_ENV_GOC>

REDIS_HOST=redis
REDIS_PORT=6379
REDIS_PASSWORD=<KHOP_VOI_ENV_GOC>

# BẮT BUỘC đổi các secret sang chuỗi ngẫu nhiên >= 32 ký tự:
JWT_SECRET=<CHUOI_BI_MAT_32_KY_TU>
PRICING_TOKEN_SECRET=<CHUOI_BI_MAT_32_KY_TU>
```

### Bước 3: Khởi chạy toàn bộ hệ thống bằng Docker
```bash
docker compose -f docker-compose.prod.yml up -d --build
```
Kiểm tra trạng thái container và API:
```bash
docker compose -f docker-compose.prod.yml ps
curl http://<IP_VPS>/api/v1/health
```
*(Tùy chọn — nạp dữ liệu mẫu để test ngay trên VPS):*
```bash
docker exec -i ecom_mysql mysql -u ecom_user -p ecommerce_core < mysql/seed.sql
```

### Bước 4: Cài đặt Cron jobs nghiệp vụ
Chạy `crontab -e` trên VPS và thêm 3 dòng sau:
```cron
* * * * * docker exec ecom_be php /var/www/html/bin/expire_pending_payments.php >> /var/log/ecom_cron.log 2>&1
*/5 * * * * docker exec ecom_be php /var/www/html/bin/reconcile_payments.php >> /var/log/ecom_cron.log 2>&1
0 2 * * * docker exec ecom_be php /var/www/html/bin/auto_complete_orders.php >> /var/log/ecom_cron.log 2>&1
```

---

## Giai đoạn 2: Build file `.apk` cài trực tiếp lên điện thoại thật (EAS Build)

`ecommerce-mobile/app.json` đã được cấu hình sẵn:
- Package / Bundle ID: `com.ecomcore.buyer`
- `usesCleartextTraffic: true` (cho phép `.apk` Android gọi HTTP tới IP VPS khi chưa bật SSL).

### Bước 1: Điền IP VPS vào `ecommerce-mobile/eas.json`
Mở `ecommerce-mobile/eas.json`, thay `YOUR_VPS_IP` bằng IP VPS của bạn (không thêm `/api/v1` ở cuối):
```json
"preview": {
  "distribution": "internal",
  "android": {
    "buildType": "apk"
  },
  "env": {
    "EXPO_PUBLIC_API_URL": "http://<IP_VPS>"
  }
}
```

### Bước 2: Chạy build `.apk` trên máy tính của bạn
```powershell
npm install -g eas-cli
cd ecommerce-mobile
eas login
eas build -p android --profile preview
```
- Khi EAS hỏi *"Would you like to automatically create an EAS project?"* → chọn **Yes**.
- Khi hỏi *"Generate a new Android Keystore?"* → chọn **Yes**.
- Đợi ~5–10 phút, EAS sẽ trả về **link tải & mã QR**. Quét QR bằng điện thoại Android để tải `.apk` và cài đặt trực tiếp.

---

## Giai đoạn 3: Nâng cấp lên Domain & HTTPS với Certbot (khi đã mua tên miền)

1. **Trỏ DNS:** Tạo bản ghi `A` cho tên miền (ví dụ `shop.domain.vn`) trỏ về `<IP_VPS>`.
2. **Đổi `server_name`** trong `nginx/default.conf` thành `shop.domain.vn`, reload Nginx:
   ```bash
   docker exec ecom_nginx nginx -s reload
   ```
3. **Cấp chứng chỉ SSL miễn phí bằng Certbot (chạy bằng Docker, không cần cài thêm lên host):**
   ```bash
   docker run --rm \
     -v /opt/ecommerce_core/certbot/www:/var/www/certbot \
     -v /opt/ecommerce_core/certbot/conf:/etc/letsencrypt \
     certbot/certbot certonly --webroot \
     -w /var/www/certbot \
     -d shop.domain.vn \
     --email email-cua-ban@gmail.com --agree-tos --no-eff-email
   ```
4. **Kích hoạt cấu hình HTTPS cho Nginx:**
   - Mở `nginx/ssl.conf.example`, thay toàn bộ `shop.domain.vn` bằng tên miền thật của bạn, rồi copy đè lên `nginx/default.conf`.
   - Trong `.env` gốc: đổi `COOKIE_SECURE=true`.
   - Trong `BE/.env`: đổi `APP_BASE_URL=https://shop.domain.vn` và `PAYMENT_RETURN_URL=https://shop.domain.vn/checkout/return`.
   - Khởi động lại:
     ```bash
     docker compose -f docker-compose.prod.yml up -d
     ```
5. **Tự động gia hạn SSL** (thêm vào `crontab -e`):
   ```cron
   0 3 * * * docker run --rm -v /opt/ecommerce_core/certbot/www:/var/www/certbot -v /opt/ecommerce_core/certbot/conf:/etc/letsencrypt certbot/certbot renew --quiet && docker exec ecom_nginx nginx -s reload
   ```
6. **Cập nhật Mobile App sang HTTPS:**
   - Đổi `EXPO_PUBLIC_API_URL` trong `ecommerce-mobile/eas.json` thành `https://shop.domain.vn`.
   - Có thể gỡ `"usesCleartextTraffic": true` trong `ecommerce-mobile/app.json` rồi build lại `.apk` / `.aab`.
