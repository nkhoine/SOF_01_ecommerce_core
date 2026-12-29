<?php
declare(strict_types=1);

/**
 * Bộ kiểm thử tích hợp end-to-end cho BE PHP E-Commerce Core.
 * Yêu cầu:
 *   1. MySQL đang chạy ở DB_HOST:DB_PORT và đã nạp DB_TMDT_MySQL.sql + seed.sql
 *   2. Redis đang chạy ở REDIS_HOST:REDIS_PORT
 *   3. Server PHP đang chạy ở http://127.0.0.1:8080 (`php -S 127.0.0.1:8080 -t BE/public`)
 */

require_once __DIR__ . '/../vendor/autoload.php';

use App\Core\Config;
use App\Core\Database;
use App\Core\RedisClient;
use App\Core\Request;
use Dotenv\Dotenv;

Dotenv::createImmutable(dirname(__DIR__))->safeLoad();
date_default_timezone_set(Config::get('APP_TZ', 'Asia/Ho_Chi_Minh'));

$BASE = rtrim(Config::get('APP_BASE_URL', 'http://127.0.0.1:8080'), '/') . '/api/v1';
$PHP_BIN = PHP_BINARY;
$BE_DIR = dirname(__DIR__);

$passed = 0;
$failed = 0;

function assertTrue(bool $cond, string $name, string $detail = ''): void
{
    global $passed, $failed;
    if ($cond) {
        $passed++;
        echo "[PASS] {$name}\n";
    } else {
        $failed++;
        echo "[FAIL] {$name}" . ($detail !== '' ? " -> {$detail}" : '') . "\n";
    }
}

function httpJson(
    string $method,
    string $url,
    ?array $body = null,
    array $headers = []
): array {
    $ch = curl_init($url);
    $hdrs = ['Accept: application/json'];
    $raw = null;
    if ($body !== null) {
        $raw = json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        $hdrs[] = 'Content-Type: application/json';
    }
    foreach ($headers as $k => $v) {
        $hdrs[] = "{$k}: {$v}";
    }

    curl_setopt_array($ch, [
        CURLOPT_CUSTOMREQUEST  => strtoupper($method),
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_HTTPHEADER     => $hdrs,
        CURLOPT_TIMEOUT        => 15,
    ]);
    if ($raw !== null) {
        curl_setopt($ch, CURLOPT_POSTFIELDS, $raw);
    }

    $resp = curl_exec($ch);
    $status = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $err = curl_error($ch);
    curl_close($ch);

    if ($resp === false) {
        throw new RuntimeException("cURL error for {$method} {$url}: {$err}");
    }

    $decoded = json_decode($resp, true);
    return ['status' => $status, 'body' => is_array($decoded) ? $decoded : ['raw' => $resp]];
}

function signWebhookHeaders(string $secret, string $rawBody): array
{
    $ts = (string)time();
    $sig = 'sha256=' . hash_hmac('sha256', "{$ts}.{$rawBody}", $secret);
    return [
        'X-Timestamp' => $ts,
        'X-Signature' => $sig,
    ];
}

function httpRaw(string $method, string $url, string $rawBody, array $headers = []): array
{
    $ch = curl_init($url);
    $hdrs = ['Content-Type: application/json', 'Accept: application/json'];
    foreach ($headers as $k => $v) {
        $hdrs[] = "{$k}: {$v}";
    }
    curl_setopt_array($ch, [
        CURLOPT_CUSTOMREQUEST  => strtoupper($method),
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_HTTPHEADER     => $hdrs,
        CURLOPT_POSTFIELDS     => $rawBody,
        CURLOPT_TIMEOUT        => 15,
    ]);
    $resp = curl_exec($ch);
    $status = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    $decoded = json_decode((string)$resp, true);
    return ['status' => $status, 'body' => is_array($decoded) ? $decoded : ['raw' => $resp]];
}

function login(string $base, string $email, string $password = 'password'): string
{
    $r = httpJson('POST', "{$base}/auth/login", ['email' => $email, 'password' => $password]);
    if ($r['status'] !== 200 || empty($r['body']['data']['access_token'])) {
        throw new RuntimeException("Login failed for {$email}: " . json_encode($r, JSON_UNESCAPED_UNICODE));
    }
    return (string)$r['body']['data']['access_token'];
}

$defaultAddr = [
    'recipient_name' => 'Nguyễn Văn An',
    'phone'          => '0909123456',
    'province_code'  => '79',
    'district_code'  => '764',
    'ward_code'      => '26881',
    'street_address' => '140 Lê Trọng Tấn, Phường Tây Thạnh',
];

// Xóa rate limit / idempotency Redis trước khi chạy để kết quả ổn định
$redis = RedisClient::client();
if ($redis !== null) {
    foreach (['rl:*', 'idem:*', 'ship_evt:*', 'pay_query:*', 'mock_gw:*'] as $pat) {
        foreach ($redis->keys($pat) as $k) {
            $redis->del([$k]);
        }
    }
}

$pdo = Database::connection();

echo "=== INTEGRATION TESTS: E-COMMERCE CORE BE ===\n";

// 0. Health Check
$r = httpJson('GET', "{$BASE}/health");
assertTrue(
    $r['status'] === 200
    && ($r['body']['data']['db'] ?? '') === 'connected'
    && ($r['body']['data']['redis'] ?? '') === 'connected',
    'Health check (DB + Redis)',
    json_encode($r['body'], JSON_UNESCAPED_UNICODE)
);

// 1. Auth & RBAC
$rBad = httpJson('POST', "{$BASE}/auth/login", ['email' => 'an.buyer@test.vn', 'password' => 'wrong']);
assertTrue($rBad['status'] === 401 && ($rBad['body']['error']['code'] ?? '') === 'ERR_UNAUTHORIZED', 'Auth: sai mật khẩu -> 401');

$rInactive = httpJson('POST', "{$BASE}/auth/login", ['email' => 'inactive.buyer@test.vn', 'password' => 'password']);
assertTrue($rInactive['status'] === 401, 'Auth: tài khoản tạm khóa -> 401');

$rNoTok = httpJson('GET', "{$BASE}/auth/me");
assertTrue($rNoTok['status'] === 401, 'Auth: không gửi token -> 401');

$buyerToken = login($BASE, 'an.buyer@test.vn');
$buyer2Token = login($BASE, 'binh.buyer@test.vn');
$whToken = login($BASE, 'kho1.wms@test.vn');
$adminToken = login($BASE, 'admin@test.vn');
$codBlockedToken = login($BASE, 'bomhang1.buyer@test.vn');

$authBuyer = ['Authorization' => "Bearer {$buyerToken}"];
$authBuyer2 = ['Authorization' => "Bearer {$buyer2Token}"];
$authWh = ['Authorization' => "Bearer {$whToken}"];
$authAdmin = ['Authorization' => "Bearer {$adminToken}"];
$authCodBlocked = ['Authorization' => "Bearer {$codBlockedToken}"];

$rMe = httpJson('GET', "{$BASE}/auth/me", null, $authBuyer);
assertTrue($rMe['status'] === 200 && ($rMe['body']['data']['email'] ?? '') === 'an.buyer@test.vn', 'Auth: GET /auth/me -> 200');

$rRbac = httpJson('GET', "{$BASE}/wms/orders", null, $authBuyer);
assertTrue($rRbac['status'] === 403 && ($rRbac['body']['error']['code'] ?? '') === 'ERR_FORBIDDEN', 'RBAC: BUYER gọi /wms/orders -> 403');

$rMethod = httpJson('DELETE', "{$BASE}/health");
assertTrue($rMethod['status'] === 405 && ($rMethod['body']['error']['code'] ?? '') === 'ERR_METHOD_NOT_ALLOWED', 'Router: sai method -> 405');

// 2. Catalog
$rProd = httpJson('GET', "{$BASE}/products?page=1&page_size=5");
assertTrue($rProd['status'] === 200 && count($rProd['body']['data']['items'] ?? []) === 5, 'Catalog: GET /products phân trang');

$rProdDetail = httpJson('GET', "{$BASE}/products/ao-thun-cotton-basic");
assertTrue($rProdDetail['status'] === 200 && count($rProdDetail['body']['data']['skus'] ?? []) >= 1, 'Catalog: GET /products/{slug}');

// 3. Cart CRUD & Validate
$rCart = httpJson('GET', "{$BASE}/cart", null, $authBuyer);
assertTrue($rCart['status'] === 200 && isset($rCart['body']['data']['items']), 'Cart: GET /cart');

$rAddCart = httpJson('POST', "{$BASE}/cart/items", ['sku_id' => 1044, 'quantity' => 1], $authBuyer);
assertTrue($rAddCart['status'] === 201 && !empty($rAddCart['body']['data']['cart_item_id']), 'Cart: POST /cart/items -> 201');
$newCartItemId = (int)($rAddCart['body']['data']['cart_item_id'] ?? 0);

$rPatchCart = httpJson('PATCH', "{$BASE}/cart/items/{$newCartItemId}", ['quantity' => 2], $authBuyer);
assertTrue($rPatchCart['status'] === 200 && (int)($rPatchCart['body']['data']['quantity'] ?? 0) === 2, 'Cart: PATCH /cart/items/{id}');

$rDelCart = httpJson('DELETE', "{$BASE}/cart/items/{$newCartItemId}", null, $authBuyer);
assertTrue($rDelCart['status'] === 200, 'Cart: DELETE /cart/items/{id}');

$rValFail = httpJson('POST', "{$BASE}/checkout/validate", [
    'items' => [['sku_id' => 2088, 'quantity' => 1, 'client_unit_price' => 120000]],
], $authBuyer);
assertTrue(
    $rValFail['status'] === 409 && ($rValFail['body']['error']['code'] ?? '') === 'ERR_INV_OUT_OF_STOCK',
    'Validate: SKU hết hàng (2088) -> 409 EX-01'
);

$rValHidden = httpJson('POST', "{$BASE}/checkout/validate", [
    'items' => [['sku_id' => 5001, 'quantity' => 1, 'client_unit_price' => 790000]],
], $authBuyer);
assertTrue(
    $rValHidden['status'] === 409 && ($rValHidden['body']['error']['code'] ?? '') === 'ERR_SKU_UNAVAILABLE',
    'Validate: SKU ẩn (5001) -> 409 ERR_SKU_UNAVAILABLE'
);

// 4. Vouchers available & TC-05
$rVouchers = httpJson('GET', "{$BASE}/vouchers/available?order_merchandise_amount=150000&sku_ids=1042", null, $authBuyer);
assertTrue($rVouchers['status'] === 200 && isset($rVouchers['body']['data']['order_vouchers']), 'Voucher: GET /vouchers/available');

$rTc05 = httpJson('POST', "{$BASE}/checkout/preview", [
    'items'              => [['sku_id' => 2090, 'quantity' => 1]], // 135.000đ < 200.000đ của GIAM50K
    'shipping_address'   => $defaultAddr,
    'carrier_code'       => 'GHN',
    'order_voucher_code' => 'GIAM50K',
    'payment_method'     => 'VNPAY',
], $authBuyer);
assertTrue(
    $rTc05['status'] === 422
    && ($rTc05['body']['error']['code'] ?? '') === 'ERR_VOUCHER_MIN_ORDER_NOT_MET'
    && (int)($rTc05['body']['error']['details']['shortfall_amount'] ?? 0) === 65000,
    'TC-05: Voucher chưa đủ min_order_value -> 422 + shortfall_amount=65000',
    json_encode($rTc05['body'], JSON_UNESCAPED_UNICODE)
);

// 5. TC-01: Đặt hàng Online + Mock Pay + Webhook -> PAID
$invBefore = (int)$pdo->query('SELECT available_stock FROM inventory WHERE sku_id = 1042')->fetchColumn();
$voucherBefore = (int)$pdo->query("SELECT used_count FROM vouchers WHERE code = 'GIAM50K'")->fetchColumn();

$prev = httpJson('POST', "{$BASE}/checkout/preview", [
    'items'                 => [['sku_id' => 1042, 'quantity' => 2]], // 2 * 199k = 398k
    'shipping_address'      => $defaultAddr,
    'carrier_code'          => 'GHN',
    'order_voucher_code'    => 'GIAM50K',
    'shipping_voucher_code' => 'FREESHIP30K',
    'payment_method'        => 'VNPAY',
], $authBuyer);
assertTrue($prev['status'] === 200 && ($prev['body']['data']['pricing']['total_amount'] ?? 0) === 348000, 'Preview: tổng tiền đúng 348000 (trần freeship=25000)', json_encode($prev['body'], JSON_UNESCAPED_UNICODE));

$tc01Key = Request::uuidV4();
$tc01Payload = [
    'items'                 => [['sku_id' => 1042, 'quantity' => 2, 'client_unit_price' => 199000]],
    'shipping_address'      => $defaultAddr,
    'carrier_code'          => 'GHN',
    'payment_method'        => 'VNPAY',
    'order_voucher_code'    => 'GIAM50K',
    'shipping_voucher_code' => 'FREESHIP30K',
    'expected_total_amount' => 348000,
    'pricing_token'         => $prev['body']['data']['pricing_token'],
];
$rTc01 = httpJson('POST', "{$BASE}/orders", $tc01Payload, array_merge($authBuyer, ['Idempotency-Key' => $tc01Key]));
assertTrue(
    $rTc01['status'] === 201
    && ($rTc01['body']['data']['order_status'] ?? '') === 'PENDING_PAYMENT'
    && !empty($rTc01['body']['data']['payment_action']['payment_url']),
    'TC-01: tạo đơn Online -> 201 PENDING_PAYMENT + payment_url',
    json_encode($rTc01['body'], JSON_UNESCAPED_UNICODE)
);
$tc01Code = (string)($rTc01['body']['data']['order_code'] ?? '');
$tc01TxnRef = (string)($rTc01['body']['data']['payment_action']['merchant_txn_ref'] ?? '');

// TC-06: Gửi lặp cùng Idempotency-Key -> 200 replayed
$rTc06 = httpJson('POST', "{$BASE}/orders", $tc01Payload, array_merge($authBuyer, ['Idempotency-Key' => $tc01Key]));
assertTrue(
    $rTc06['status'] === 200
    && ($rTc06['body']['meta']['idempotency_replayed'] ?? false) === true
    && ($rTc06['body']['data']['order_code'] ?? '') === $tc01Code,
    'TC-06: lặp cùng Idempotency-Key -> 200 idempotency_replayed=true'
);

// TC-06b: Đổi payload cùng Idempotency-Key -> 400 ERR_IDEMPOTENCY_KEY_REUSED
$tc01BadReuse = $tc01Payload;
$tc01BadReuse['note'] = 'Payload khac';
$rTc06b = httpJson('POST', "{$BASE}/orders", $tc01BadReuse, array_merge($authBuyer, ['Idempotency-Key' => $tc01Key]));
assertTrue(
    $rTc06b['status'] === 400 && ($rTc06b['body']['error']['code'] ?? '') === 'ERR_IDEMPOTENCY_KEY_REUSED',
    'TC-06b: dùng lại key cho payload khác -> 400 ERR_IDEMPOTENCY_KEY_REUSED'
);

// BUYER khác không xem được đơn của an.buyer -> 403
$rCross = httpJson('GET', "{$BASE}/orders/{$tc01Code}", null, $authBuyer2);
assertTrue($rCross['status'] === 403, 'RBAC: BUYER khác xem đơn -> 403');

// Webhook sai chữ ký -> 401
$badSigRaw = json_encode(['order_code' => $tc01Code, 'status' => 'SUCCESS', 'amount' => 348000]);
$rBadSig = httpRaw('POST', "{$BASE}/webhooks/payments/vnpay", $badSigRaw, ['X-Timestamp' => (string)time(), 'X-Signature' => 'sha256=deadbeef']);
assertTrue($rBadSig['status'] === 401 && ($rBadSig['body']['error']['code'] ?? '') === 'ERR_WEBHOOK_INVALID_SIGNATURE', 'Webhook: sai chữ ký -> 401');

// TC-07: Gửi webhook thanh toán hợp lệ 3 lần liên tiếp
$whPayload = [
    'provider'         => 'VNPAY',
    'merchant_txn_ref' => $tc01TxnRef,
    'provider_txn_ref' => 'VNP-TC01-' . time(),
    'order_code'       => $tc01Code,
    'amount'           => 348000,
    'txn_type'         => 'CHARGE',
    'status'           => 'SUCCESS',
];
$whRaw = json_encode($whPayload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
$wh1 = httpRaw('POST', "{$BASE}/webhooks/payments/vnpay", $whRaw, signWebhookHeaders(Config::webhookSecret('VNPAY'), $whRaw));
$wh2 = httpRaw('POST', "{$BASE}/webhooks/payments/vnpay", $whRaw, signWebhookHeaders(Config::webhookSecret('VNPAY'), $whRaw));
$wh3 = httpRaw('POST', "{$BASE}/webhooks/payments/vnpay", $whRaw, signWebhookHeaders(Config::webhookSecret('VNPAY'), $whRaw));

$invAfter = (int)$pdo->query('SELECT available_stock FROM inventory WHERE sku_id = 1042')->fetchColumn();
$voucherAfter = (int)$pdo->query("SELECT used_count FROM vouchers WHERE code = 'GIAM50K'")->fetchColumn();
$txnSuccessCount = (int)$pdo->query("SELECT COUNT(*) FROM payment_transactions WHERE merchant_txn_ref = '{$tc01TxnRef}' AND status = 'SUCCESS'")->fetchColumn();

assertTrue(
    $wh1['status'] === 200 && ($wh1['body']['data']['order_status'] ?? '') === 'PAID'
    && $invAfter === $invBefore - 2
    && $voucherAfter === $voucherBefore + 1,
    'TC-01: Webhook PAID -> giảm tồn khả dụng 2, tăng voucher used_count 1'
);
assertTrue(
    $wh2['status'] === 200 && ($wh2['body']['data']['idempotent_hit'] ?? false) === true
    && $wh3['status'] === 200 && ($wh3['body']['data']['idempotent_hit'] ?? false) === true
    && $txnSuccessCount === 1,
    'TC-07: Webhook gửi 3 lần -> idempotent_hit=true, đúng 1 txn SUCCESS'
);

// 6. TC-08: Hủy đơn PAID -> CANCELLED + nhả kho + REFUND_PENDING
$rCancel = httpJson('POST', "{$BASE}/orders/{$tc01Code}/cancel", [
    'reason_code'   => 'CHANGE_MIND',
    'reason_detail' => 'Đổi size',
], array_merge($authBuyer, ['Idempotency-Key' => Request::uuidV4()]));
$invRestored = (int)$pdo->query('SELECT available_stock FROM inventory WHERE sku_id = 1042')->fetchColumn();
assertTrue(
    $rCancel['status'] === 200
    && ($rCancel['body']['data']['order_status'] ?? '') === 'CANCELLED'
    && ($rCancel['body']['data']['refund']['status'] ?? '') === 'REFUND_PENDING'
    && $invRestored === $invBefore,
    'TC-08: Hủy đơn PAID -> CANCELLED + REFUND_PENDING + hoàn tồn kho',
    json_encode($rCancel['body'], JSON_UNESCAPED_UNICODE)
);

// 7. TC-02: Đặt hàng COD -> PENDING_CONFIRMATION, payment_action=null
$codPrev = httpJson('POST', "{$BASE}/checkout/preview", [
    'items'            => [['sku_id' => 1043, 'quantity' => 1]],
    'shipping_address' => $defaultAddr,
    'carrier_code'     => 'GHTK',
    'payment_method'   => 'COD',
], $authBuyer);
$codTotal = (int)$codPrev['body']['data']['pricing']['total_amount'];
$rCod = httpJson('POST', "{$BASE}/orders", [
    'items'                 => [['sku_id' => 1043, 'quantity' => 1, 'client_unit_price' => 199000]],
    'shipping_address'      => $defaultAddr,
    'carrier_code'          => 'GHTK',
    'payment_method'        => 'COD',
    'expected_total_amount' => $codTotal,
], array_merge($authBuyer, ['Idempotency-Key' => Request::uuidV4()]));
assertTrue(
    $rCod['status'] === 201
    && ($rCod['body']['data']['order_status'] ?? '') === 'PENDING_CONFIRMATION'
    && $rCod['body']['data']['payment_action'] === null,
    'TC-02: Đặt hàng COD -> 201 PENDING_CONFIRMATION, payment_action=null'
);
$codOrderCode = (string)($rCod['body']['data']['order_code'] ?? '');

// BR-09: Tài khoản bị khóa COD -> 403 ERR_COD_ACCOUNT_BLOCKED
$rCodBlk = httpJson('POST', "{$BASE}/orders", [
    'items'                 => [['sku_id' => 1043, 'quantity' => 1, 'client_unit_price' => 199000]],
    'shipping_address'      => $defaultAddr,
    'carrier_code'          => 'GHTK',
    'payment_method'        => 'COD',
    'expected_total_amount' => $codTotal,
], array_merge($authCodBlocked, ['Idempotency-Key' => Request::uuidV4()]));
assertTrue(
    $rCodBlk['status'] === 403 && ($rCodBlk['body']['error']['code'] ?? '') === 'ERR_COD_ACCOUNT_BLOCKED',
    'BR-09: Tài khoản khóa COD -> 403 ERR_COD_ACCOUNT_BLOCKED'
);

// 8. Đơn 0 VNĐ -> auto PAID
$zPrev = httpJson('POST', "{$BASE}/checkout/preview", [
    'items'                 => [['sku_id' => 1043, 'quantity' => 1]],
    'shipping_address'      => $defaultAddr,
    'carrier_code'          => 'GHTK',
    'order_voucher_code'    => 'GIAM500KZERO',
    'shipping_voucher_code' => 'FREESHIP30K',
    'payment_method'        => 'VNPAY',
], $authBuyer2);
$rZero = httpJson('POST', "{$BASE}/orders", [
    'items'                 => [['sku_id' => 1043, 'quantity' => 1, 'client_unit_price' => 199000]],
    'shipping_address'      => $defaultAddr,
    'carrier_code'          => 'GHTK',
    'order_voucher_code'    => 'GIAM500KZERO',
    'shipping_voucher_code' => 'FREESHIP30K',
    'payment_method'        => 'VNPAY',
    'expected_total_amount' => 0,
], array_merge($authBuyer2, ['Idempotency-Key' => Request::uuidV4()]));
assertTrue(
    $rZero['status'] === 201
    && ($rZero['body']['data']['order_status'] ?? '') === 'PAID'
    && ($rZero['body']['data']['payment_status'] ?? '') === 'PAID'
    && $rZero['body']['data']['payment_action'] === null,
    'Đơn 0 VNĐ: bỏ qua Payment Gateway, auto PAID',
    json_encode($rZero['body'], JSON_UNESCAPED_UNICODE)
);

// 9. EX-05: Đổi giá giữa preview và tạo đơn -> 409 ERR_ORD_PRICE_CHANGED
$rEx05 = httpJson('POST', "{$BASE}/orders", [
    'items'                 => [['sku_id' => 1043, 'quantity' => 1, 'client_unit_price' => 150000]],
    'shipping_address'      => $defaultAddr,
    'carrier_code'          => 'GHTK',
    'payment_method'        => 'VNPAY',
    'expected_total_amount' => 172000,
    'pricing_token'         => $codPrev['body']['data']['pricing_token'],
], array_merge($authBuyer, ['Idempotency-Key' => Request::uuidV4()]));
assertTrue(
    $rEx05['status'] === 409
    && ($rEx05['body']['error']['code'] ?? '') === 'ERR_ORD_PRICE_CHANGED'
    && !empty($rEx05['body']['error']['details']['price_diffs'])
    && !empty($rEx05['body']['error']['details']['new_pricing_token']),
    'EX-05: lệch giá -> 409 ERR_ORD_PRICE_CHANGED + price_diffs + new_pricing_token'
);

// 10. TC-04: Timeout job EX-02
$tPrev = httpJson('POST', "{$BASE}/checkout/preview", [
    'items'              => [['sku_id' => 4101, 'quantity' => 1]],
    'shipping_address'   => $defaultAddr,
    'carrier_code'       => 'GHN',
    'order_voucher_code' => 'GIAM50K',
    'payment_method'     => 'MOMO',
], $authBuyer);
$rT = httpJson('POST', "{$BASE}/orders", [
    'items'                 => [['sku_id' => 4101, 'quantity' => 1, 'client_unit_price' => 350000]],
    'shipping_address'      => $defaultAddr,
    'carrier_code'          => 'GHN',
    'order_voucher_code'    => 'GIAM50K',
    'payment_method'        => 'MOMO',
    'expected_total_amount' => (int)$tPrev['body']['data']['pricing']['total_amount'],
], array_merge($authBuyer, ['Idempotency-Key' => Request::uuidV4()]));
$tCode = (string)$rT['body']['data']['order_code'];
$tTxnRef = (string)$rT['body']['data']['payment_action']['merchant_txn_ref'];
$tAmount = (int)$rT['body']['data']['total_amount'];
$inv4101Before = (int)$pdo->query('SELECT available_stock FROM inventory WHERE sku_id = 4101')->fetchColumn();

$pdo->exec("UPDATE orders SET payment_expires_at = NOW() - INTERVAL 5 MINUTE WHERE order_code = '{$tCode}'");
$jobOut = shell_exec('"' . $PHP_BIN . '" "' . $BE_DIR . '/bin/expire_pending_payments.php"');
$tStatusAfter = (string)$pdo->query("SELECT status FROM orders WHERE order_code = '{$tCode}'")->fetchColumn();
$tResStatus = (string)$pdo->query("SELECT r.status FROM inventory_reservations r JOIN orders o ON o.order_id = r.order_id WHERE o.order_code = '{$tCode}' LIMIT 1")->fetchColumn();
$inv4101After = (int)$pdo->query('SELECT available_stock FROM inventory WHERE sku_id = 4101')->fetchColumn();
assertTrue(
    $tStatusAfter === 'CANCELLED' && $tResStatus === 'RELEASED' && $inv4101After >= $inv4101Before + 1,
    'TC-04: Job hết hạn 15p -> CANCELLED + reservation RELEASED + hoàn tồn kho',
    "status={$tStatusAfter}, res={$tResStatus}, inv={$inv4101Before}->{$inv4101After}, out={$jobOut}"
);

// 11. EX-04 (nhánh còn hàng -> ORDER_RESTORED)
$latePayload = [
    'provider'         => 'MOMO',
    'merchant_txn_ref' => $tTxnRef,
    'provider_txn_ref' => 'MOMO-LATE-OK-' . time(),
    'order_code'       => $tCode,
    'amount'           => $tAmount,
    'txn_type'         => 'CHARGE',
    'status'           => 'SUCCESS',
];
$lateRaw = json_encode($latePayload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
$rEx04a = httpRaw('POST', "{$BASE}/webhooks/payments/momo", $lateRaw, signWebhookHeaders(Config::webhookSecret('MOMO'), $lateRaw));
assertTrue(
    $rEx04a['status'] === 200
    && ($rEx04a['body']['data']['resolution'] ?? '') === 'ORDER_RESTORED'
    && ($rEx04a['body']['data']['order_status'] ?? '') === 'PAID',
    'EX-04a: Webhook đến trễ còn hàng -> ORDER_RESTORED (PAID)',
    json_encode($rEx04a['body'], JSON_UNESCAPED_UNICODE)
);

// 12. EX-04 (nhánh hết hàng -> AUTO_REFUND_INITIATED)
$o4402Prev = httpJson('POST', "{$BASE}/checkout/preview", [
    'items'            => [['sku_id' => 4402, 'quantity' => 1]],
    'shipping_address' => $defaultAddr,
    'carrier_code'     => 'GHN',
    'payment_method'   => 'VNPAY',
], $authBuyer);
$r4402 = httpJson('POST', "{$BASE}/orders", [
    'items'                 => [['sku_id' => 4402, 'quantity' => 1, 'client_unit_price' => 990000]],
    'shipping_address'      => $defaultAddr,
    'carrier_code'          => 'GHN',
    'payment_method'        => 'VNPAY',
    'expected_total_amount' => (int)$o4402Prev['body']['data']['pricing']['total_amount'],
], array_merge($authBuyer, ['Idempotency-Key' => Request::uuidV4()]));
$c4402 = (string)$r4402['body']['data']['order_code'];
$tx4402 = (string)$r4402['body']['data']['payment_action']['merchant_txn_ref'];
$amt4402 = (int)$r4402['body']['data']['total_amount'];

// Hủy đơn rồi set on_hand = 0 để giả lập người khác mua mất hàng cuối
$pdo->exec("UPDATE orders SET payment_expires_at = NOW() - INTERVAL 2 MINUTE WHERE order_code = '{$c4402}'");
shell_exec('"' . $PHP_BIN . '" "' . $BE_DIR . '/bin/expire_pending_payments.php"');
$pdo->exec('UPDATE inventory SET on_hand = 0, reserved = 0 WHERE sku_id = 4402');

$lateOos = [
    'provider'         => 'VNPAY',
    'merchant_txn_ref' => $tx4402,
    'provider_txn_ref' => 'VNP-LATE-OOS-' . time(),
    'order_code'       => $c4402,
    'amount'           => $amt4402,
    'txn_type'         => 'CHARGE',
    'status'           => 'SUCCESS',
];
$lateOosRaw = json_encode($lateOos, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
$rEx04b = httpRaw('POST', "{$BASE}/webhooks/payments/vnpay", $lateOosRaw, signWebhookHeaders(Config::webhookSecret('VNPAY'), $lateOosRaw));
assertTrue(
    $rEx04b['status'] === 200
    && ($rEx04b['body']['data']['resolution'] ?? '') === 'AUTO_REFUND_INITIATED'
    && ($rEx04b['body']['data']['refund']['status'] ?? '') === 'REFUND_PENDING',
    'EX-04b: Webhook đến trễ hết hàng -> AUTO_REFUND_INITIATED',
    json_encode($rEx04b['body'], JSON_UNESCAPED_UNICODE)
);

// 13. TC-03: 10 request song song (curl_multi) mua SKU 2089 còn đúng 1
$p2089 = httpJson('POST', "{$BASE}/checkout/preview", [
    'items'            => [['sku_id' => 2089, 'quantity' => 1]],
    'shipping_address' => $defaultAddr,
    'carrier_code'     => 'GHN',
    'payment_method'   => 'COD',
], $authBuyer);
$tot2089 = (int)$p2089['body']['data']['pricing']['total_amount'];

$mh = curl_multi_init();
$handles = [];
for ($i = 0; $i < 10; $i++) {
    $ch = curl_init("{$BASE}/orders");
    $body = json_encode([
        'items'                 => [['sku_id' => 2089, 'quantity' => 1, 'client_unit_price' => 120000]],
        'shipping_address'      => $defaultAddr,
        'carrier_code'          => 'GHN',
        'payment_method'        => 'COD',
        'expected_total_amount' => $tot2089,
    ]);
    curl_setopt_array($ch, [
        CURLOPT_POST           => true,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_POSTFIELDS     => $body,
        CURLOPT_HTTPHEADER     => [
            'Content-Type: application/json',
            "Authorization: Bearer {$buyerToken}",
            'Idempotency-Key: ' . Request::uuidV4(),
        ],
    ]);
    curl_multi_add_handle($mh, $ch);
    $handles[] = $ch;
}
do {
    $mrc = curl_multi_exec($mh, $active);
    if ($active) {
        curl_multi_select($mh, 0.2);
    }
} while ($active && $mrc === CURLM_OK);

$okCount = 0;
$oosCount = 0;
foreach ($handles as $ch) {
    $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $b = json_decode((string)curl_multi_getcontent($ch), true);
    if ($code === 201) {
        $okCount++;
    } elseif ($code === 409 && ($b['error']['code'] ?? '') === 'ERR_INV_OUT_OF_STOCK') {
        $oosCount++;
    }
    curl_multi_remove_handle($mh, $ch);
    curl_close($ch);
}
curl_multi_close($mh);
$inv2089 = $pdo->query('SELECT on_hand, reserved FROM inventory WHERE sku_id = 2089')->fetch();
assertTrue(
    $okCount === 1 && $oosCount === 9 && (int)$inv2089['reserved'] <= (int)$inv2089['on_hand'],
    'TC-03: 10 request song song mua SKU còn 1 -> 1 thành công, 9 hết hàng, không oversell',
    "ok={$okCount}, oos={$oosCount}, inv=" . json_encode($inv2089)
);

// 14. EX-07: WMS confirm -> 3PL PICKED_UP -> 3x DELIVERY_FAILED -> confirm-return-stock INTACT
$onHand1043Before = (int)$pdo->query('SELECT on_hand FROM inventory WHERE sku_id = 1043')->fetchColumn();
$res1043Before = (int)$pdo->query('SELECT reserved FROM inventory WHERE sku_id = 1043')->fetchColumn();

$rWmsConfirm = httpJson('POST', "{$BASE}/wms/orders/{$codOrderCode}/confirm", [
    'warehouse_id'         => 'WH-HCM-01',
    'pickup_shift'         => 'AFTERNOON',
    'package_weight_grams' => 300,
], array_merge($authWh, ['Idempotency-Key' => Request::uuidV4()]));
$tracking = (string)($rWmsConfirm['body']['data']['tracking_code'] ?? '');
assertTrue(
    $rWmsConfirm['status'] === 200 && ($rWmsConfirm['body']['data']['order_status'] ?? '') === 'PROCESSING' && $tracking !== '',
    'WMS: confirm đơn COD -> PROCESSING + tracking_code'
);

$shipSecret = Config::webhookSecret('GHTK');
$sendShip = static function (string $evtId, string $evtType) use ($BASE, $shipSecret, $codOrderCode, $tracking): array {
    $raw = json_encode([
        'carrier_code'   => 'GHTK',
        'tracking_code'  => $tracking,
        'order_code'     => $codOrderCode,
        'event_id'       => $evtId,
        'event_type'     => $evtType,
        'failure_reason' => 'Không liên lạc được',
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    return httpRaw('POST', "{$BASE}/webhooks/shipping/ghtk", $raw, signWebhookHeaders($shipSecret, $raw));
};

$sendShip('EVT-PICK-' . time(), 'PICKED_UP');
$sendShip('EVT-F1-' . time(), 'DELIVERY_FAILED');
$sendShip('EVT-F2-' . time(), 'DELIVERY_FAILED');
$rFail3 = $sendShip('EVT-F3-' . time(), 'DELIVERY_FAILED');
assertTrue(
    $rFail3['status'] === 200 && ($rFail3['body']['data']['order_status'] ?? '') === 'FAILED_DELIVERY',
    'EX-07: 3 lần DELIVERY_FAILED -> FAILED_DELIVERY'
);

$rRet = httpJson('POST', "{$BASE}/wms/orders/{$codOrderCode}/confirm-return-stock", [
    'condition' => 'INTACT',
    'note'      => 'Nguyên niêm phong',
], array_merge($authWh, ['Idempotency-Key' => Request::uuidV4()]));

$onHand1043After = (int)$pdo->query('SELECT on_hand FROM inventory WHERE sku_id = 1043')->fetchColumn();
$res1043After = (int)$pdo->query('SELECT reserved FROM inventory WHERE sku_id = 1043')->fetchColumn();
assertTrue(
    $rRet['status'] === 200
    && ($rRet['body']['data']['inventory_action'] ?? '') === 'RELEASED_RESERVED_ONLY'
    && $onHand1043After === $onHand1043Before
    && $res1043After === $res1043Before - 1,
    'EX-07: confirm-return-stock INTACT -> chỉ giảm reserved, giữ nguyên on_hand',
    "on_hand {$onHand1043Before}->{$onHand1043After}, reserved {$res1043Before}->{$res1043After}"
);

// 15. Dev Mock Gateway + Admin Refund test (nếu APP_ENV=local)
$rAdminWms = httpJson('GET', "{$BASE}/wms/orders?page=1&page_size=5", null, $authAdmin);
assertTrue($rAdminWms['status'] === 200 && isset($rAdminWms['body']['data']['items']), 'WMS: ADMIN xem danh sách đơn kho -> 200');

echo "\n=== SUMMARY: {$passed} PASSED, {$failed} FAILED ===\n";
exit($failed > 0 ? 1 : 0);
