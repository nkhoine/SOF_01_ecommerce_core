-- ============================================================================
-- HỆ THỐNG ĐẶT HÀNG, TỒN KHO, THANH TOÁN & VẬN CHUYỂN TMĐT (E-COMMERCE CORE)
-- Hệ quản trị: MySQL 8.0.16+ (InnoDB)
-- ============================================================================

CREATE DATABASE IF NOT EXISTS ecommerce_core
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_unicode_ci;

USE ecommerce_core;

SET FOREIGN_KEY_CHECKS = 0;

DROP TRIGGER IF EXISTS trg_validate_order_status_transition;
DROP TRIGGER IF EXISTS trg_audit_no_update;
DROP TRIGGER IF EXISTS trg_audit_no_delete;

DROP TABLE IF EXISTS order_status_histories;
DROP TABLE IF EXISTS payment_transactions;
DROP TABLE IF EXISTS voucher_usages;
DROP TABLE IF EXISTS inventory_reservations;
DROP TABLE IF EXISTS order_items;
DROP TABLE IF EXISTS orders;
DROP TABLE IF EXISTS vouchers;
DROP TABLE IF EXISTS inventory;
DROP TABLE IF EXISTS cart_items;
DROP TABLE IF EXISTS product_skus;
DROP TABLE IF EXISTS products;
DROP TABLE IF EXISTS users;

SET FOREIGN_KEY_CHECKS = 1;

-- ============================================================================
-- 1. NGƯỜI DÙNG & PHÂN QUYỀN
-- ============================================================================

CREATE TABLE users (
    user_id                 BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    email                   VARCHAR(255) NOT NULL,
    phone                   VARCHAR(20) NOT NULL,
    password_hash           VARCHAR(255) NOT NULL,
    full_name               VARCHAR(150) NOT NULL,
    role                    ENUM('BUYER', 'SELLER', 'WAREHOUSE', 'ADMIN') NOT NULL DEFAULT 'BUYER',
    saved_addresses         JSON NULL,
    is_cod_blocked          TINYINT(1) NOT NULL DEFAULT 0,
    failed_delivery_count   INT UNSIGNED NOT NULL DEFAULT 0,
    is_active               TINYINT(1) NOT NULL DEFAULT 1,
    created_at              DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at              DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_users_email (email),
    INDEX idx_users_phone (phone)
) ENGINE=InnoDB;

-- ============================================================================
-- 2. SẢN PHẨM, BIẾN THỂ (SKU) & GIỎ HÀNG
-- ============================================================================

CREATE TABLE products (
    product_id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    product_name            VARCHAR(255) NOT NULL,
    slug                    VARCHAR(255) NOT NULL,
    category_name           VARCHAR(100) NULL,
    description             TEXT NULL,
    status                  ENUM('ACTIVE', 'HIDDEN', 'DISCONTINUED') NOT NULL DEFAULT 'ACTIVE',
    created_at              DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at              DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_products_slug (slug),
    INDEX idx_products_status (status)
) ENGINE=InnoDB;

CREATE TABLE product_skus (
    sku_id                  BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    product_id              BIGINT UNSIGNED NOT NULL,
    sku_code                VARCHAR(64) NOT NULL,
    variant_attributes      JSON NOT NULL,                  -- VD: {"color": "Trắng", "size": "L"}
    thumbnail_url           VARCHAR(500) NULL,
    base_price              DECIMAL(15, 2) NOT NULL,
    sale_price              DECIMAL(15, 2) NOT NULL,
    weight_grams            INT UNSIGNED NOT NULL DEFAULT 0,
    dimensions_cm           JSON NULL,                      -- VD: {"l": 20, "w": 15, "h": 5}
    status                  ENUM('ACTIVE', 'HIDDEN', 'DISCONTINUED') NOT NULL DEFAULT 'ACTIVE',
    created_at              DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at              DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_skus_code (sku_code),
    INDEX idx_skus_product_status (product_id, status),
    CONSTRAINT chk_sku_prices CHECK (base_price >= 0.00 AND sale_price >= 0.00 AND sale_price <= base_price),
    CONSTRAINT fk_skus_product FOREIGN KEY (product_id) REFERENCES products(product_id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE cart_items (
    cart_item_id            BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id                 BIGINT UNSIGNED NOT NULL,
    sku_id                  BIGINT UNSIGNED NOT NULL,
    quantity                INT UNSIGNED NOT NULL,
    created_at              DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at              DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_cart_user_sku (user_id, sku_id),
    CONSTRAINT chk_cart_qty CHECK (quantity > 0),
    CONSTRAINT fk_cart_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
    CONSTRAINT fk_cart_sku FOREIGN KEY (sku_id) REFERENCES product_skus(sku_id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ============================================================================
-- 3. TỒN KHO
-- ============================================================================

CREATE TABLE inventory (
    sku_id                  BIGINT UNSIGNED PRIMARY KEY,
    on_hand                 INT UNSIGNED NOT NULL DEFAULT 0,
    reserved                INT UNSIGNED NOT NULL DEFAULT 0,
    available_stock         INT GENERATED ALWAYS AS (CAST(on_hand AS SIGNED) - CAST(reserved AS SIGNED)) STORED,
    updated_at              DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT chk_inventory_no_oversell CHECK (reserved <= on_hand),
    CONSTRAINT fk_inventory_sku FOREIGN KEY (sku_id) REFERENCES product_skus(sku_id) ON DELETE RESTRICT
) ENGINE=InnoDB;

-- ============================================================================
-- 4. MÃ GIẢM GIÁ (VOUCHERS)
-- ============================================================================

CREATE TABLE vouchers (
    voucher_id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    code                    VARCHAR(50) NOT NULL,
    voucher_scope           ENUM('ORDER', 'SHIPPING') NOT NULL,
    discount_type           ENUM('FIXED_AMOUNT', 'PERCENTAGE') NOT NULL,
    discount_value          DECIMAL(15, 2) NOT NULL,
    min_order_value         DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
    max_discount            DECIMAL(15, 2) NULL,
    usage_limit             INT UNSIGNED NOT NULL,
    used_count              INT UNSIGNED NOT NULL DEFAULT 0,
    per_user_limit          INT UNSIGNED NOT NULL DEFAULT 1,
    applicable_rules        JSON NULL,
    start_at                DATETIME NOT NULL,
    end_at                  DATETIME NOT NULL,
    is_active               TINYINT(1) NOT NULL DEFAULT 1,
    created_at              DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_vouchers_code (code),
    CONSTRAINT chk_voucher_values CHECK (
        discount_value > 0.00
        AND min_order_value >= 0.00
        AND (max_discount IS NULL OR max_discount >= 0.00)
    ),
    CONSTRAINT chk_voucher_dates CHECK (end_at > start_at),
    CONSTRAINT chk_voucher_quota CHECK (used_count <= usage_limit AND usage_limit > 0 AND per_user_limit > 0)
) ENGINE=InnoDB;

-- ============================================================================
-- 5. ĐƠN HÀNG & CHI TIẾT ĐƠN HÀNG
-- ============================================================================

CREATE TABLE orders (
    order_id                    BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    order_code                  VARCHAR(32) NOT NULL,
    user_id                     BIGINT UNSIGNED NOT NULL,
    status                      ENUM(
                                    'PENDING_PAYMENT',
                                    'PENDING_CONFIRMATION',
                                    'PAID',
                                    'PROCESSING',
                                    'SHIPPING',
                                    'DELIVERED',
                                    'COMPLETED',
                                    'CANCELLED',
                                    'FAILED_DELIVERY',
                                    'REFUNDED'
                                ) NOT NULL,
    payment_method              VARCHAR(30) NOT NULL,

    subtotal                    DECIMAL(15, 2) NOT NULL,
    product_discount_amount     DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
    order_voucher_discount      DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
    shipping_fee                DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
    shipping_voucher_discount   DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
    discount_amount             DECIMAL(15, 2) GENERATED ALWAYS AS (
                                    product_discount_amount + order_voucher_discount + shipping_voucher_discount
                                ) STORED,
    total_amount                DECIMAL(15, 2) NOT NULL,

    shipping_address_snapshot   JSON NOT NULL,
    idempotency_key             VARCHAR(128) NOT NULL,

    carrier_code                VARCHAR(50) NULL,
    tracking_code               VARCHAR(100) NULL,
    delivery_attempts           TINYINT UNSIGNED NOT NULL DEFAULT 0,
    pod_url                     TEXT NULL,

    cancel_request_status       ENUM('NONE', 'PENDING_APPROVAL', 'APPROVED', 'REJECTED') NOT NULL DEFAULT 'NONE',
    cancel_reason               TEXT NULL,

    has_payment_conflict        TINYINT(1) NOT NULL DEFAULT 0,
    payment_expires_at          DATETIME NULL,
    paid_at                     DATETIME NULL,
    shipped_at                  DATETIME NULL,
    delivered_at                DATETIME NULL,
    returned_at                 DATETIME NULL,
    completed_at                DATETIME NULL,
    cancelled_at                DATETIME NULL,
    created_at                  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at                  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    UNIQUE KEY uq_orders_code (order_code),
    UNIQUE KEY uq_orders_idempotency (user_id, idempotency_key),
    UNIQUE KEY uq_orders_carrier_tracking (carrier_code, tracking_code),

    INDEX idx_orders_user_created (user_id, created_at DESC),
    INDEX idx_orders_status_expires (status, payment_expires_at),
    INDEX idx_orders_status_delivered (status, delivered_at),

    CONSTRAINT chk_order_amounts CHECK (
        subtotal >= 0.00 AND product_discount_amount >= 0.00 AND order_voucher_discount >= 0.00
        AND shipping_fee >= 0.00 AND shipping_voucher_discount >= 0.00 AND total_amount >= 0.00
    ),
    CONSTRAINT chk_order_total_formula CHECK (
        total_amount = GREATEST(0.00, subtotal - product_discount_amount - order_voucher_discount)
                     + GREATEST(0.00, shipping_fee - shipping_voucher_discount)
    ),
    CONSTRAINT chk_order_delivery_attempts CHECK (delivery_attempts <= 3),
    CONSTRAINT chk_shipping_voucher_cap CHECK (shipping_voucher_discount <= shipping_fee),
    CONSTRAINT fk_orders_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE order_items (
    item_id                 BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    order_id                BIGINT UNSIGNED NOT NULL,
    product_id              BIGINT UNSIGNED NOT NULL,
    sku_id                  BIGINT UNSIGNED NOT NULL,
    product_name_snapshot   VARCHAR(255) NOT NULL,
    variant_snapshot        JSON NOT NULL,
    image_snapshot          VARCHAR(500) NULL,
    original_price          DECIMAL(15, 2) NOT NULL,
    unit_price              DECIMAL(15, 2) NOT NULL,
    quantity                INT UNSIGNED NOT NULL,
    line_total              DECIMAL(15, 2) GENERATED ALWAYS AS (unit_price * quantity) STORED,
    created_at              DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_order_items_order (order_id),
    CONSTRAINT chk_order_item_vals CHECK (
        original_price >= 0.00 AND unit_price >= 0.00 AND unit_price <= original_price AND quantity > 0
    ),
    CONSTRAINT fk_order_items_order FOREIGN KEY (order_id) REFERENCES orders(order_id) ON DELETE RESTRICT,
    CONSTRAINT fk_order_items_product FOREIGN KEY (product_id) REFERENCES products(product_id) ON DELETE RESTRICT,
    CONSTRAINT fk_order_items_sku FOREIGN KEY (sku_id) REFERENCES product_skus(sku_id) ON DELETE RESTRICT
) ENGINE=InnoDB;

-- ============================================================================
-- 6. GIỮ CHỖ TỒN KHO & SỬ DỤNG VOUCHER
-- ============================================================================

CREATE TABLE inventory_reservations (
    reservation_id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    order_id                BIGINT UNSIGNED NOT NULL,
    sku_id                  BIGINT UNSIGNED NOT NULL,
    quantity                INT UNSIGNED NOT NULL,
    status                  ENUM('LOCKED', 'RELEASED', 'COMMITTED') NOT NULL DEFAULT 'LOCKED',
    expires_at              DATETIME NULL,
    created_at              DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at              DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_res_order_sku (order_id, sku_id),
    INDEX idx_res_status_expires (status, expires_at),
    CONSTRAINT chk_res_qty CHECK (quantity > 0),
    CONSTRAINT fk_res_order FOREIGN KEY (order_id) REFERENCES orders(order_id) ON DELETE RESTRICT,
    CONSTRAINT fk_res_sku FOREIGN KEY (sku_id) REFERENCES product_skus(sku_id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE voucher_usages (
    usage_id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    voucher_id              BIGINT UNSIGNED NOT NULL,
    user_id                 BIGINT UNSIGNED NOT NULL,
    order_id                BIGINT UNSIGNED NOT NULL,
    voucher_scope           ENUM('ORDER', 'SHIPPING') NOT NULL,
    discount_applied        DECIMAL(15, 2) NOT NULL,
    status                  ENUM('RESERVED', 'USED', 'RELEASED') NOT NULL DEFAULT 'RESERVED',
    active_scope            VARCHAR(20) GENERATED ALWAYS AS (
                                CASE
                                    WHEN status IN ('RESERVED', 'USED') THEN CAST(voucher_scope AS CHAR(20))
                                    ELSE NULL
                                END
                            ) STORED,
    created_at              DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at              DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_order_active_voucher_scope (order_id, active_scope),
    INDEX idx_vu_voucher_user_status (voucher_id, user_id, status),
    CONSTRAINT chk_vu_discount CHECK (discount_applied >= 0.00),
    CONSTRAINT fk_vu_voucher FOREIGN KEY (voucher_id) REFERENCES vouchers(voucher_id) ON DELETE RESTRICT,
    CONSTRAINT fk_vu_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE RESTRICT,
    CONSTRAINT fk_vu_order FOREIGN KEY (order_id) REFERENCES orders(order_id) ON DELETE RESTRICT
) ENGINE=InnoDB;

-- ============================================================================
-- 7. GIAO DỊCH THANH TOÁN & NHẬT KÝ TRẠNG THÁI BẤT BIẾN (AUDIT TRAIL)
-- ============================================================================

CREATE TABLE payment_transactions (
    transaction_id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    order_id                BIGINT UNSIGNED NOT NULL,
    provider                VARCHAR(50) NOT NULL,
    merchant_txn_ref        VARCHAR(128) NOT NULL,
    provider_txn_ref        VARCHAR(128) NULL,
    amount                  DECIMAL(15, 2) NOT NULL,
    txn_type                ENUM('CHARGE', 'REFUND') NOT NULL,
    status                  ENUM('PENDING', 'SUCCESS', 'FAILED', 'CONFLICT') NOT NULL DEFAULT 'PENDING',
    raw_webhook_payload     JSON NULL,
    signature_verified      TINYINT(1) NOT NULL DEFAULT 0,
    verified_at             DATETIME NULL,
    created_at              DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at              DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_payment_merchant_ref (merchant_txn_ref),
    UNIQUE KEY uq_payment_provider_ref (provider, provider_txn_ref, txn_type),
    INDEX idx_payment_order (order_id),
    INDEX idx_payment_status_created (status, created_at),
    CONSTRAINT chk_payment_amount CHECK (amount > 0.00),
    CONSTRAINT fk_payment_order FOREIGN KEY (order_id) REFERENCES orders(order_id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE order_status_histories (
    history_id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    order_id                BIGINT UNSIGNED NOT NULL,
    from_status             VARCHAR(30) NULL,
    to_status               VARCHAR(30) NOT NULL,
    actor_type              ENUM('BUYER', 'SYSTEM', 'PAYMENT_GATEWAY', 'SELLER', 'WAREHOUSE', 'CARRIER_3PL') NOT NULL,
    actor_id                VARCHAR(100) NULL,
    reason                  TEXT NULL,
    correlation_id          VARCHAR(100) NULL,
    created_at              DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_history_order_created (order_id, created_at ASC),
    CONSTRAINT fk_history_order FOREIGN KEY (order_id) REFERENCES orders(order_id) ON DELETE RESTRICT
) ENGINE=InnoDB;

-- ============================================================================
-- 8. TRIGGER BẢO VỆ MA TRẬN TRẠNG THÁI & NHẬT KÝ BẤT BIẾN
-- ============================================================================

DELIMITER //

CREATE TRIGGER trg_validate_order_status_transition
BEFORE UPDATE ON orders
FOR EACH ROW
BEGIN
    DECLARE v_valid TINYINT(1) DEFAULT 0;

    IF OLD.status <> NEW.status THEN
        SET v_valid = CASE OLD.status
            WHEN 'PENDING_PAYMENT'      THEN NEW.status IN ('PAID', 'CANCELLED')
            WHEN 'PENDING_CONFIRMATION' THEN NEW.status IN ('PROCESSING', 'CANCELLED')
            WHEN 'PAID'                 THEN NEW.status IN ('PROCESSING', 'CANCELLED')
            WHEN 'PROCESSING'           THEN NEW.status IN ('SHIPPING', 'CANCELLED')
            WHEN 'SHIPPING'             THEN NEW.status IN ('DELIVERED', 'FAILED_DELIVERY', 'CANCELLED')
            WHEN 'DELIVERED'            THEN NEW.status IN ('COMPLETED', 'REFUNDED')
            WHEN 'CANCELLED'            THEN NEW.status IN ('REFUNDED', 'PAID')
            WHEN 'FAILED_DELIVERY'      THEN NEW.status IN ('REFUNDED')
            ELSE 0
        END;

        IF v_valid = 0 THEN
            SIGNAL SQLSTATE '45000'
                SET MESSAGE_TEXT = 'Chuyen trang thai don hang khong hop le theo vong doi quy dinh.';
        END IF;
    END IF;
END //

CREATE TRIGGER trg_audit_no_update
BEFORE UPDATE ON order_status_histories
FOR EACH ROW
BEGIN
    SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Bang order_status_histories la nhat ky bat bien, khong duoc phep UPDATE.';
END //

CREATE TRIGGER trg_audit_no_delete
BEFORE DELETE ON order_status_histories
FOR EACH ROW
BEGIN
    SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Bang order_status_histories la nhat ky bat bien, khong duoc phep DELETE.';
END //

DELIMITER ;
