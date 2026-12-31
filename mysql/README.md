# Cơ sở dữ liệu MySQL (`mysql/`)

Thư mục chứa định nghĩa schema MySQL 8, dữ liệu mẫu cho môi trường phát triển/kiểm thử và cấu hình Docker Compose cục bộ cho cơ sở dữ liệu `ecommerce_core`.

---

## 1. Danh sách tệp

| Tệp | Mô tả |
| :--- | :--- |
| `DB_TMDT_MySQL.sql` | Script khởi tạo database `ecommerce_core` (MySQL 8.0.16+, InnoDB, `utf8mb4_unicode_ci`) gồm 12 bảng lõi và 3 trigger bảo vệ toàn vẹn nghiệp vụ. |
| `seed.sql` | Dữ liệu mẫu mở rộng cho môi trường Local Dev / QA (chỉ dùng dev/test, **không chạy trên Production**). |
| `docker-compose.yml` | Docker Compose chạy container MySQL dev (`sof_tmdt_mysql`) mở port `3307:3306`. |

---

## 2. Cấu trúc Schema (`DB_TMDT_MySQL.sql`)

### 12 bảng dữ liệu lõi
1. `users` — Người dùng, phân quyền (`BUYER`, `SELLER`, `WAREHOUSE`, `ADMIN`), sổ địa chỉ JSON, trạng thái khóa COD.
2. `products` — Sản phẩm gốc (`ACTIVE`, `HIDDEN`, `DISCONTINUED`), danh mục.
3. `product_skus` — Biến thể sản phẩm (SKU), giá gốc/giá bán, thuộc tính JSON, ảnh đại diện.
4. `cart_items` — Giỏ hàng của người mua theo `(user_id, sku_id)`.
5. `inventory` — Tồn kho (`on_hand`, `reserved`, cột sinh `available_stock = on_hand - reserved`, ràng buộc `reserved <= on_hand`).
6. `vouchers` — Mã giảm giá theo phạm vi `ORDER` hoặc `SHIPPING`, giới hạn lượt dùng & hạn mức.
7. `orders` — Đơn hàng với 10 trạng thái vòng đời, công thức kiểm tra `total_amount`, trần giảm giá vận chuyển, `idempotency_key`, thông tin vận đơn 3PL & yêu cầu hủy.
8. `order_items` — Chi tiết dòng sản phẩm trong đơn (lưu snapshot tên, biến thể, ảnh và giá tại thời điểm đặt).
9. `inventory_reservations` — Bản ghi giữ chỗ tồn kho (Soft Lock: `LOCKED`, `RELEASED`, `COMMITTED`).
10. `voucher_usages` — Theo dõi trạng thái áp dụng voucher (`RESERVED`, `USED`, `RELEASED`), đảm bảo mỗi đơn chỉ áp dụng tối đa 1 mã mỗi phạm vi (`ORDER`/`SHIPPING`).
11. `payment_transactions` — Giao dịch thanh toán & hoàn tiền (`CHARGE`, `REFUND`), payload webhook và trạng thái xác thực chữ ký.
12. `order_status_histories` — Nhật ký chuyển trạng thái đơn hàng bất biến (Audit Trail).

### 3 Trigger bảo vệ nghiệp vụ
- `trg_validate_order_status_transition`: Chặn mọi thao tác `UPDATE` chuyển `orders.status` trái với ma trận vòng đời hợp lệ.
- `trg_audit_no_update` & `trg_audit_no_delete`: Bảo vệ bảng `order_status_histories` bất biến (không cho sửa/xóa bản ghi lịch sử).

> **Lưu ý:** MySQL cần bật cờ `--log-bin-trust-function-creators=1` (đã cấu hình sẵn trong `docker-compose.yml` và `docker-compose.prod.yml`) để tạo trigger khi binary log đang bật.

---

## 3. Dữ liệu mẫu (`seed.sql`)

Quy mô dữ liệu mẫu bao phủ đầy đủ các kịch bản phân trang, 10 trạng thái đơn hàng và 7 kịch bản ngoại lệ (`EX-01`..`EX-07`):
- **15 Users** (đủ 4 role `BUYER`, `SELLER`, `WAREHOUSE`, `ADMIN`; 2 tài khoản khóa COD; 1 tài khoản tạm khóa). Mật khẩu chung: **`password`**.
- **15 Products** (13 `ACTIVE`, 1 `HIDDEN`, 1 `DISCONTINUED`) & **25 SKUs + Inventory** (gồm SKU hết hàng `2088`, còn 1 sản phẩm Flash Sale `2089`, thiếu tồn `2090`).
- **14 Vouchers**, **18 Cart Items**, **22 Orders**, **33 Order Items & Reservations**, **28 Voucher Usages**, **17 Payment Transactions**, **57 Order Status Histories**.

---

## 4. Hướng dẫn khởi chạy & nạp dữ liệu (Local Dev)

```powershell
# 1. Khởi chạy container MySQL (port 3307, user: devuser / devpassword, root: rootpassword)
docker compose -f mysql/docker-compose.yml up -d

# 2. Nạp schema
Get-Content mysql/DB_TMDT_MySQL.sql -Raw | docker exec -i sof_tmdt_mysql mysql -uroot -prootpassword

# 3. Nạp (hoặc reset) dữ liệu mẫu
Get-Content mysql/seed.sql -Raw | docker exec -i sof_tmdt_mysql mysql -uroot -prootpassword ecommerce_core
```

*(Script `seed.sql` dùng `TRUNCATE TABLE` với `FOREIGN_KEY_CHECKS = 0` nên có thể chạy lại nhiều lần để reset dữ liệu sạch mà không bị vướng trigger chặn `DELETE`.)*
