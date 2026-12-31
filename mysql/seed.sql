-- ============================================================================
-- FILE DỮ LIỆU MẪU MỞ RỘNG (SEED DATA) — E-COMMERCE CORE (MySQL 8.0.16+)
-- Quy mô: 15 Users | 15 Products | 25 SKUs & Inventory | 14 Vouchers
--         18 Cart Items | 22 Orders (đủ test phân trang > 20 & 10 trạng thái)
--         33 Order Items & Reservations | 28 Voucher Usages | 17 Payment Txns
--         57 Order Status Histories
-- Mật khẩu chung cho toàn bộ tài khoản: "password" (Bcrypt)
-- LƯU Ý: Chỉ dùng cho môi trường Local Dev / QA (KHÔNG chạy trên Production)
-- ============================================================================

USE ecommerce_core;

-- Dùng TRUNCATE để reset sạch dữ liệu + AUTO_INCREMENT mà không vướng trigger DELETE
SET FOREIGN_KEY_CHECKS = 0;
TRUNCATE TABLE order_status_histories;
TRUNCATE TABLE payment_transactions;
TRUNCATE TABLE voucher_usages;
TRUNCATE TABLE inventory_reservations;
TRUNCATE TABLE order_items;
TRUNCATE TABLE orders;
TRUNCATE TABLE cart_items;
TRUNCATE TABLE vouchers;
TRUNCATE TABLE inventory;
TRUNCATE TABLE product_skus;
TRUNCATE TABLE products;
TRUNCATE TABLE users;
SET FOREIGN_KEY_CHECKS = 1;

-- ============================================================================
-- 1. NGƯỜI DÙNG (15 tài khoản đủ 4 role + 2 khóa COD + 1 tạm khóa)
-- ============================================================================
INSERT INTO users (user_id, email, phone, password_hash, full_name, role, saved_addresses, is_cod_blocked, failed_delivery_count, is_active) VALUES
(1, 'an.buyer@test.vn', '0909123456', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'Nguyễn Văn An', 'BUYER', '[{"label": "Nhà riêng", "recipient_name": "Nguyễn Văn An", "phone": "0909123456", "province_code": "79", "district_code": "764", "ward_code": "26881", "street_address": "140 Lê Trọng Tấn, Phường Tây Thạnh", "is_default": true}, {"label": "Công ty", "recipient_name": "Nguyễn Văn An", "phone": "0909123456", "province_code": "79", "district_code": "760", "ward_code": "26734", "street_address": "18 Lê Lợi, Phường Bến Nghé", "is_default": false}]', 0, 0, 1),
(2, 'binh.buyer@test.vn', '0912345678', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'Trần Thị Bình', 'BUYER', '[{"label": "Văn phòng", "recipient_name": "Trần Thị Bình", "phone": "0912345678", "province_code": "79", "district_code": "760", "ward_code": "26734", "street_address": "72 Lê Thánh Tôn, Phường Bến Nghé", "is_default": true}]', 0, 1, 1),
(3, 'bomhang1.buyer@test.vn', '0988777666', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'Phạm Văn Khóa COD', 'BUYER', '[{"label": "Nhà trọ", "recipient_name": "Phạm Văn Khóa COD", "phone": "0988777666", "province_code": "79", "district_code": "769", "ward_code": "27100", "street_address": "12 Võ Văn Ngân, TP. Thủ Đức", "is_default": true}]', 1, 4, 1),
(4, 'cuong.buyer@test.vn', '0908111222', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'Lê Hoàng Cường', 'BUYER', '[{"label": "Nhà riêng", "recipient_name": "Lê Hoàng Cường", "phone": "0908111222", "province_code": "79", "district_code": "766", "ward_code": "26965", "street_address": "250 Cộng Hòa, Phường 13, Tân Bình", "is_default": true}]', 0, 0, 1),
(5, 'dung.buyer@test.vn', '0907222333', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'Võ Mỹ Dung', 'BUYER', '[{"label": "Nhà riêng", "recipient_name": "Võ Mỹ Dung", "phone": "0907222333", "province_code": "01", "district_code": "001", "ward_code": "00001", "street_address": "45 Tràng Tiền, Hoàn Kiếm, Hà Nội", "is_default": true}]', 0, 0, 1),
(6, 'em.buyer@test.vn', '0906333444', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'Đặng Quốc Em', 'BUYER', '[{"label": "Chung cư", "recipient_name": "Đặng Quốc Em", "phone": "0906333444", "province_code": "79", "district_code": "778", "ward_code": "27472", "street_address": "88 Nguyễn Văn Linh, Quận 7", "is_default": true}]', 0, 2, 1),
(7, 'giang.buyer@test.vn', '0905444555', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'Bùi Hương Giang', 'BUYER', '[{"label": "Nhà riêng", "recipient_name": "Bùi Hương Giang", "phone": "0905444555", "province_code": "48", "district_code": "492", "ward_code": "20230", "street_address": "102 Bạch Đằng, Hải Châu, Đà Nẵng", "is_default": true}]', 0, 0, 1),
(8, 'hai.buyer@test.vn', '0904555666', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'Ngô Thanh Hải', 'BUYER', '[{"label": "Nhà riêng", "recipient_name": "Ngô Thanh Hải", "phone": "0904555666", "province_code": "56", "district_code": "568", "ward_code": "22330", "street_address": "50 Trần Phú, Nha Trang, Khánh Hòa", "is_default": true}]', 0, 0, 1),
(9, 'bomhang2.buyer@test.vn', '0903666777', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'Đỗ Minh Hạn Chế', 'BUYER', '[{"label": "Nhà riêng", "recipient_name": "Đỗ Minh Hạn Chế", "phone": "0903666777", "province_code": "79", "district_code": "761", "ward_code": "26767", "street_address": "33 Quang Trung, Gò Vấp", "is_default": true}]', 1, 5, 1),
(10, 'inactive.buyer@test.vn', '0902777888', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'Tài Khoản Tạm Khóa', 'BUYER', NULL, 0, 0, 0),
(11, 'kho1.wms@test.vn', '0901112223', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'Lê Minh Kho (HCM)', 'WAREHOUSE', NULL, 0, 0, 1),
(12, 'kho2.wms@test.vn', '0901112224', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'Nguyễn Tấn Đạt (Kho HN)', 'WAREHOUSE', NULL, 0, 0, 1),
(13, 'seller1@test.vn', '0902223334', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'Hoàng Thu Hương (Seller)', 'SELLER', NULL, 0, 0, 1),
(14, 'seller2@test.vn', '0902223335', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'Trịnh Quang Vinh (Seller)', 'SELLER', NULL, 0, 0, 1),
(15, 'admin@test.vn', '0903334445', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'Quản Trị Hệ Thống', 'ADMIN', NULL, 0, 0, 1);

-- ============================================================================
-- 2. SẢN PHẨM (15 sản phẩm: 13 ACTIVE, 1 HIDDEN, 1 DISCONTINUED)
-- ============================================================================
INSERT INTO products (product_id, product_name, slug, category_name, description, status) VALUES
(100, 'Áo thun Cotton Basic', 'ao-thun-cotton-basic', 'Thời trang nam', 'Áo thun 100% cotton thoáng mát, co giãn 4 chiều.', 'ACTIVE'),
(101, 'Quần Jeans Slimfit Classic', 'quan-jeans-slimfit', 'Thời trang nam', 'Quần jeans form slimfit hiện đại, bền màu.', 'ACTIVE'),
(102, 'Mũ lưỡi trai Classic', 'mu-luoi-trai-classic', 'Phụ kiện', 'Mũ kaki thêu logo tối giản, dễ phối đồ.', 'ACTIVE'),
(103, 'Giày Sneaker Thể Thao Pro', 'giay-sneaker-the-thao-pro', 'Giày dép', 'Đế êm trợ lực, phù hợp chạy bộ và đi làm.', 'ACTIVE'),
(104, 'Laptop Ultrabook 14 inch', 'laptop-ultrabook-14-inch', 'Công nghệ', 'Màn hình 14 inch IPS, RAM 16GB, SSD 512GB.', 'ACTIVE'),
(105, 'Áo sơ mi Oxford Công Sở', 'ao-so-mi-oxford', 'Thời trang nam', 'Vải Oxford chống nhăn, form chuẩn công sở.', 'ACTIVE'),
(106, 'Váy Midi Hoa Nhí Vintage', 'vay-midi-hoa-nhi', 'Thời trang nữ', 'Chất liệu voan lụa mềm mại, có lớp lót.', 'ACTIVE'),
(107, 'Balo Laptop Chống Nước 15.6', 'balo-laptop-chong-nuoc', 'Phụ kiện', 'Ngăn chống sốc dày, chất liệu polyester trượt nước.', 'ACTIVE'),
(108, 'Tai nghe Bluetooth ANC Pro', 'tai-nghe-bluetooth-anc', 'Công nghệ', 'Chống ồn chủ động 40dB, pin 30 giờ.', 'ACTIVE'),
(109, 'Bàn phím cơ Wireless 75%', 'ban-phim-co-wireless-75', 'Công nghệ', 'Hotswap 3 mode, switch linear gõ êm.', 'ACTIVE'),
(110, 'Chuột không dây Ergonomic', 'chuot-khong-day-ergonomic', 'Công nghệ', 'Thiết kế công thái học, kết nối Bluetooth & 2.4G.', 'ACTIVE'),
(111, 'Bình giữ nhiệt Inox 304 750ml', 'binh-giu-nhiet-750ml', 'Gia dụng', 'Giữ nóng lạnh lên đến 12 giờ, an toàn sức khỏe.', 'ACTIVE'),
(112, 'Đèn bàn học LED chống cận', 'den-ban-hoc-led', 'Gia dụng', '3 chế độ ánh sáng, điều chỉnh độ sáng cảm ứng.', 'ACTIVE'),
(113, 'Áo khoác Bomber Limited', 'ao-khoac-bomber-limited', 'Thời trang nam', 'Phiên bản giới hạn đang tạm ẩn.', 'HIDDEN'),
(114, 'Balo Du Lịch Phiên Bản Cũ', 'balo-du-lich-cu', 'Phụ kiện', 'Sản phẩm đã ngừng kinh doanh.', 'DISCONTINUED');

-- ============================================================================
-- 3. BIẾN THỂ SẢN PHẨM / SKUs (25 SKUs)
-- ============================================================================
INSERT INTO product_skus (sku_id, product_id, sku_code, variant_attributes, thumbnail_url, base_price, sale_price, weight_grams, dimensions_cm, status) VALUES
(1042, 100, 'TSHIRT-WHT-L', '{"color": "Trắng", "size": "L"}', 'https://cdn.domain.vn/skus/1042.jpg', 250000.00, 199000.00, 250, '{"l": 20, "w": 15, "h": 5}', 'ACTIVE'),
(1043, 100, 'TSHIRT-BLK-M', '{"color": "Đen", "size": "M"}', 'https://cdn.domain.vn/skus/1043.jpg', 250000.00, 199000.00, 250, '{"l": 20, "w": 15, "h": 5}', 'ACTIVE'),
(1044, 100, 'TSHIRT-GRY-XL', '{"color": "Xám", "size": "XL"}', 'https://cdn.domain.vn/skus/1044.jpg', 250000.00, 250000.00, 270, '{"l": 22, "w": 16, "h": 5}', 'ACTIVE'),
(1050, 101, 'JEANS-BLU-30', '{"color": "Xanh đậm", "size": "30"}', 'https://cdn.domain.vn/skus/1050.jpg', 550000.00, 450000.00, 600, '{"l": 30, "w": 25, "h": 8}', 'ACTIVE'),
(1051, 101, 'JEANS-BLK-32', '{"color": "Đen", "size": "32"}', 'https://cdn.domain.vn/skus/1051.jpg', 550000.00, 450000.00, 650, '{"l": 30, "w": 25, "h": 8}', 'ACTIVE'),
(2088, 102, 'CAP-BLK-FREE', '{"color": "Đen", "size": "Freesize"}', 'https://cdn.domain.vn/skus/2088.jpg', 150000.00, 120000.00, 150, '{"l": 20, "w": 18, "h": 12}', 'ACTIVE'),
(2089, 102, 'CAP-BEI-FREE', '{"color": "Be", "size": "Freesize"}', 'https://cdn.domain.vn/skus/2089.jpg', 150000.00, 120000.00, 150, '{"l": 20, "w": 18, "h": 12}', 'ACTIVE'),
(2090, 102, 'CAP-NVY-FREE', '{"color": "Xanh Navy", "size": "Freesize"}', 'https://cdn.domain.vn/skus/2090.jpg', 150000.00, 135000.00, 150, '{"l": 20, "w": 18, "h": 12}', 'ACTIVE'),
(3001, 103, 'SNEAKER-WHT-42', '{"color": "Trắng", "size": "42"}', 'https://cdn.domain.vn/skus/3001.jpg', 1800000.00, 1500000.00, 900, '{"l": 33, "w": 22, "h": 13}', 'ACTIVE'),
(3002, 103, 'SNEAKER-BLK-43', '{"color": "Đen", "size": "43"}', 'https://cdn.domain.vn/skus/3002.jpg', 1800000.00, 1500000.00, 920, '{"l": 34, "w": 22, "h": 13}', 'ACTIVE'),
(4001, 104, 'LAPTOP-SLV-16G', '{"color": "Bạc", "spec": "16GB/512GB"}', 'https://cdn.domain.vn/skus/4001.jpg', 14990000.00, 12990000.00, 1800, '{"l": 36, "w": 26, "h": 8}', 'ACTIVE'),
(4002, 104, 'LAPTOP-GRY-32G', '{"color": "Xám", "spec": "32GB/1TB"}', 'https://cdn.domain.vn/skus/4002.jpg', 18990000.00, 16990000.00, 1850, '{"l": 36, "w": 26, "h": 8}', 'ACTIVE'),
(4101, 105, 'SHIRT-WHT-M', '{"color": "Trắng", "size": "M"}', 'https://cdn.domain.vn/skus/4101.jpg', 420000.00, 350000.00, 300, '{"l": 25, "w": 20, "h": 4}', 'ACTIVE'),
(4102, 105, 'SHIRT-BLU-L', '{"color": "Xanh nhạt", "size": "L"}', 'https://cdn.domain.vn/skus/4102.jpg', 420000.00, 350000.00, 310, '{"l": 25, "w": 20, "h": 4}', 'ACTIVE'),
(4201, 106, 'DRESS-FLR-S', '{"color": "Kem hoa", "size": "S"}', 'https://cdn.domain.vn/skus/4201.jpg', 580000.00, 490000.00, 350, '{"l": 28, "w": 22, "h": 6}', 'ACTIVE'),
(4202, 106, 'DRESS-FLR-M', '{"color": "Kem hoa", "size": "M"}', 'https://cdn.domain.vn/skus/4202.jpg', 580000.00, 490000.00, 360, '{"l": 28, "w": 22, "h": 6}', 'ACTIVE'),
(4301, 107, 'BACKPACK-BLK', '{"color": "Đen", "size": "15.6 inch"}', 'https://cdn.domain.vn/skus/4301.jpg', 750000.00, 590000.00, 850, '{"l": 44, "w": 30, "h": 14}', 'ACTIVE'),
(4401, 108, 'ANC-PRO-WHT', '{"color": "Trắng"}', 'https://cdn.domain.vn/skus/4401.jpg', 1290000.00, 990000.00, 220, '{"l": 12, "w": 10, "h": 6}', 'ACTIVE'),
(4402, 108, 'ANC-PRO-BLK', '{"color": "Đen"}', 'https://cdn.domain.vn/skus/4402.jpg', 1290000.00, 990000.00, 220, '{"l": 12, "w": 10, "h": 6}', 'ACTIVE'),
(4501, 109, 'MECHKB-75-WHT', '{"color": "Trắng", "switch": "Red"}', 'https://cdn.domain.vn/skus/4501.jpg', 1650000.00, 1390000.00, 980, '{"l": 34, "w": 16, "h": 6}', 'ACTIVE'),
(4601, 110, 'MOUSE-ERGO-BLK', '{"color": "Đen"}', 'https://cdn.domain.vn/skus/4601.jpg', 690000.00, 540000.00, 180, '{"l": 14, "w": 10, "h": 7}', 'ACTIVE'),
(4701, 111, 'BOTTLE-750-SLV', '{"color": "Bạc Inox", "cap": "750ml"}', 'https://cdn.domain.vn/skus/4701.jpg', 290000.00, 220000.00, 380, '{"l": 26, "w": 9, "h": 9}', 'ACTIVE'),
(4801, 112, 'LAMP-LED-WHT', '{"color": "Trắng"}', 'https://cdn.domain.vn/skus/4801.jpg', 450000.00, 380000.00, 620, '{"l": 40, "w": 18, "h": 12}', 'ACTIVE'),
(5001, 113, 'BOMBER-GRN-L', '{"color": "Xanh rêu", "size": "L"}', 'https://cdn.domain.vn/skus/5001.jpg', 890000.00, 790000.00, 700, '{"l": 35, "w": 28, "h": 10}', 'HIDDEN'),
(6001, 114, 'BALO-OLD-BLK', '{"color": "Đen", "capacity": "25L"}', 'https://cdn.domain.vn/skus/6001.jpg', 600000.00, 450000.00, 800, '{"l": 45, "w": 30, "h": 15}', 'DISCONTINUED');

-- ============================================================================
-- 4. TỒN KHO (25 dòng — khớp 100% với tổng LOCKED ở inventory_reservations)
-- ============================================================================
INSERT INTO inventory (sku_id, on_hand, reserved) VALUES
(1042, 33, 3), -- Khả dụng = 30
(1043, 26, 1), -- Khả dụng = 25
(1044, 21, 1), -- Khả dụng = 20
(1050, 19, 1), -- Khả dụng = 18
(1051, 17, 2), -- Khả dụng = 15
(2088, 0, 0), -- Khả dụng = 0 (EX-01 OUT_OF_STOCK)
(2089, 1, 0), -- Khả dụng = 1 (TC-03 Flash Sale)
(2090, 2, 0), -- Khả dụng = 2 (EX-01 INSUFFICIENT_STOCK)
(3001, 13, 1), -- Khả dụng = 12
(3002, 11, 1), -- Khả dụng = 10
(4001, 9, 1), -- Khả dụng = 8
(4002, 5, 0), -- Khả dụng = 5
(4101, 23, 1), -- Khả dụng = 22
(4102, 20, 1), -- Khả dụng = 19
(4201, 15, 1), -- Khả dụng = 14
(4202, 17, 1), -- Khả dụng = 16
(4301, 22, 2), -- Khả dụng = 20
(4401, 26, 1), -- Khả dụng = 25
(4402, 1, 0), -- Khả dụng = 1 (TC-03 Flash Sale)
(4501, 13, 1), -- Khả dụng = 12
(4601, 32, 2), -- Khả dụng = 30
(4701, 44, 4), -- Khả dụng = 40
(4801, 16, 1), -- Khả dụng = 15
(5001, 5, 0), -- Khả dụng = 5
(6001, 3, 0); -- Khả dụng = 3

-- ============================================================================
-- 5. MÃ GIẢM GIÁ (14 vouchers đủ các điều kiện hợp lệ & lỗi)
-- ============================================================================
INSERT INTO vouchers (voucher_id, code, voucher_scope, discount_type, discount_value, min_order_value, max_discount, usage_limit, used_count, per_user_limit, applicable_rules, start_at, end_at, is_active) VALUES
(1, 'GIAM50K', 'ORDER', 'FIXED_AMOUNT', 50000.00, 200000.00, NULL, 100, 5, 5, NULL, NOW() - INTERVAL 15 DAY, NOW() + INTERVAL 90 DAY, 1),
(2, 'GIAM10PT', 'ORDER', 'PERCENTAGE', 10.00, 300000.00, 100000.00, 80, 3, 3, NULL, NOW() - INTERVAL 15 DAY, NOW() + INTERVAL 90 DAY, 1),
(3, 'FREESHIP30K', 'SHIPPING', 'FIXED_AMOUNT', 30000.00, 150000.00, NULL, 200, 8, 10, NULL, NOW() - INTERVAL 15 DAY, NOW() + INTERVAL 90 DAY, 1),
(4, 'FREESHIP50PT', 'SHIPPING', 'PERCENTAGE', 50.00, 0.00, 20000.00, 150, 2, 5, NULL, NOW() - INTERVAL 15 DAY, NOW() + INTERVAL 90 DAY, 1),
(5, 'GIAM500KZERO', 'ORDER', 'FIXED_AMOUNT', 500000.00, 0.00, NULL, 20, 1, 2, NULL, NOW() - INTERVAL 5 DAY, NOW() + INTERVAL 30 DAY, 1),
(6, 'GIAM100KPRO', 'ORDER', 'FIXED_AMOUNT', 100000.00, 1000000.00, NULL, 50, 3, 2, NULL, NOW() - INTERVAL 10 DAY, NOW() + INTERVAL 60 DAY, 1),
(7, 'GIAM15PTMAX200', 'ORDER', 'PERCENTAGE', 15.00, 800000.00, 200000.00, 40, 1, 2, NULL, NOW() - INTERVAL 10 DAY, NOW() + INTERVAL 60 DAY, 1),
(8, 'GIAM20KMIN100', 'ORDER', 'FIXED_AMOUNT', 20000.00, 100000.00, NULL, 100, 1, 3, NULL, NOW() - INTERVAL 10 DAY, NOW() + INTERVAL 45 DAY, 1),
(9, 'FREESHIPMAX50', 'SHIPPING', 'FIXED_AMOUNT', 50000.00, 500000.00, NULL, 60, 1, 3, NULL, NOW() - INTERVAL 10 DAY, NOW() + INTERVAL 45 DAY, 1),
(10, 'TECH10PT', 'ORDER', 'PERCENTAGE', 10.00, 500000.00, 300000.00, 30, 0, 1, '{"categories": ["Công nghệ"]}', NOW() - INTERVAL 5 DAY, NOW() + INTERVAL 60 DAY, 1),
(11, 'HETLUOT', 'ORDER', 'FIXED_AMOUNT', 30000.00, 100000.00, NULL, 5, 5, 1, NULL, NOW() - INTERVAL 10 DAY, NOW() + INTERVAL 30 DAY, 1),
(12, 'HETHAN2025', 'ORDER', 'FIXED_AMOUNT', 40000.00, 100000.00, NULL, 50, 10, 1, NULL, NOW() - INTERVAL 90 DAY, NOW() - INTERVAL 10 DAY, 1),
(13, 'SAPMO2027', 'ORDER', 'FIXED_AMOUNT', 80000.00, 300000.00, NULL, 50, 0, 1, NULL, NOW() + INTERVAL 5 DAY, NOW() + INTERVAL 60 DAY, 1),
(14, 'TAMKHOA', 'ORDER', 'FIXED_AMOUNT', 20000.00, 100000.00, NULL, 50, 0, 1, NULL, NOW() - INTERVAL 10 DAY, NOW() + INTERVAL 30 DAY, 0);

-- ============================================================================
-- 6. GIỎ HÀNG HIỆN TẠI (18 dòng phân bổ cho 8 Buyer)
-- ============================================================================
INSERT INTO cart_items (cart_item_id, user_id, sku_id, quantity) VALUES
(1, 1, 1042, 2),
(2, 1, 1050, 1),
(3, 1, 4701, 1),
(4, 2, 2089, 1),
(5, 2, 2088, 1),
(6, 2, 2090, 5),
(7, 3, 1043, 2),
(8, 3, 4101, 1),
(9, 4, 4001, 1),
(10, 4, 4601, 1),
(11, 5, 4201, 1),
(12, 5, 5001, 1),
(13, 5, 6001, 1),
(14, 6, 2089, 1),
(15, 6, 4801, 1),
(16, 7, 4401, 1),
(17, 7, 4501, 1),
(18, 8, 4402, 1);

-- ============================================================================
-- 7. ĐƠN HÀNG (22 đơn — đủ test phân trang page 1/2 & 10 trạng thái)
-- ============================================================================
INSERT INTO orders (
    order_id, order_code, user_id, status, payment_method,
    subtotal, product_discount_amount, order_voucher_discount,
    shipping_fee, shipping_voucher_discount, total_amount,
    shipping_address_snapshot, idempotency_key,
    carrier_code, tracking_code, delivery_attempts, pod_url,
    cancel_request_status, cancel_reason, has_payment_conflict,
    payment_expires_at, paid_at, shipped_at, delivered_at, returned_at, completed_at, cancelled_at, created_at
) VALUES
(1, 'ORD-20261228-PEND01', 1, 'PENDING_PAYMENT', 'VNPAY', 500000.00, 102000.00, 50000.00, 25000.00, 25000.00, 348000.00, '{"recipient_name": "Nguyễn Văn An", "phone": "0909123456", "province_code": "79", "district_code": "764", "ward_code": "26881", "street_address": "140 Lê Trọng Tấn, Phường Tây Thạnh"}', 'idem-seed-0001-ord-20261228-pend01', 'GHN', NULL, 0, NULL, 'NONE', NULL, 0, NOW() + INTERVAL 10 MINUTE, NULL, NULL, NULL, NULL, NULL, NULL, NOW() - INTERVAL 5 MINUTE),
(2, 'ORD-20261228-PEND02', 4, 'PENDING_PAYMENT', 'MOMO', 1110000.00, 220000.00, 89000.00, 30000.00, 15000.00, 816000.00, '{"recipient_name": "Lê Hoàng Cường", "phone": "0908111222", "province_code": "79", "district_code": "766", "ward_code": "26965", "street_address": "250 Cộng Hòa, Phường 13, Tân Bình"}', 'idem-seed-0002-ord-20261228-pend02', 'GHTK', NULL, 0, NULL, 'NONE', NULL, 0, NOW() + INTERVAL 12 MINUTE, NULL, NULL, NULL, NULL, NULL, NULL, NOW() - INTERVAL 3 MINUTE),
(3, 'ORD-20261228-PEND03', 5, 'PENDING_PAYMENT', 'ZALOPAY', 870000.00, 160000.00, 50000.00, 35000.00, 0.00, 695000.00, '{"recipient_name": "Võ Mỹ Dung", "phone": "0907222333", "province_code": "01", "district_code": "001", "ward_code": "00001", "street_address": "45 Tràng Tiền, Hoàn Kiếm, Hà Nội"}', 'idem-seed-0003-ord-20261228-pend03', 'VIETTEL_POST', NULL, 0, NULL, 'NONE', NULL, 0, NOW() + INTERVAL 8 MINUTE, NULL, NULL, NULL, NULL, NULL, NULL, NOW() - INTERVAL 7 MINUTE),
(4, 'ORD-20261228-EX02A1', 2, 'PENDING_PAYMENT', 'MOMO', 250000.00, 51000.00, 20000.00, 30000.00, 30000.00, 179000.00, '{"recipient_name": "Trần Thị Bình", "phone": "0912345678", "province_code": "79", "district_code": "760", "ward_code": "26734", "street_address": "72 Lê Thánh Tôn, Phường Bến Nghé"}', 'idem-seed-0004-ord-20261228-ex02a1', 'GHN', NULL, 0, NULL, 'NONE', NULL, 0, NOW() - INTERVAL 20 MINUTE, NULL, NULL, NULL, NULL, NULL, NULL, NOW() - INTERVAL 35 MINUTE),
(5, 'ORD-20261228-EX02A2', 6, 'PENDING_PAYMENT', 'VNPAY', 1200000.00, 230000.00, 97000.00, 32000.00, 0.00, 905000.00, '{"recipient_name": "Đặng Quốc Em", "phone": "0906333444", "province_code": "79", "district_code": "778", "ward_code": "27472", "street_address": "88 Nguyễn Văn Linh, Quận 7"}', 'idem-seed-0005-ord-20261228-ex02a2', 'JT', NULL, 0, NULL, 'NONE', NULL, 0, NOW() - INTERVAL 45 MINUTE, NULL, NULL, NULL, NULL, NULL, NULL, NOW() - INTERVAL 60 MINUTE),
(6, 'ORD-20261228-COD001', 1, 'PENDING_CONFIRMATION', 'COD', 550000.00, 100000.00, 0.00, 30000.00, 0.00, 480000.00, '{"recipient_name": "Nguyễn Văn An", "phone": "0909123456", "province_code": "79", "district_code": "764", "ward_code": "26881", "street_address": "140 Lê Trọng Tấn, Phường Tây Thạnh"}', 'idem-seed-0006-ord-20261228-cod001', 'GHTK', NULL, 0, NULL, 'NONE', NULL, 0, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NOW() - INTERVAL 2 HOUR),
(7, 'ORD-20261228-COD002', 7, 'PENDING_CONFIRMATION', 'COD', 1160000.00, 230000.00, 50000.00, 35000.00, 30000.00, 885000.00, '{"recipient_name": "Bùi Hương Giang", "phone": "0905444555", "province_code": "48", "district_code": "492", "ward_code": "20230", "street_address": "102 Bạch Đằng, Hải Châu, Đà Nẵng"}', 'idem-seed-0007-ord-20261228-cod002', 'GHN', NULL, 0, NULL, 'NONE', NULL, 0, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NOW() - INTERVAL 3 HOUR),
(8, 'ORD-20261228-PAID01', 1, 'PAID', 'VNPAY', 1800000.00, 300000.00, 50000.00, 35000.00, 30000.00, 1455000.00, '{"recipient_name": "Nguyễn Văn An", "phone": "0909123456", "province_code": "79", "district_code": "764", "ward_code": "26881", "street_address": "140 Lê Trọng Tấn, Phường Tây Thạnh"}', 'idem-seed-0008-ord-20261228-paid01', 'GHN', NULL, 0, NULL, 'NONE', NULL, 0, NOW() - INTERVAL 105 MINUTE, NOW() - INTERVAL 117 MINUTE, NULL, NULL, NULL, NULL, NULL, NOW() - INTERVAL 2 HOUR),
(9, 'ORD-20261228-PAID02', 4, 'PAID', 'CARD', 15680000.00, 2150000.00, 100000.00, 45000.00, 45000.00, 13430000.00, '{"recipient_name": "Lê Hoàng Cường", "phone": "0908111222", "province_code": "79", "district_code": "766", "ward_code": "26965", "street_address": "250 Cộng Hòa, Phường 13, Tân Bình"}', 'idem-seed-0009-ord-20261228-paid02', 'VIETTEL_POST', NULL, 0, NULL, 'NONE', NULL, 0, NOW() - INTERVAL 225 MINUTE, NOW() - INTERVAL 236 MINUTE, NULL, NULL, NULL, NULL, NULL, NOW() - INTERVAL 4 HOUR),
(10, 'ORD-20261228-ZERO01', 8, 'PAID', 'VNPAY', 540000.00, 121000.00, 500000.00, 25000.00, 25000.00, 0.00, '{"recipient_name": "Ngô Thanh Hải", "phone": "0904555666", "province_code": "56", "district_code": "568", "ward_code": "22330", "street_address": "50 Trần Phú, Nha Trang, Khánh Hòa"}', 'idem-seed-0010-ord-20261228-zero01', 'GHN', NULL, 0, NULL, 'NONE', NULL, 0, NULL, NOW() - INTERVAL 5 HOUR, NULL, NULL, NULL, NULL, NULL, NOW() - INTERVAL 5 HOUR),
(11, 'ORD-20261227-PROC01', 2, 'PROCESSING', 'COD', 1100000.00, 200000.00, 0.00, 35000.00, 0.00, 935000.00, '{"recipient_name": "Trần Thị Bình", "phone": "0912345678", "province_code": "79", "district_code": "760", "ward_code": "26734", "street_address": "72 Lê Thánh Tôn, Phường Bến Nghé"}', 'idem-seed-0011-ord-20261227-proc01', 'GHN', 'GHN882910394', 0, NULL, 'NONE', NULL, 0, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NOW() - INTERVAL 1 DAY),
(12, 'ORD-20261227-PROC02', 5, 'PROCESSING', 'MOMO', 1710000.00, 370000.00, 200000.00, 30000.00, 30000.00, 1140000.00, '{"recipient_name": "Võ Mỹ Dung", "phone": "0907222333", "province_code": "01", "district_code": "001", "ward_code": "00001", "street_address": "45 Tràng Tiền, Hoàn Kiếm, Hà Nội"}', 'idem-seed-0012-ord-20261227-proc02', 'GHTK', 'GHTK772819001', 0, NULL, 'PENDING_APPROVAL', 'Khách muốn đổi địa chỉ giao hàng sang công ty', 0, NOW() - INTERVAL 25 HOUR - INTERVAL 45 MINUTE, NOW() - INTERVAL 25 HOUR - INTERVAL 55 MINUTE, NULL, NULL, NULL, NULL, NULL, NOW() - INTERVAL 26 HOUR),
(13, 'ORD-20261226-SHIP01', 4, 'SHIPPING', 'VNPAY', 1650000.00, 260000.00, 100000.00, 35000.00, 30000.00, 1295000.00, '{"recipient_name": "Lê Hoàng Cường", "phone": "0908111222", "province_code": "79", "district_code": "766", "ward_code": "26965", "street_address": "250 Cộng Hòa, Phường 13, Tân Bình"}', 'idem-seed-0013-ord-20261226-ship01', 'GHN', 'GHN665544331', 0, NULL, 'NONE', NULL, 0, NOW() - INTERVAL 2 DAY + INTERVAL 15 MINUTE, NOW() - INTERVAL 2 DAY + INTERVAL 4 MINUTE, NOW() - INTERVAL 1 DAY, NULL, NULL, NULL, NULL, NOW() - INTERVAL 2 DAY),
(14, 'ORD-20261226-SHIP02', 6, 'SHIPPING', 'COD', 1000000.00, 160000.00, 0.00, 30000.00, 0.00, 870000.00, '{"recipient_name": "Đặng Quốc Em", "phone": "0906333444", "province_code": "79", "district_code": "778", "ward_code": "27472", "street_address": "88 Nguyễn Văn Linh, Quận 7"}', 'idem-seed-0014-ord-20261226-ship02', 'JT', 'JT9900112233', 2, NULL, 'NONE', NULL, 0, NULL, NULL, NOW() - INTERVAL 2 DAY, NULL, NULL, NULL, NULL, NOW() - INTERVAL 3 DAY),
(15, 'ORD-20261225-DELV01', 1, 'DELIVERED', 'VNPAY', 250000.00, 0.00, 0.00, 25000.00, 0.00, 275000.00, '{"recipient_name": "Nguyễn Văn An", "phone": "0909123456", "province_code": "79", "district_code": "764", "ward_code": "26881", "street_address": "140 Lê Trọng Tấn, Phường Tây Thạnh"}', 'idem-seed-0015-ord-20261225-delv01', 'GHTK', 'GHTK991028374', 1, 'https://cdn.ghtk.vn/pod/GHTK991028374.jpg', 'NONE', NULL, 0, NOW() - INTERVAL 5 DAY + INTERVAL 15 MINUTE, NOW() - INTERVAL 5 DAY + INTERVAL 2 MINUTE, NOW() - INTERVAL 4 DAY, NOW() - INTERVAL 2 DAY, NULL, NULL, NULL, NOW() - INTERVAL 5 DAY),
(16, 'ORD-20261218-AUTO07', 2, 'DELIVERED', 'COD', 700000.00, 121000.00, 50000.00, 25000.00, 0.00, 554000.00, '{"recipient_name": "Trần Thị Bình", "phone": "0912345678", "province_code": "79", "district_code": "760", "ward_code": "26734", "street_address": "72 Lê Thánh Tôn, Phường Bến Nghé"}', 'idem-seed-0016-ord-20261218-auto07', 'VIETTEL_POST', 'VTP551234987', 1, 'https://cdn.vtp.vn/pod/VTP551234987.jpg', 'NONE', NULL, 0, NULL, NULL, NOW() - INTERVAL 10 DAY, NOW() - INTERVAL 8 DAY, NULL, NULL, NULL, NOW() - INTERVAL 11 DAY),
(17, 'ORD-20261210-COMP01', 7, 'COMPLETED', 'ZALOPAY', 1160000.00, 180000.00, 98000.00, 30000.00, 30000.00, 882000.00, '{"recipient_name": "Bùi Hương Giang", "phone": "0905444555", "province_code": "48", "district_code": "492", "ward_code": "20230", "street_address": "102 Bạch Đằng, Hải Châu, Đà Nẵng"}', 'idem-seed-0017-ord-20261210-comp01', 'GHN', 'GHN112233445', 1, 'https://cdn.ghn.vn/pod/GHN112233445.jpg', 'NONE', NULL, 0, NOW() - INTERVAL 18 DAY + INTERVAL 15 MINUTE, NOW() - INTERVAL 18 DAY + INTERVAL 3 MINUTE, NOW() - INTERVAL 17 DAY, NOW() - INTERVAL 15 DAY, NULL, NOW() - INTERVAL 8 DAY, NULL, NOW() - INTERVAL 18 DAY),
(18, 'ORD-20261212-COMP02', 8, 'COMPLETED', 'COD', 1390000.00, 240000.00, 100000.00, 35000.00, 17500.00, 1067500.00, '{"recipient_name": "Ngô Thanh Hải", "phone": "0904555666", "province_code": "56", "district_code": "568", "ward_code": "22330", "street_address": "50 Trần Phú, Nha Trang, Khánh Hòa"}', 'idem-seed-0018-ord-20261212-comp02', 'GHTK', 'GHTK334455667', 1, 'https://cdn.ghtk.vn/pod/GHTK334455667.jpg', 'NONE', NULL, 0, NULL, NULL, NOW() - INTERVAL 15 DAY, NOW() - INTERVAL 13 DAY, NULL, NOW() - INTERVAL 12 DAY, NULL, NOW() - INTERVAL 16 DAY),
(19, 'ORD-20261227-CANC01', 1, 'CANCELLED', 'VNPAY', 750000.00, 160000.00, 50000.00, 25000.00, 0.00, 565000.00, '{"recipient_name": "Nguyễn Văn An", "phone": "0909123456", "province_code": "79", "district_code": "764", "ward_code": "26881", "street_address": "140 Lê Trọng Tấn, Phường Tây Thạnh"}', 'idem-seed-0019-ord-20261227-canc01', 'GHN', NULL, 0, NULL, 'NONE', 'Đổi ý muốn mua mẫu khác', 0, NOW() - INTERVAL 1 DAY + INTERVAL 15 MINUTE, NULL, NULL, NULL, NULL, NULL, NOW() - INTERVAL 1 DAY + INTERVAL 4 MINUTE, NOW() - INTERVAL 1 DAY),
(20, 'ORD-20261227-CONF04', 5, 'CANCELLED', 'VNPAY', 400000.00, 81000.00, 0.00, 30000.00, 0.00, 349000.00, '{"recipient_name": "Võ Mỹ Dung", "phone": "0907222333", "province_code": "01", "district_code": "001", "ward_code": "00001", "street_address": "45 Tràng Tiền, Hoàn Kiếm, Hà Nội"}', 'idem-seed-0020-ord-20261227-conf04', 'GHN', NULL, 0, NULL, 'NONE', 'Quá hạn thanh toán 15 phút (EX-02) - Nhận Webhook trễ (EX-04)', 1, NOW() - INTERVAL 19 HOUR - INTERVAL 45 MINUTE, NULL, NULL, NULL, NULL, NULL, NOW() - INTERVAL 19 HOUR - INTERVAL 44 MINUTE, NOW() - INTERVAL 20 HOUR),
(21, 'ORD-20261224-FAIL01', 3, 'FAILED_DELIVERY', 'VNPAY', 1800000.00, 300000.00, 0.00, 30000.00, 0.00, 1530000.00, '{"recipient_name": "Phạm Văn Khóa COD", "phone": "0988777666", "province_code": "79", "district_code": "769", "ward_code": "27100", "street_address": "12 Võ Văn Ngân, TP. Thủ Đức"}', 'idem-seed-0021-ord-20261224-fail01', 'GHN', 'GHN774411223', 3, NULL, 'NONE', 'Không liên lạc được với người nhận sau 3 lần giao', 0, NOW() - INTERVAL 6 DAY + INTERVAL 15 MINUTE, NOW() - INTERVAL 6 DAY + INTERVAL 4 MINUTE, NOW() - INTERVAL 5 DAY, NULL, NULL, NULL, NULL, NOW() - INTERVAL 6 DAY),
(22, 'ORD-20261222-RFND01', 9, 'REFUNDED', 'MOMO', 1290000.00, 300000.00, 50000.00, 30000.00, 30000.00, 940000.00, '{"recipient_name": "Đỗ Minh Hạn Chế", "phone": "0903666777", "province_code": "79", "district_code": "761", "ward_code": "26767", "street_address": "33 Quang Trung, Gò Vấp"}', 'idem-seed-0022-ord-20261222-rfnd01', 'GHTK', NULL, 0, NULL, 'NONE', 'Khách hủy khi đơn ở trạng thái PAID (TC-08)', 0, NOW() - INTERVAL 6 DAY + INTERVAL 15 MINUTE, NOW() - INTERVAL 6 DAY + INTERVAL 2 MINUTE, NULL, NULL, NULL, NULL, NOW() - INTERVAL 6 DAY + INTERVAL 10 MINUTE, NOW() - INTERVAL 6 DAY);

-- ============================================================================
-- 8. CHI TIẾT ĐƠN HÀNG (33 dòng — Price Snapshot BR-03)
-- ============================================================================
INSERT INTO order_items (item_id, order_id, product_id, sku_id, product_name_snapshot, variant_snapshot, image_snapshot, original_price, unit_price, quantity) VALUES
(1, 1, 100, 1042, 'Áo thun Cotton Basic', '{"color": "Trắng", "size": "L"}', 'https://cdn.domain.vn/skus/1042.jpg', 250000.00, 199000.00, 2),
(2, 2, 105, 4101, 'Áo sơ mi Oxford Công Sở', '{"color": "Trắng", "size": "M"}', 'https://cdn.domain.vn/skus/4101.jpg', 420000.00, 350000.00, 1),
(3, 2, 110, 4601, 'Chuột không dây Ergonomic', '{"color": "Đen"}', 'https://cdn.domain.vn/skus/4601.jpg', 690000.00, 540000.00, 1),
(4, 3, 106, 4201, 'Váy Midi Hoa Nhí Vintage', '{"color": "Kem hoa", "size": "S"}', 'https://cdn.domain.vn/skus/4201.jpg', 580000.00, 490000.00, 1),
(5, 3, 111, 4701, 'Bình giữ nhiệt Inox 304 750ml', '{"color": "Bạc Inox", "cap": "750ml"}', 'https://cdn.domain.vn/skus/4701.jpg', 290000.00, 220000.00, 1),
(6, 4, 100, 1043, 'Áo thun Cotton Basic', '{"color": "Đen", "size": "M"}', 'https://cdn.domain.vn/skus/1043.jpg', 250000.00, 199000.00, 1),
(7, 5, 107, 4301, 'Balo Laptop Chống Nước 15.6', '{"color": "Đen", "size": "15.6 inch"}', 'https://cdn.domain.vn/skus/4301.jpg', 750000.00, 590000.00, 1),
(8, 5, 112, 4801, 'Đèn bàn học LED chống cận', '{"color": "Trắng"}', 'https://cdn.domain.vn/skus/4801.jpg', 450000.00, 380000.00, 1),
(9, 6, 101, 1050, 'Quần Jeans Slimfit Classic', '{"color": "Xanh đậm", "size": "30"}', 'https://cdn.domain.vn/skus/1050.jpg', 550000.00, 450000.00, 1),
(10, 7, 106, 4202, 'Váy Midi Hoa Nhí Vintage', '{"color": "Kem hoa", "size": "M"}', 'https://cdn.domain.vn/skus/4202.jpg', 580000.00, 490000.00, 1),
(11, 7, 111, 4701, 'Bình giữ nhiệt Inox 304 750ml', '{"color": "Bạc Inox", "cap": "750ml"}', 'https://cdn.domain.vn/skus/4701.jpg', 290000.00, 220000.00, 2),
(12, 8, 103, 3001, 'Giày Sneaker Thể Thao Pro', '{"color": "Trắng", "size": "42"}', 'https://cdn.domain.vn/skus/3001.jpg', 1800000.00, 1500000.00, 1),
(13, 9, 104, 4001, 'Laptop Ultrabook 14 inch', '{"color": "Bạc", "spec": "16GB/512GB"}', 'https://cdn.domain.vn/skus/4001.jpg', 14990000.00, 12990000.00, 1),
(14, 9, 110, 4601, 'Chuột không dây Ergonomic', '{"color": "Đen"}', 'https://cdn.domain.vn/skus/4601.jpg', 690000.00, 540000.00, 1),
(15, 10, 100, 1042, 'Áo thun Cotton Basic', '{"color": "Trắng", "size": "L"}', 'https://cdn.domain.vn/skus/1042.jpg', 250000.00, 199000.00, 1),
(16, 10, 111, 4701, 'Bình giữ nhiệt Inox 304 750ml', '{"color": "Bạc Inox", "cap": "750ml"}', 'https://cdn.domain.vn/skus/4701.jpg', 290000.00, 220000.00, 1),
(17, 11, 101, 1051, 'Quần Jeans Slimfit Classic', '{"color": "Đen", "size": "32"}', 'https://cdn.domain.vn/skus/1051.jpg', 550000.00, 450000.00, 2),
(18, 12, 108, 4401, 'Tai nghe Bluetooth ANC Pro', '{"color": "Trắng"}', 'https://cdn.domain.vn/skus/4401.jpg', 1290000.00, 990000.00, 1),
(19, 12, 105, 4102, 'Áo sơ mi Oxford Công Sở', '{"color": "Xanh nhạt", "size": "L"}', 'https://cdn.domain.vn/skus/4102.jpg', 420000.00, 350000.00, 1),
(20, 13, 109, 4501, 'Bàn phím cơ Wireless 75%', '{"color": "Trắng", "switch": "Red"}', 'https://cdn.domain.vn/skus/4501.jpg', 1650000.00, 1390000.00, 1),
(21, 14, 100, 1044, 'Áo thun Cotton Basic', '{"color": "Xám", "size": "XL"}', 'https://cdn.domain.vn/skus/1044.jpg', 250000.00, 250000.00, 1),
(22, 14, 107, 4301, 'Balo Laptop Chống Nước 15.6', '{"color": "Đen", "size": "15.6 inch"}', 'https://cdn.domain.vn/skus/4301.jpg', 750000.00, 590000.00, 1),
(23, 15, 100, 1044, 'Áo thun Cotton Basic', '{"color": "Xám", "size": "XL"}', 'https://cdn.domain.vn/skus/1044.jpg', 250000.00, 250000.00, 1),
(24, 16, 100, 1042, 'Áo thun Cotton Basic', '{"color": "Trắng", "size": "L"}', 'https://cdn.domain.vn/skus/1042.jpg', 250000.00, 199000.00, 1),
(25, 16, 112, 4801, 'Đèn bàn học LED chống cận', '{"color": "Trắng"}', 'https://cdn.domain.vn/skus/4801.jpg', 450000.00, 380000.00, 1),
(26, 17, 106, 4201, 'Váy Midi Hoa Nhí Vintage', '{"color": "Kem hoa", "size": "S"}', 'https://cdn.domain.vn/skus/4201.jpg', 580000.00, 490000.00, 2),
(27, 18, 105, 4101, 'Áo sơ mi Oxford Công Sở', '{"color": "Trắng", "size": "M"}', 'https://cdn.domain.vn/skus/4101.jpg', 420000.00, 350000.00, 2),
(28, 18, 101, 1050, 'Quần Jeans Slimfit Classic', '{"color": "Xanh đậm", "size": "30"}', 'https://cdn.domain.vn/skus/1050.jpg', 550000.00, 450000.00, 1),
(29, 19, 107, 4301, 'Balo Laptop Chống Nước 15.6', '{"color": "Đen", "size": "15.6 inch"}', 'https://cdn.domain.vn/skus/4301.jpg', 750000.00, 590000.00, 1),
(30, 20, 102, 2089, 'Mũ lưỡi trai Classic', '{"color": "Be", "size": "Freesize"}', 'https://cdn.domain.vn/skus/2089.jpg', 150000.00, 120000.00, 1),
(31, 20, 100, 1043, 'Áo thun Cotton Basic', '{"color": "Đen", "size": "M"}', 'https://cdn.domain.vn/skus/1043.jpg', 250000.00, 199000.00, 1),
(32, 21, 103, 3002, 'Giày Sneaker Thể Thao Pro', '{"color": "Đen", "size": "43"}', 'https://cdn.domain.vn/skus/3002.jpg', 1800000.00, 1500000.00, 1),
(33, 22, 108, 4401, 'Tai nghe Bluetooth ANC Pro', '{"color": "Trắng"}', 'https://cdn.domain.vn/skus/4401.jpg', 1290000.00, 990000.00, 1);

-- ============================================================================
-- 9. GIỮ CHỖ TỒN KHO (33 dòng)
-- ============================================================================
INSERT INTO inventory_reservations (reservation_id, order_id, sku_id, quantity, status, expires_at) VALUES
(1, 1, 1042, 2, 'LOCKED', NOW() + INTERVAL 10 MINUTE),
(2, 2, 4101, 1, 'LOCKED', NOW() + INTERVAL 12 MINUTE),
(3, 2, 4601, 1, 'LOCKED', NOW() + INTERVAL 12 MINUTE),
(4, 3, 4201, 1, 'LOCKED', NOW() + INTERVAL 8 MINUTE),
(5, 3, 4701, 1, 'LOCKED', NOW() + INTERVAL 8 MINUTE),
(6, 4, 1043, 1, 'LOCKED', NOW() - INTERVAL 20 MINUTE),
(7, 5, 4301, 1, 'LOCKED', NOW() - INTERVAL 45 MINUTE),
(8, 5, 4801, 1, 'LOCKED', NOW() - INTERVAL 45 MINUTE),
(9, 6, 1050, 1, 'LOCKED', NULL),
(10, 7, 4202, 1, 'LOCKED', NULL),
(11, 7, 4701, 2, 'LOCKED', NULL),
(12, 8, 3001, 1, 'LOCKED', NULL),
(13, 9, 4001, 1, 'LOCKED', NULL),
(14, 9, 4601, 1, 'LOCKED', NULL),
(15, 10, 1042, 1, 'LOCKED', NULL),
(16, 10, 4701, 1, 'LOCKED', NULL),
(17, 11, 1051, 2, 'LOCKED', NULL),
(18, 12, 4401, 1, 'LOCKED', NULL),
(19, 12, 4102, 1, 'LOCKED', NULL),
(20, 13, 4501, 1, 'LOCKED', NULL),
(21, 14, 1044, 1, 'LOCKED', NULL),
(22, 14, 4301, 1, 'LOCKED', NULL),
(23, 15, 1044, 1, 'COMMITTED', NULL),
(24, 16, 1042, 1, 'COMMITTED', NULL),
(25, 16, 4801, 1, 'COMMITTED', NULL),
(26, 17, 4201, 2, 'COMMITTED', NULL),
(27, 18, 4101, 2, 'COMMITTED', NULL),
(28, 18, 1050, 1, 'COMMITTED', NULL),
(29, 19, 4301, 1, 'RELEASED', NULL),
(30, 20, 2089, 1, 'RELEASED', NULL),
(31, 20, 1043, 1, 'RELEASED', NULL),
(32, 21, 3002, 1, 'LOCKED', NULL),
(33, 22, 4401, 1, 'RELEASED', NULL);

-- ============================================================================
-- 10. NHẬT KÝ SỬ DỤNG VOUCHER (28 dòng)
-- ============================================================================
INSERT INTO voucher_usages (usage_id, voucher_id, user_id, order_id, voucher_scope, discount_applied, status) VALUES
(1, 1, 1, 1, 'ORDER', 50000.00, 'RESERVED'),
(2, 3, 1, 1, 'SHIPPING', 25000.00, 'RESERVED'),
(3, 2, 4, 2, 'ORDER', 89000.00, 'RESERVED'),
(4, 4, 4, 2, 'SHIPPING', 15000.00, 'RESERVED'),
(5, 1, 5, 3, 'ORDER', 50000.00, 'RESERVED'),
(6, 8, 2, 4, 'ORDER', 20000.00, 'RESERVED'),
(7, 3, 2, 4, 'SHIPPING', 30000.00, 'RESERVED'),
(8, 2, 6, 5, 'ORDER', 97000.00, 'RESERVED'),
(9, 1, 7, 7, 'ORDER', 50000.00, 'USED'),
(10, 3, 7, 7, 'SHIPPING', 30000.00, 'USED'),
(11, 1, 1, 8, 'ORDER', 50000.00, 'USED'),
(12, 3, 1, 8, 'SHIPPING', 30000.00, 'USED'),
(13, 6, 4, 9, 'ORDER', 100000.00, 'USED'),
(14, 9, 4, 9, 'SHIPPING', 45000.00, 'USED'),
(15, 5, 8, 10, 'ORDER', 500000.00, 'USED'),
(16, 3, 8, 10, 'SHIPPING', 25000.00, 'USED'),
(17, 7, 5, 12, 'ORDER', 200000.00, 'USED'),
(18, 3, 5, 12, 'SHIPPING', 30000.00, 'USED'),
(19, 6, 4, 13, 'ORDER', 100000.00, 'USED'),
(20, 3, 4, 13, 'SHIPPING', 30000.00, 'USED'),
(21, 1, 2, 16, 'ORDER', 50000.00, 'USED'),
(22, 2, 7, 17, 'ORDER', 98000.00, 'USED'),
(23, 3, 7, 17, 'SHIPPING', 30000.00, 'USED'),
(24, 6, 8, 18, 'ORDER', 100000.00, 'USED'),
(25, 4, 8, 18, 'SHIPPING', 17500.00, 'USED'),
(26, 1, 1, 19, 'ORDER', 50000.00, 'RELEASED'),
(27, 1, 9, 22, 'ORDER', 50000.00, 'RELEASED'),
(28, 3, 9, 22, 'SHIPPING', 30000.00, 'RELEASED');

-- ============================================================================
-- 11. GIAO DỊCH THANH TOÁN & HOÀN TIỀN (17 dòng)
-- ============================================================================
INSERT INTO payment_transactions (transaction_id, order_id, provider, merchant_txn_ref, provider_txn_ref, amount, txn_type, status, raw_webhook_payload, signature_verified, verified_at) VALUES
(1, 1, 'VNPAY', 'TXN-ORD01-01', NULL, 348000.00, 'CHARGE', 'PENDING', NULL, 0, NULL),
(2, 2, 'MOMO', 'TXN-ORD02-01', NULL, 816000.00, 'CHARGE', 'PENDING', NULL, 0, NULL),
(3, 3, 'ZALOPAY', 'TXN-ORD03-01', NULL, 695000.00, 'CHARGE', 'PENDING', NULL, 0, NULL),
(4, 4, 'MOMO', 'TXN-ORD04-01', NULL, 179000.00, 'CHARGE', 'PENDING', NULL, 0, NULL),
(5, 5, 'VNPAY', 'TXN-ORD05-01', NULL, 905000.00, 'CHARGE', 'PENDING', NULL, 0, NULL),
(6, 8, 'VNPAY', 'TXN-ORD08-01', 'VNP14829104', 1455000.00, 'CHARGE', 'SUCCESS', '{"vnp_TxnRef": "TXN-ORD08-01", "vnp_TransactionNo": "VNP14829104", "vnp_ResponseCode": "00"}', 1, NOW() - INTERVAL 117 MINUTE),
(7, 9, 'CARD', 'TXN-ORD09-01', 'STRIPE-CH-9901', 13430000.00, 'CHARGE', 'SUCCESS', '{"charge_id": "STRIPE-CH-9901", "status": "succeeded"}', 1, NOW() - INTERVAL 236 MINUTE),
(8, 12, 'MOMO', 'TXN-ORD12-01', 'MOMO-99881122', 1140000.00, 'CHARGE', 'SUCCESS', '{"orderId": "TXN-ORD12-01", "transId": "MOMO-99881122", "resultCode": 0}', 1, NOW() - INTERVAL 25 HOUR - INTERVAL 55 MINUTE),
(9, 13, 'VNPAY', 'TXN-ORD13-01', 'VNP14828801', 1295000.00, 'CHARGE', 'SUCCESS', '{"vnp_ResponseCode": "00"}', 1, NOW() - INTERVAL 2 DAY + INTERVAL 4 MINUTE),
(10, 15, 'VNPAY', 'TXN-ORD15-01', 'VNP14820001', 275000.00, 'CHARGE', 'SUCCESS', '{"vnp_ResponseCode": "00"}', 1, NOW() - INTERVAL 5 DAY + INTERVAL 2 MINUTE),
(11, 17, 'ZALOPAY', 'TXN-ORD17-01', 'ZLP-88776655', 882000.00, 'CHARGE', 'SUCCESS', '{"return_code": 1}', 1, NOW() - INTERVAL 18 DAY + INTERVAL 3 MINUTE),
(12, 19, 'VNPAY', 'TXN-ORD19-01', NULL, 565000.00, 'CHARGE', 'FAILED', NULL, 0, NULL),
(13, 20, 'VNPAY', 'TXN-ORD20-01', 'VNP14829999', 349000.00, 'CHARGE', 'CONFLICT', '{"vnp_ResponseCode": "00", "note": "Late IPN after timeout"}', 1, NOW() - INTERVAL 19 HOUR - INTERVAL 42 MINUTE),
(14, 20, 'VNPAY', 'RF-ORD20-01', NULL, 349000.00, 'REFUND', 'PENDING', NULL, 0, NULL),
(15, 21, 'VNPAY', 'TXN-ORD21-01', 'VNP14819988', 1530000.00, 'CHARGE', 'SUCCESS', '{"vnp_ResponseCode": "00"}', 1, NOW() - INTERVAL 6 DAY + INTERVAL 4 MINUTE),
(16, 22, 'MOMO', 'TXN-ORD22-01', 'MOMO-77665544', 940000.00, 'CHARGE', 'SUCCESS', '{"resultCode": 0}', 1, NOW() - INTERVAL 6 DAY + INTERVAL 2 MINUTE),
(17, 22, 'MOMO', 'RF-ORD22-01', 'MOMO-RF-77665544', 940000.00, 'REFUND', 'SUCCESS', '{"resultCode": 0, "refund": true}', 1, NOW() - INTERVAL 5 DAY);

-- ============================================================================
-- 12. LỊCH SỬ TRẠNG THÁI ĐƠN HÀNG (57 dòng — Audit Trail bất biến)
-- ============================================================================
INSERT INTO order_status_histories (order_id, from_status, to_status, actor_type, actor_id, reason, correlation_id, created_at) VALUES
(1, NULL, 'PENDING_PAYMENT', 'BUYER', '1', 'Khách tạo đơn VNPay', 'seed-corr-01-1', NOW() - INTERVAL 5 MINUTE),
(2, NULL, 'PENDING_PAYMENT', 'BUYER', '4', 'Khách tạo đơn MoMo', 'seed-corr-02-1', NOW() - INTERVAL 3 MINUTE),
(3, NULL, 'PENDING_PAYMENT', 'BUYER', '5', 'Khách tạo đơn ZaloPay', 'seed-corr-03-1', NOW() - INTERVAL 7 MINUTE),
(4, NULL, 'PENDING_PAYMENT', 'BUYER', '2', 'Khách tạo đơn MoMo (chờ quét Timeout EX-02)', 'seed-corr-04-1', NOW() - INTERVAL 35 MINUTE),
(5, NULL, 'PENDING_PAYMENT', 'BUYER', '6', 'Khách tạo đơn VNPay (chờ quét Timeout EX-02)', 'seed-corr-05-1', NOW() - INTERVAL 60 MINUTE),
(6, NULL, 'PENDING_CONFIRMATION', 'BUYER', '1', 'Khách tạo đơn COD', 'seed-corr-06-1', NOW() - INTERVAL 2 HOUR),
(7, NULL, 'PENDING_CONFIRMATION', 'BUYER', '7', 'Khách tạo đơn COD', 'seed-corr-07-1', NOW() - INTERVAL 3 HOUR),
(8, NULL, 'PENDING_PAYMENT', 'BUYER', '1', 'Tạo đơn VNPay', 'seed-corr-08-1', NOW() - INTERVAL 2 HOUR),
(8, 'PENDING_PAYMENT', 'PAID', 'PAYMENT_GATEWAY', 'VNPAY', 'VNPay IPN Verified', 'seed-corr-08-2', NOW() - INTERVAL 117 MINUTE),
(9, NULL, 'PENDING_PAYMENT', 'BUYER', '4', 'Tạo đơn thẻ quốc tế', 'seed-corr-09-1', NOW() - INTERVAL 4 HOUR),
(9, 'PENDING_PAYMENT', 'PAID', 'PAYMENT_GATEWAY', 'CARD', 'Card Gateway Webhook Verified', 'seed-corr-09-2', NOW() - INTERVAL 236 MINUTE),
(10, NULL, 'PAID', 'SYSTEM', 'AUTO', 'ZERO_AMOUNT_AUTO_PAID (Đơn 0 VNĐ bỏ qua cổng thanh toán)', 'seed-corr-10-1', NOW() - INTERVAL 5 HOUR),
(11, NULL, 'PENDING_CONFIRMATION', 'BUYER', '2', 'Tạo đơn COD', 'seed-corr-11-1', NOW() - INTERVAL 1 DAY),
(11, 'PENDING_CONFIRMATION', 'PROCESSING', 'WAREHOUSE', '11', 'Kho xác nhận & tạo vận đơn GHN882910394', 'seed-corr-11-2', NOW() - INTERVAL 20 HOUR),
(12, NULL, 'PENDING_PAYMENT', 'BUYER', '5', 'Tạo đơn MoMo', 'seed-corr-12-1', NOW() - INTERVAL 26 HOUR),
(12, 'PENDING_PAYMENT', 'PAID', 'PAYMENT_GATEWAY', 'MOMO', 'MoMo IPN Verified', 'seed-corr-12-2', NOW() - INTERVAL 25 HOUR - INTERVAL 55 MINUTE),
(12, 'PAID', 'PROCESSING', 'WAREHOUSE', '11', 'Kho xác nhận đóng gói & tạo vận đơn GHTK772819001', 'seed-corr-12-3', NOW() - INTERVAL 22 HOUR),
(13, NULL, 'PENDING_PAYMENT', 'BUYER', '4', 'Tạo đơn VNPay', 'seed-corr-13-1', NOW() - INTERVAL 2 DAY),
(13, 'PENDING_PAYMENT', 'PAID', 'PAYMENT_GATEWAY', 'VNPAY', 'VNPay IPN Verified', 'seed-corr-13-2', NOW() - INTERVAL 2 DAY + INTERVAL 4 MINUTE),
(13, 'PAID', 'PROCESSING', 'WAREHOUSE', '11', 'Kho đóng gói', 'seed-corr-13-3', NOW() - INTERVAL 40 HOUR),
(13, 'PROCESSING', 'SHIPPING', 'CARRIER_3PL', 'GHN', 'GHN đã lấy hàng', 'seed-corr-13-4', NOW() - INTERVAL 1 DAY),
(14, NULL, 'PENDING_CONFIRMATION', 'BUYER', '6', 'Tạo đơn COD', 'seed-corr-14-1', NOW() - INTERVAL 3 DAY),
(14, 'PENDING_CONFIRMATION', 'PROCESSING', 'WAREHOUSE', '12', 'Kho đóng gói', 'seed-corr-14-2', NOW() - INTERVAL 60 HOUR),
(14, 'PROCESSING', 'SHIPPING', 'CARRIER_3PL', 'JT', 'J&T lấy hàng (đã thử giao 2 lần không nghe máy)', 'seed-corr-14-3', NOW() - INTERVAL 2 DAY),
(15, NULL, 'PENDING_PAYMENT', 'BUYER', '1', 'Tạo đơn VNPay', 'seed-corr-15-1', NOW() - INTERVAL 5 DAY),
(15, 'PENDING_PAYMENT', 'PAID', 'PAYMENT_GATEWAY', 'VNPAY', 'VNPay IPN Verified', 'seed-corr-15-2', NOW() - INTERVAL 5 DAY + INTERVAL 2 MINUTE),
(15, 'PAID', 'PROCESSING', 'WAREHOUSE', '11', 'Kho đóng gói', 'seed-corr-15-3', NOW() - INTERVAL 100 HOUR),
(15, 'PROCESSING', 'SHIPPING', 'CARRIER_3PL', 'GHTK', 'GHTK lấy hàng', 'seed-corr-15-4', NOW() - INTERVAL 4 DAY),
(15, 'SHIPPING', 'DELIVERED', 'CARRIER_3PL', 'GHTK', 'Giao thành công (có POD)', 'seed-corr-15-5', NOW() - INTERVAL 2 DAY),
(16, NULL, 'PENDING_CONFIRMATION', 'BUYER', '2', 'Tạo đơn COD', 'seed-corr-16-1', NOW() - INTERVAL 11 DAY),
(16, 'PENDING_CONFIRMATION', 'PROCESSING', 'WAREHOUSE', '11', 'Kho đóng gói', 'seed-corr-16-2', NOW() - INTERVAL 250 HOUR),
(16, 'PROCESSING', 'SHIPPING', 'CARRIER_3PL', 'VIETTEL_POST', 'Viettel Post lấy hàng', 'seed-corr-16-3', NOW() - INTERVAL 10 DAY),
(16, 'SHIPPING', 'DELIVERED', 'CARRIER_3PL', 'VIETTEL_POST', 'Giao thành công (chờ Cronjob 7 ngày BR-10)', 'seed-corr-16-4', NOW() - INTERVAL 8 DAY),
(17, NULL, 'PENDING_PAYMENT', 'BUYER', '7', 'Tạo đơn ZaloPay', 'seed-corr-17-1', NOW() - INTERVAL 18 DAY),
(17, 'PENDING_PAYMENT', 'PAID', 'PAYMENT_GATEWAY', 'ZALOPAY', 'ZaloPay IPN Verified', 'seed-corr-17-2', NOW() - INTERVAL 18 DAY + INTERVAL 3 MINUTE),
(17, 'PAID', 'PROCESSING', 'WAREHOUSE', '11', 'Kho đóng gói', 'seed-corr-17-3', NOW() - INTERVAL 17 DAY - INTERVAL 4 HOUR),
(17, 'PROCESSING', 'SHIPPING', 'CARRIER_3PL', 'GHN', 'Bàn giao GHN', 'seed-corr-17-4', NOW() - INTERVAL 17 DAY),
(17, 'SHIPPING', 'DELIVERED', 'CARRIER_3PL', 'GHN', 'Giao thành công', 'seed-corr-17-5', NOW() - INTERVAL 15 DAY),
(17, 'DELIVERED', 'COMPLETED', 'SYSTEM', 'CRON', 'Tự động hoàn tất sau 7 ngày (BR-10)', 'seed-corr-17-6', NOW() - INTERVAL 8 DAY),
(18, NULL, 'PENDING_CONFIRMATION', 'BUYER', '8', 'Tạo đơn COD', 'seed-corr-18-1', NOW() - INTERVAL 16 DAY),
(18, 'PENDING_CONFIRMATION', 'PROCESSING', 'WAREHOUSE', '12', 'Kho đóng gói', 'seed-corr-18-2', NOW() - INTERVAL 15 DAY - INTERVAL 6 HOUR),
(18, 'PROCESSING', 'SHIPPING', 'CARRIER_3PL', 'GHTK', 'Bàn giao GHTK', 'seed-corr-18-3', NOW() - INTERVAL 15 DAY),
(18, 'SHIPPING', 'DELIVERED', 'CARRIER_3PL', 'GHTK', 'Giao thành công & thu COD', 'seed-corr-18-4', NOW() - INTERVAL 13 DAY),
(18, 'DELIVERED', 'COMPLETED', 'BUYER', '8', 'Khách bấm Đã nhận được hàng', 'seed-corr-18-5', NOW() - INTERVAL 12 DAY),
(19, NULL, 'PENDING_PAYMENT', 'BUYER', '1', 'Tạo đơn VNPay', 'seed-corr-19-1', NOW() - INTERVAL 1 DAY),
(19, 'PENDING_PAYMENT', 'CANCELLED', 'BUYER', '1', 'Khách tự hủy đơn trước khi thanh toán', 'seed-corr-19-2', NOW() - INTERVAL 1 DAY + INTERVAL 4 MINUTE),
(20, NULL, 'PENDING_PAYMENT', 'BUYER', '5', 'Tạo đơn VNPay', 'seed-corr-20-1', NOW() - INTERVAL 20 HOUR),
(20, 'PENDING_PAYMENT', 'CANCELLED', 'SYSTEM', 'CRON', 'Tự động hủy do quá hạn 15 phút (EX-02); ghi nhận Payment Conflict EX-04 & khởi tạo Auto-Refund', 'seed-corr-20-2', NOW() - INTERVAL 19 HOUR - INTERVAL 44 MINUTE),
(21, NULL, 'PENDING_PAYMENT', 'BUYER', '3', 'Tạo đơn VNPay', 'seed-corr-21-1', NOW() - INTERVAL 6 DAY),
(21, 'PENDING_PAYMENT', 'PAID', 'PAYMENT_GATEWAY', 'VNPAY', 'VNPay IPN Verified', 'seed-corr-21-2', NOW() - INTERVAL 6 DAY + INTERVAL 4 MINUTE),
(21, 'PAID', 'PROCESSING', 'WAREHOUSE', '11', 'Kho đóng gói', 'seed-corr-21-3', NOW() - INTERVAL 5 DAY - INTERVAL 3 HOUR),
(21, 'PROCESSING', 'SHIPPING', 'CARRIER_3PL', 'GHN', 'Bàn giao GHN', 'seed-corr-21-4', NOW() - INTERVAL 5 DAY),
(21, 'SHIPPING', 'FAILED_DELIVERY', 'CARRIER_3PL', 'GHN', 'Giao thất bại lần 3 - Chuyển hoàn về kho', 'seed-corr-21-5', NOW() - INTERVAL 1 DAY),
(22, NULL, 'PENDING_PAYMENT', 'BUYER', '9', 'Tạo đơn MoMo', 'seed-corr-22-1', NOW() - INTERVAL 6 DAY),
(22, 'PENDING_PAYMENT', 'PAID', 'PAYMENT_GATEWAY', 'MOMO', 'MoMo IPN Verified', 'seed-corr-22-2', NOW() - INTERVAL 6 DAY + INTERVAL 2 MINUTE),
(22, 'PAID', 'CANCELLED', 'BUYER', '9', 'Khách tự hủy đơn PAID trước khi đóng gói', 'seed-corr-22-3', NOW() - INTERVAL 6 DAY + INTERVAL 10 MINUTE),
(22, 'CANCELLED', 'REFUNDED', 'PAYMENT_GATEWAY', 'MOMO', 'Hoàn tiền về ví MoMo thành công', 'seed-corr-22-4', NOW() - INTERVAL 5 DAY);


-- 1. Đổi collation bảng categories cho khớp với products
ALTER TABLE categories
  CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- 2. Chạy lại lệnh đồng bộ category_id
UPDATE products p
INNER JOIN categories c ON c.name = TRIM(p.category_name)
SET p.category_id = c.category_id
WHERE p.category_name IS NOT NULL AND TRIM(p.category_name) <> '';

-- 3. Thêm cột category_id vào bảng products + khóa ngoại
ALTER TABLE products
    ADD COLUMN category_id BIGINT UNSIGNED NULL AFTER category_name,
    ADD KEY idx_products_category_id (category_id),
    ADD CONSTRAINT fk_products_category
        FOREIGN KEY (category_id) REFERENCES categories (category_id)
        ON DELETE SET NULL
        ON UPDATE CASCADE;

-- 4. Đồng bộ category_id cho các sản phẩm cũ
UPDATE products p
INNER JOIN categories c ON c.name = TRIM(p.category_name)
SET p.category_id = c.category_id
WHERE p.category_name IS NOT NULL AND TRIM(p.category_name) <> '';
