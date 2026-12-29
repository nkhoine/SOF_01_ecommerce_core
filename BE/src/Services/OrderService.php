<?php
declare(strict_types=1);

namespace App\Services;

use App\Core\Config;
use App\Core\Database;
use App\Repositories\CartRepository;
use App\Repositories\InventoryRepository;
use App\Repositories\OrderItemRepository;
use App\Repositories\OrderRepository;
use App\Repositories\PaymentTransactionRepository;
use App\Repositories\ReservationRepository;
use App\Repositories\StatusHistoryRepository;
use App\Repositories\VoucherRepository;
use App\Support\ErrorCatalog;
use App\Support\Money;
use App\Support\OrderCode;
use PDO;
use PDOException;

final class OrderService
{
    public function __construct(
        private readonly PricingService $pricing = new PricingService(),
        private readonly PricingTokenService $pricingTokens = new PricingTokenService(),
        private readonly OrderRepository $orders = new OrderRepository(),
        private readonly OrderItemRepository $orderItems = new OrderItemRepository(),
        private readonly InventoryRepository $inventory = new InventoryRepository(),
        private readonly ReservationRepository $reservations = new ReservationRepository(),
        private readonly VoucherRepository $vouchers = new VoucherRepository(),
        private readonly CartRepository $carts = new CartRepository(),
        private readonly PaymentTransactionRepository $txns = new PaymentTransactionRepository(),
        private readonly StatusHistoryRepository $histories = new StatusHistoryRepository(),
        private readonly OrderStateMachine $stateMachine = new OrderStateMachine(),
        private readonly PaymentService $payments = new PaymentService(),
        private readonly RefundService $refunds = new RefundService(),
    ) {}

    /**
     * Khởi tạo đơn hàng nguyên tử (BR-01..06, BR-09, EX-01, EX-05, EX-06, TC-01..03, TC-06).
     *
     * @return array{status: int, data: array, replayed: bool}
     */
    public function createOrder(
        int $userId,
        array $payload,
        string $idempotencyKey,
        string $correlationId
    ): array {
        $normalizedItems = PricingService::normalizeItems($payload['items']);
        $address = $payload['shipping_address'];
        $carrierCode = strtoupper((string)$payload['carrier_code']);
        $paymentMethod = strtoupper((string)$payload['payment_method']);
        $orderVoucherCode = !empty($payload['order_voucher_code']) ? (string)$payload['order_voucher_code'] : null;
        $shippingVoucherCode = !empty($payload['shipping_voucher_code']) ? (string)$payload['shipping_voucher_code'] : null;
        $expectedTotal = Money::toInt((string)(int)round((float)$payload['expected_total_amount']));
        $pricingToken = !empty($payload['pricing_token']) ? (string)$payload['pricing_token'] : null;
        $note = isset($payload['note']) ? trim((string)$payload['note']) : null;
        if ($note !== null && $note !== '') {
            $address['note'] = $note;
        }

        // Lớp bảo vệ DB replay nếu Redis không khả dụng
        $existingOrder = $this->orders->findByIdempotencyKey($userId, $idempotencyKey);
        if ($existingOrder !== null) {
            return [
                'status'   => 200,
                'replayed' => true,
                'data'     => $this->buildCreateResponseFromOrder($existingOrder),
            ];
        }

        try {
            $created = Database::transaction(function (PDO $pdo) use (
                $userId, $normalizedItems, $address, $carrierCode, $paymentMethod,
                $orderVoucherCode, $shippingVoucherCode, $expectedTotal, $pricingToken,
                $idempotencyKey, $correlationId
            ): array {
                // 3a. Tính toán lại giá + kiểm tra SKU ACTIVE + voucher (CHƯA ném hết hàng trước khi kiểm giá)
                $calc = $this->pricing->calculate(
                    $userId,
                    $normalizedItems,
                    $address,
                    $carrierCode,
                    $orderVoucherCode,
                    $shippingVoucherCode,
                    $paymentMethod,
                    $pdo,
                    true,
                    false
                );

                $recalculatedTotal = (int)$calc['pricing']['total_amount'];
                $skuMap = $calc['_sku_map'];

                $hasItemPriceMismatch = false;
                foreach ($normalizedItems as $ni) {
                    if ($ni['client_unit_price'] !== null) {
                        $currentSale = Money::toInt((string)$skuMap[$ni['sku_id']]['sale_price']);
                        if ($ni['client_unit_price'] !== $currentSale) {
                            $hasItemPriceMismatch = true;
                            break;
                        }
                    }
                }

                if ($recalculatedTotal !== $expectedTotal || $hasItemPriceMismatch) {
                    $decodedToken = $this->pricingTokens->decode($pricingToken);
                    $diffs = $this->pricing->buildPriceDiffDetails($normalizedItems, $calc, $expectedTotal, $decodedToken);
                    throw ErrorCatalog::priceChanged($diffs);
                }

                // Kiểm tra quy tắc COD (BR-09)
                if ($paymentMethod === 'COD') {
                    if ($calc['_is_cod_blocked']) {
                        throw ErrorCatalog::codAccountBlocked();
                    }
                    if ($recalculatedTotal > $calc['_max_cod_amount']) {
                        throw ErrorCatalog::codLimitExceeded($recalculatedTotal, $calc['_max_cod_amount']);
                    }
                }

                // 3b. Khóa giữ chỗ tồn kho nguyên tử theo sku_id ASC (chống Deadlock & Overselling)
                $outOfStockItems = [];
                foreach ($normalizedItems as $ni) {
                    $skuId = $ni['sku_id'];
                    $qty = $ni['quantity'];
                    if (!$this->inventory->reserveAtomic($pdo, $skuId, $qty)) {
                        $row = $skuMap[$skuId];
                        $avail = max(0, $this->inventory->getAvailableStock($pdo, $skuId));
                        $variant = json_decode((string)$row['variant_attributes'], true) ?: [];
                        $outOfStockItems[] = [
                            'sku_id'        => $skuId,
                            'sku_code'      => (string)$row['sku_code'],
                            'product_name'  => (string)$row['product_name'],
                            'variant_text'  => OrderCode::variantText($variant),
                            'image_url'     => $row['thumbnail_url'],
                            'requested_qty' => $qty,
                            'available_qty' => $avail,
                            'sku_status'    => (string)$row['sku_status'],
                            'reason'        => $avail <= 0 ? 'OUT_OF_STOCK' : 'INSUFFICIENT_STOCK',
                        ];
                    }
                }

                if ($outOfStockItems !== []) {
                    // Ném ApiException sẽ tự động rollback toàn bộ transaction
                    throw ErrorCatalog::outOfStock($outOfStockItems);
                }

                // 3c. Tăng used_count voucher nguyên tử
                foreach ($calc['applied_vouchers'] as $av) {
                    if (!$this->vouchers->incrementUsedAtomic($pdo, (int)$av['voucher_id'])) {
                        throw ErrorCatalog::voucherQuotaExceeded((string)$av['code']);
                    }
                }

                // 3d. Xác định trạng thái đơn
                $isZeroAmountOnline = ($paymentMethod !== 'COD' && $recalculatedTotal === 0);
                $initialStatus = ($paymentMethod === 'COD') ? 'PENDING_CONFIRMATION' : 'PENDING_PAYMENT';
                $holdMinutes = Config::int('PAYMENT_HOLD_MINUTES', 15);
                $expiresAt = ($initialStatus === 'PENDING_PAYMENT' && !$isZeroAmountOnline)
                    ? date('Y-m-d H:i:s', time() + $holdMinutes * 60)
                    : null;

                // 3e. Insert orders (retry nếu đụng order_code)
                $orderId = 0;
                $orderCode = '';
                for ($i = 0; $i < 5; $i++) {
                    $orderCode = OrderCode::generateOrderCode();
                    try {
                        $orderId = $this->orders->create($pdo, [
                            ':order_code'                => $orderCode,
                            ':user_id'                   => $userId,
                            ':status'                    => $initialStatus,
                            ':payment_method'            => $paymentMethod,
                            ':subtotal'                  => Money::toDecimal((int)$calc['pricing']['subtotal']),
                            ':product_discount_amount'   => Money::toDecimal((int)$calc['pricing']['product_discount_amount']),
                            ':order_voucher_discount'    => Money::toDecimal((int)$calc['pricing']['order_voucher_discount']),
                            ':shipping_fee'              => Money::toDecimal((int)$calc['pricing']['shipping_fee']),
                            ':shipping_voucher_discount' => Money::toDecimal((int)$calc['pricing']['shipping_voucher_discount']),
                            ':total_amount'              => Money::toDecimal($recalculatedTotal),
                            ':shipping_address_snapshot' => json_encode($address, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
                            ':idempotency_key'           => $idempotencyKey,
                            ':carrier_code'              => $carrierCode,
                            ':payment_expires_at'        => $expiresAt,
                            ':paid_at'                   => null,
                        ]);
                        break;
                    } catch (PDOException $e) {
                        $msg = $e->getMessage();
                        if ((int)($e->errorInfo[1] ?? 0) === 1062 && str_contains($msg, 'uq_orders_code')) {
                            continue;
                        }
                        throw $e;
                    }
                }

                // Insert order_items (Price Snapshot BR-03)
                $itemRows = [];
                foreach ($normalizedItems as $ni) {
                    $row = $skuMap[$ni['sku_id']];
                    $itemRows[] = [
                        'product_id'            => (int)$row['product_id'],
                        'sku_id'                => (int)$ni['sku_id'],
                        'product_name_snapshot' => (string)$row['product_name'],
                        'variant_snapshot'      => (string)$row['variant_attributes'],
                        'image_snapshot'        => $row['thumbnail_url'],
                        'original_price'        => (string)$row['base_price'],
                        'unit_price'            => (string)$row['sale_price'],
                        'quantity'              => (int)$ni['quantity'],
                    ];
                }
                $this->orderItems->bulkInsert($pdo, $orderId, $itemRows);

                // Insert inventory_reservations
                $this->reservations->bulkInsert($pdo, $orderId, $normalizedItems, $expiresAt);

                // Insert voucher_usages
                $voucherStatus = ($paymentMethod === 'COD' || $isZeroAmountOnline) ? 'USED' : 'RESERVED';
                foreach ($calc['applied_vouchers'] as $av) {
                    $this->vouchers->insertUsage(
                        $pdo,
                        (int)$av['voucher_id'],
                        $userId,
                        $orderId,
                        (string)$av['scope'],
                        (int)$av['discount_applied'],
                        $voucherStatus
                    );
                }

                // Insert Audit Trail khởi tạo
                $this->histories->append(
                    $pdo,
                    $orderId,
                    null,
                    $initialStatus,
                    'BUYER',
                    (string)$userId,
                    'Tạo đơn hàng',
                    $correlationId
                );

                // Đơn Online 0 VNĐ: bỏ qua cổng thanh toán, tự động chuyển PAID
                $finalStatus = $initialStatus;
                $paidAt = null;
                if ($isZeroAmountOnline) {
                    $paidAt = date('Y-m-d H:i:s');
                    $orderStub = ['order_id' => $orderId, 'status' => $initialStatus];
                    $this->stateMachine->transition(
                        $pdo,
                        $orderStub,
                        'PAID',
                        'SYSTEM',
                        'ZERO_AMOUNT',
                        'ZERO_AMOUNT_AUTO_PAID',
                        $correlationId,
                        ['paid_at' => $paidAt]
                    );
                    $finalStatus = 'PAID';
                }

                // 3f. Xóa các SKU đã đặt khỏi giỏ hàng
                $this->carts->deleteByUserAndSkuIds($pdo, $userId, array_column($normalizedItems, 'sku_id'));

                return [
                    'order_id'           => $orderId,
                    'order_code'         => $orderCode,
                    'status'             => $finalStatus,
                    'payment_method'     => $paymentMethod,
                    'total_amount'       => Money::toDecimal($recalculatedTotal),
                    'payment_expires_at' => $expiresAt,
                    'paid_at'            => $paidAt,
                ];
            }, true);
        } catch (PDOException $e) {
            // Replay an toàn nếu 2 luồng đua vào cùng DB key uq_orders_idempotency
            if ((int)($e->errorInfo[1] ?? 0) === 1062 && str_contains($e->getMessage(), 'uq_orders_idempotency')) {
                $existing = $this->orders->findByIdempotencyKey($userId, $idempotencyKey);
                if ($existing !== null) {
                    return [
                        'status'   => 200,
                        'replayed' => true,
                        'data'     => $this->buildCreateResponseFromOrder($existing),
                    ];
                }
            }
            throw $e;
        }

        // Bước 4 (Ngoài transaction tạo đơn): sinh payment_url cho đơn Online > 0đ
        $totalInt = Money::toInt((string)$created['total_amount']);
        $paymentAction = null;
        if ($created['status'] === 'PENDING_PAYMENT' && $totalInt > 0) {
            $pdo = Database::connection();
            $paymentAction = $this->payments->createChargeSession($pdo, $created, $paymentMethod);
        }

        $paymentStatus = ($created['status'] === 'PAID') ? 'PAID' : 'UNPAID';

        return [
            'status'   => 201,
            'replayed' => false,
            'data'     => [
                'order_code'         => (string)$created['order_code'],
                'order_status'       => (string)$created['status'],
                'payment_status'     => $paymentStatus,
                'payment_method'     => (string)$created['payment_method'],
                'total_amount'       => $totalInt,
                'payment_expires_at' => PaymentService::toIso($created['payment_expires_at']),
                'payment_action'     => $paymentAction,
            ],
        ];
    }

    public function listOrders(array $authUser, array $queryParams, int $page, int $pageSize): array
    {
        $role = strtoupper((string)$authUser['role']);
        $filters = [];

        if ($role === 'BUYER') {
            $filters['user_id'] = (int)$authUser['user_id'];
        }
        if (!empty($queryParams['status'])) {
            $filters['statuses'] = array_values(array_filter(array_map('trim', explode(',', strtoupper((string)$queryParams['status'])))));
        }
        if (!empty($queryParams['payment_method'])) {
            $filters['payment_method'] = strtoupper((string)$queryParams['payment_method']);
        }
        if (!empty($queryParams['keyword'])) {
            $filters['keyword'] = trim((string)$queryParams['keyword']);
        }
        if (!empty($queryParams['from_date'])) {
            $filters['from_date'] = trim((string)$queryParams['from_date']);
        }
        if (!empty($queryParams['to_date'])) {
            $filters['to_date'] = trim((string)$queryParams['to_date']);
        }
        if (in_array($role, ['ADMIN', 'WAREHOUSE'], true) && isset($queryParams['has_payment_conflict']) && $queryParams['has_payment_conflict'] !== '') {
            $filters['has_payment_conflict'] = ((string)$queryParams['has_payment_conflict'] === '1' || strtolower((string)$queryParams['has_payment_conflict']) === 'true') ? 1 : 0;
        }

        $res = $this->orders->listWithFilters($filters, $page, $pageSize);
        $orderIds = array_map(static fn(array $o): int => (int)$o['order_id'], $res['items']);
        $txnsByOrder = $this->txns->findByOrderIds($orderIds);

        $items = [];
        foreach ($res['items'] as $o) {
            $oid = (int)$o['order_id'];
            $items[] = [
                'order_code'            => (string)$o['order_code'],
                'order_status'          => (string)$o['status'],
                'payment_status'        => PaymentStatusResolver::resolve($o, $txnsByOrder[$oid] ?? []),
                'payment_method'        => (string)$o['payment_method'],
                'total_amount'          => Money::toInt((string)$o['total_amount']),
                'item_count'            => (int)$o['item_count'],
                'first_thumbnail'       => $o['first_thumbnail'],
                'carrier_code'          => $o['carrier_code'],
                'tracking_code'         => $o['tracking_code'],
                'cancel_request_status' => (string)$o['cancel_request_status'],
                'has_payment_conflict'  => (int)$o['has_payment_conflict'] === 1,
                'created_at'            => PaymentService::toIso($o['created_at']),
            ];
        }

        return [
            'items'      => $items,
            'pagination' => [
                'page'        => $page,
                'page_size'   => $pageSize,
                'total_items' => $res['total'],
                'total_pages' => (int)ceil($res['total'] / max(1, $pageSize)),
            ],
        ];
    }

    public function getOrderDetail(array $authUser, string $orderCode): array
    {
        $order = $this->orders->findByCode($orderCode);
        if ($order === null) {
            throw ErrorCatalog::notFound('Không tìm thấy đơn hàng.');
        }

        $role = strtoupper((string)$authUser['role']);
        if ($role === 'BUYER' && (int)$order['user_id'] !== (int)$authUser['user_id']) {
            throw ErrorCatalog::forbidden('Bạn không có quyền xem đơn hàng của người khác.');
        }

        $orderId = (int)$order['order_id'];
        $itemsRaw = $this->orderItems->findByOrderId($orderId);
        $txnsRaw = $this->txns->findByOrderId($orderId);
        $historiesRaw = $this->histories->findByOrderId($orderId);

        $status = (string)$order['status'];
        $paymentStatus = PaymentStatusResolver::resolve($order, $txnsRaw);
        $addr = json_decode((string)$order['shipping_address_snapshot'], true) ?: [];
        $fullAddress = implode(', ', array_filter([
            $addr['street_address'] ?? null,
            !empty($addr['ward_code']) ? 'Phường/Xã ' . $addr['ward_code'] : null,
            !empty($addr['district_code']) ? 'Quận/Huyện ' . $addr['district_code'] : null,
            !empty($addr['province_code']) ? 'Tỉnh/TP ' . $addr['province_code'] : null,
        ]));

        $items = [];
        foreach ($itemsRaw as $it) {
            $items[] = [
                'item_id'               => (int)$it['item_id'],
                'product_id'            => (int)$it['product_id'],
                'sku_id'                => (int)$it['sku_id'],
                'product_name_snapshot' => (string)$it['product_name_snapshot'],
                'variant_snapshot'      => json_decode((string)$it['variant_snapshot'], true) ?: new \stdClass(),
                'image_snapshot'        => $it['image_snapshot'],
                'original_price'        => Money::toInt((string)$it['original_price']),
                'unit_price'            => Money::toInt((string)$it['unit_price']),
                'quantity'              => (int)$it['quantity'],
                'line_total'            => Money::toInt((string)$it['line_total']),
            ];
        }

        $histories = [];
        foreach ($historiesRaw as $h) {
            $histories[] = [
                'from_status'    => $h['from_status'],
                'to_status'      => (string)$h['to_status'],
                'actor_type'     => (string)$h['actor_type'],
                'actor_id'       => $h['actor_id'],
                'reason'         => $h['reason'],
                'correlation_id' => $h['correlation_id'],
                'created_at'     => PaymentService::toIso($h['created_at']),
            ];
        }

        $transactions = [];
        foreach ($txnsRaw as $t) {
            $transactions[] = [
                'merchant_txn_ref' => (string)$t['merchant_txn_ref'],
                'provider'         => (string)$t['provider'],
                'provider_txn_ref' => $t['provider_txn_ref'],
                'txn_type'         => (string)$t['txn_type'],
                'status'           => (string)$t['status'],
                'amount'           => Money::toInt((string)$t['amount']),
                'verified_at'      => PaymentService::toIso($t['verified_at']),
                'created_at'       => PaymentService::toIso($t['created_at']),
            ];
        }

        $cancelReq = (string)$order['cancel_request_status'];
        $notExpired = $order['payment_expires_at'] === null || strtotime((string)$order['payment_expires_at']) > time();

        $detail = [
            'order_code'            => (string)$order['order_code'],
            'order_status'          => $status,
            'payment_status'        => $paymentStatus,
            'payment_method'        => (string)$order['payment_method'],
            'has_payment_conflict'  => (int)$order['has_payment_conflict'] === 1,
            'cancel_request_status' => $cancelReq,
            'cancel_reason'         => $order['cancel_reason'],
            'permissions' => [
                'can_cancel_directly'  => in_array($status, ['PENDING_PAYMENT', 'PENDING_CONFIRMATION', 'PAID'], true),
                'can_request_cancel'   => in_array($status, ['PROCESSING', 'SHIPPING'], true) && $cancelReq === 'NONE',
                'can_retry_payment'    => $status === 'PENDING_PAYMENT' && $notExpired,
                'can_confirm_received' => $status === 'DELIVERED',
            ],
            'pricing' => [
                'subtotal'                  => Money::toInt((string)$order['subtotal']),
                'product_discount_amount'   => Money::toInt((string)$order['product_discount_amount']),
                'order_voucher_discount'    => Money::toInt((string)$order['order_voucher_discount']),
                'shipping_fee'              => Money::toInt((string)$order['shipping_fee']),
                'shipping_voucher_discount' => Money::toInt((string)$order['shipping_voucher_discount']),
                'total_amount'              => Money::toInt((string)$order['total_amount']),
            ],
            'shipping_address_snapshot' => array_merge($addr, ['full_address' => $fullAddress]),
            'shipping' => [
                'carrier_code'           => $order['carrier_code'],
                'tracking_code'          => $order['tracking_code'],
                'delivery_attempts'      => (int)$order['delivery_attempts'],
                'max_delivery_attempts'  => 3,
                'pod_url'                => $order['pod_url'],
                'returned_to_warehouse_at' => PaymentService::toIso($order['returned_at']),
            ],
            'items'                => $items,
            'payment_transactions' => $transactions,
            'timestamps' => [
                'created_at'         => PaymentService::toIso($order['created_at']),
                'payment_expires_at' => PaymentService::toIso($order['payment_expires_at']),
                'paid_at'            => PaymentService::toIso($order['paid_at']),
                'shipped_at'         => PaymentService::toIso($order['shipped_at']),
                'delivered_at'       => PaymentService::toIso($order['delivered_at']),
                'returned_at'        => PaymentService::toIso($order['returned_at']),
                'completed_at'       => PaymentService::toIso($order['completed_at']),
                'cancelled_at'       => PaymentService::toIso($order['cancelled_at']),
            ],
            'status_histories' => $histories,
        ];

        if ($status === 'FAILED_DELIVERY') {
            $detail['refund_policy_note'] = 'Tiền thanh toán sẽ tự động hoàn về nguồn ban đầu ngay khi kho xác nhận đã nhận lại kiện hàng chuyển hoàn.';
        }

        return $detail;
    }

    /**
     * @return array{status: int, data: array}
     */
    public function cancelOrder(
        int $userId,
        string $orderCode,
        string $reasonCode,
        ?string $reasonDetail,
        string $correlationId
    ): array {
        $reasonText = trim($reasonCode . ($reasonDetail ? ': ' . $reasonDetail : ''));

        return Database::transaction(function (PDO $pdo) use ($userId, $orderCode, $reasonText, $correlationId): array {
            $order = $this->orders->findByCodeForUpdate($pdo, $orderCode);
            if ($order === null) {
                throw ErrorCatalog::notFound('Không tìm thấy đơn hàng.');
            }
            if ((int)$order['user_id'] !== $userId) {
                throw ErrorCatalog::forbidden('Bạn không có quyền hủy đơn hàng này.');
            }

            $orderId = (int)$order['order_id'];
            $status = (string)$order['status'];

            // Nhánh A: Hủy trực tiếp (200 OK)
            if (in_array($status, ['PENDING_PAYMENT', 'PENDING_CONFIRMATION', 'PAID'], true)) {
                $reservations = $this->reservations->findByOrderId($pdo, $orderId, true);
                foreach ($reservations as $res) {
                    if ($res['status'] === 'LOCKED') {
                        $this->inventory->releaseReserved($pdo, (int)$res['sku_id'], (int)$res['quantity']);
                    }
                }
                $this->reservations->updateStatusByOrder($pdo, $orderId, 'RELEASED');
                $releasedVouchers = $this->vouchers->releaseUsagesByOrder($pdo, $orderId);
                $this->txns->markPendingChargesFailed($pdo, $orderId);

                $now = date('Y-m-d H:i:s');
                $order = $this->stateMachine->transition(
                    $pdo,
                    $order,
                    'CANCELLED',
                    'BUYER',
                    (string)$userId,
                    $reasonText !== '' ? $reasonText : 'Khách hàng hủy đơn',
                    $correlationId,
                    ['cancelled_at' => $now, 'cancel_reason' => $reasonText]
                );

                $refund = null;
                $hasOnlineCharge = $this->txns->findSuccessfulCharge($pdo, $orderId);
                if ($hasOnlineCharge !== null && strtoupper((string)$hasOnlineCharge['provider']) !== 'COD') {
                    $refund = $this->refunds->initiateRefund(
                        $pdo,
                        $order,
                        null,
                        "Hoàn tiền do khách hủy đơn ({$reasonText})",
                        'BUYER',
                        (string)$userId,
                        $correlationId
                    );
                }

                return [
                    'status' => 200,
                    'data'   => [
                        'order_code'         => $orderCode,
                        'order_status'       => (string)$order['status'],
                        'cancel_mode'        => 'IMMEDIATE',
                        'inventory_released' => true,
                        'vouchers_released'  => $releasedVouchers !== [],
                        'released_vouchers'  => $releasedVouchers,
                        'refund'             => $refund,
                    ],
                ];
            }

            // Nhánh B: PROCESSING / SHIPPING → gửi yêu cầu chờ Kho phê duyệt (202 Accepted)
            if (in_array($status, ['PROCESSING', 'SHIPPING'], true)) {
                if ($order['cancel_request_status'] === 'PENDING_APPROVAL') {
                    throw ErrorCatalog::cancelNotAllowed('Đơn hàng đã có một yêu cầu hủy đang chờ kho phê duyệt.');
                }

                $this->orders->updateFields($pdo, $orderId, [
                    'cancel_request_status' => 'PENDING_APPROVAL',
                    'cancel_reason'         => $reasonText,
                ]);
                $this->histories->append(
                    $pdo,
                    $orderId,
                    $status,
                    $status,
                    'BUYER',
                    (string)$userId,
                    "Yêu cầu hủy đơn (chờ duyệt): {$reasonText}",
                    $correlationId
                );

                return [
                    'status' => 202,
                    'data'   => [
                        'order_code'            => $orderCode,
                        'order_status'          => $status,
                        'cancel_mode'           => 'PENDING_APPROVAL',
                        'cancel_request_status' => 'PENDING_APPROVAL',
                        'message'               => 'Đơn hàng đang được chuẩn bị/giao vận. Yêu cầu hủy đã chuyển tới bộ phận Kho để phê duyệt.',
                    ],
                ];
            }

            throw ErrorCatalog::invalidStateTransition($status, 'CANCELLED', "Không thể hủy đơn hàng ở trạng thái {$status}.");
        });
    }

    public function confirmReceived(int $userId, string $orderCode, string $correlationId): array
    {
        return Database::transaction(function (PDO $pdo) use ($userId, $orderCode, $correlationId): array {
            $order = $this->orders->findByCodeForUpdate($pdo, $orderCode);
            if ($order === null) {
                throw ErrorCatalog::notFound('Không tìm thấy đơn hàng.');
            }
            if ((int)$order['user_id'] !== $userId) {
                throw ErrorCatalog::forbidden('Bạn không có quyền xác nhận đơn hàng này.');
            }
            if ($order['status'] !== 'DELIVERED') {
                throw ErrorCatalog::invalidStateTransition((string)$order['status'], 'COMPLETED', 'Chỉ có thể xác nhận nhận hàng khi đơn ở trạng thái DELIVERED.');
            }

            $now = date('Y-m-d H:i:s');
            $this->stateMachine->transition(
                $pdo,
                $order,
                'COMPLETED',
                'BUYER',
                (string)$userId,
                'Khách hàng xác nhận đã nhận được hàng',
                $correlationId,
                ['completed_at' => $now]
            );

            return [
                'order_code'          => $orderCode,
                'order_status'        => 'COMPLETED',
                'completed_at'        => PaymentService::toIso($now),
                'can_review_products' => true,
            ];
        });
    }

    private function buildCreateResponseFromOrder(array $order): array
    {
        $txns = $this->txns->findByOrderId((int)$order['order_id']);
        $paymentAction = null;
        if ($order['status'] === 'PENDING_PAYMENT') {
            foreach ($txns as $t) {
                if ($t['txn_type'] === 'CHARGE' && $t['status'] === 'PENDING') {
                    $gw = new \App\Gateways\MockPaymentGateway();
                    $url = $gw->createPaymentUrl(
                        (string)$t['provider'],
                        (string)$t['merchant_txn_ref'],
                        (string)$order['order_code'],
                        Money::toInt((string)$order['total_amount']),
                        Config::get('PAYMENT_RETURN_URL', 'http://localhost:3000/checkout/return')
                    );
                    $paymentAction = [
                        'type'             => 'REDIRECT_URL',
                        'provider'         => (string)$t['provider'],
                        'merchant_txn_ref' => (string)$t['merchant_txn_ref'],
                        'payment_url'      => $url,
                    ];
                    break;
                }
            }
        }

        return [
            'order_code'         => (string)$order['order_code'],
            'order_status'       => (string)$order['status'],
            'payment_status'     => PaymentStatusResolver::resolve($order, $txns),
            'payment_method'     => (string)$order['payment_method'],
            'total_amount'       => Money::toInt((string)$order['total_amount']),
            'payment_expires_at' => PaymentService::toIso($order['payment_expires_at']),
            'payment_action'     => $paymentAction,
        ];
    }
}
