<?php
declare(strict_types=1);

namespace App\Services;

use App\Core\Config;
use App\Core\Database;
use App\Core\RedisClient;
use App\Gateways\CarrierGatewayInterface;
use App\Gateways\MockCarrierGateway;
use App\Repositories\InventoryRepository;
use App\Repositories\OrderRepository;
use App\Repositories\PaymentTransactionRepository;
use App\Repositories\ReservationRepository;
use App\Repositories\StatusHistoryRepository;
use App\Repositories\UserRepository;
use App\Repositories\VoucherRepository;
use App\Support\ErrorCatalog;
use App\Support\Money;
use App\Support\OrderCode;
use PDO;
use Throwable;

final class FulfillmentService
{
    public function __construct(
        private readonly OrderRepository $orders = new OrderRepository(),
        private readonly InventoryRepository $inventory = new InventoryRepository(),
        private readonly ReservationRepository $reservations = new ReservationRepository(),
        private readonly VoucherRepository $vouchers = new VoucherRepository(),
        private readonly PaymentTransactionRepository $txns = new PaymentTransactionRepository(),
        private readonly StatusHistoryRepository $histories = new StatusHistoryRepository(),
        private readonly UserRepository $users = new UserRepository(),
        private readonly OrderStateMachine $stateMachine = new OrderStateMachine(),
        private readonly RefundService $refunds = new RefundService(),
        private readonly CarrierGatewayInterface $carrier = new MockCarrierGateway(),
    ) {}

    public function listWmsOrders(array $queryParams, int $page, int $pageSize): array
    {
        $filters = [];
        if (!empty($queryParams['status'])) {
            $filters['statuses'] = array_values(array_filter(array_map('trim', explode(',', strtoupper((string)$queryParams['status'])))));
        }
        if (!empty($queryParams['cancel_request_status'])) {
            $filters['cancel_request_status'] = strtoupper((string)$queryParams['cancel_request_status']);
        }
        if (!empty($queryParams['keyword'])) {
            $filters['keyword'] = trim((string)$queryParams['keyword']);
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
                'carrier_code'          => $o['carrier_code'],
                'tracking_code'         => $o['tracking_code'],
                'delivery_attempts'     => (int)$o['delivery_attempts'],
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

    public function confirmOrder(array $authUser, string $orderCode, array $payload, string $correlationId): array
    {
        $actorType = strtoupper((string)$authUser['role']) === 'SELLER' ? 'SELLER' : 'WAREHOUSE';
        $actorId = (string)$authUser['user_id'];

        return Database::transaction(function (PDO $pdo) use ($orderCode, $payload, $actorType, $actorId, $correlationId): array {
            $order = $this->orders->findByCodeForUpdate($pdo, $orderCode);
            if ($order === null) {
                throw ErrorCatalog::notFound('Không tìm thấy đơn hàng.');
            }
            if (!in_array($order['status'], ['PAID', 'PENDING_CONFIRMATION'], true)) {
                throw ErrorCatalog::invalidStateTransition((string)$order['status'], 'PROCESSING', 'Chỉ xác nhận được đơn ở trạng thái PAID hoặc PENDING_CONFIRMATION.');
            }

            $carrierCode = (string)($order['carrier_code'] ?: 'GHN');
            $address = json_decode((string)$order['shipping_address_snapshot'], true) ?: [];
            $weight = (int)($payload['package_weight_grams'] ?? 500);

            try {
                $waybill = $this->carrier->createWaybill($carrierCode, $orderCode, $address, $weight);
            } catch (Throwable $e) {
                error_log("[{$correlationId}] 3PL createWaybill failed: " . $e->getMessage());
                throw ErrorCatalog::carrierUnavailable('Không thể tạo vận đơn với đơn vị vận chuyển 3PL.');
            }

            $note = trim((string)($payload['note'] ?? ''));
            $reason = "Kho xác nhận đủ hàng ({$payload['warehouse_id']})" . ($note !== '' ? " - {$note}" : '');

            $this->stateMachine->transition(
                $pdo,
                $order,
                'PROCESSING',
                $actorType,
                $actorId,
                $reason,
                $correlationId,
                [
                    'carrier_code'  => $carrierCode,
                    'tracking_code' => $waybill['tracking_code'],
                ]
            );

            return [
                'order_code'        => $orderCode,
                'order_status'      => 'PROCESSING',
                'carrier_code'      => $carrierCode,
                'tracking_code'     => $waybill['tracking_code'],
                'waybill_print_url' => $waybill['waybill_print_url'],
            ];
        });
    }

    public function decideCancelRequest(
        array $authUser,
        string $orderCode,
        string $decision,
        string $reason,
        string $correlationId
    ): array {
        $actorType = strtoupper((string)$authUser['role']) === 'SELLER' ? 'SELLER' : 'WAREHOUSE';
        $actorId = (string)$authUser['user_id'];
        $decision = strtoupper($decision);

        return Database::transaction(function (PDO $pdo) use ($orderCode, $decision, $reason, $actorType, $actorId, $correlationId): array {
            $order = $this->orders->findByCodeForUpdate($pdo, $orderCode);
            if ($order === null) {
                throw ErrorCatalog::notFound('Không tìm thấy đơn hàng.');
            }
            if ($order['cancel_request_status'] !== 'PENDING_APPROVAL') {
                throw ErrorCatalog::cancelNotAllowed('Đơn hàng không có yêu cầu hủy nào đang chờ duyệt.');
            }

            $orderId = (int)$order['order_id'];
            $currentStatus = (string)$order['status'];

            if ($decision === 'REJECTED') {
                $this->orders->updateFields($pdo, $orderId, ['cancel_request_status' => 'REJECTED']);
                $this->histories->append($pdo, $orderId, $currentStatus, $currentStatus, $actorType, $actorId, "Từ chối hủy đơn: {$reason}", $correlationId);

                return [
                    'order_code'            => $orderCode,
                    'cancel_request_status' => 'REJECTED',
                    'order_status'          => $currentStatus,
                    'waybill_cancelled'     => false,
                    'inventory_released'    => false,
                    'refund_initiated'      => false,
                ];
            }

            // APPROVED
            $waybillCancelled = false;
            if (!empty($order['tracking_code'])) {
                $waybillCancelled = $this->carrier->cancelWaybill((string)$order['carrier_code'], (string)$order['tracking_code']);
            }

            $inventoryReleased = false;
            $refundInitiated = false;
            $now = date('Y-m-d H:i:s');

            $order = $this->stateMachine->transition(
                $pdo,
                $order,
                'CANCELLED',
                $actorType,
                $actorId,
                "Duyệt hủy đơn từ {$currentStatus}: {$reason}",
                $correlationId,
                [
                    'cancel_request_status' => 'APPROVED',
                    'cancelled_at'          => $now,
                ]
            );

            // Chỉ nhả kho & hoàn tiền ngay nếu chưa bàn giao cho 3PL (PROCESSING).
            // Nếu đang SHIPPING → giữ nguyên reserved và chờ confirm-return-stock.
            if ($currentStatus === 'PROCESSING') {
                $reservations = $this->reservations->findByOrderId($pdo, $orderId, true);
                foreach ($reservations as $res) {
                    if ($res['status'] === 'LOCKED') {
                        $this->inventory->releaseReserved($pdo, (int)$res['sku_id'], (int)$res['quantity']);
                    }
                }
                $this->reservations->updateStatusByOrder($pdo, $orderId, 'RELEASED');
                $this->vouchers->releaseUsagesByOrder($pdo, $orderId);
                $inventoryReleased = true;

                $charge = $this->txns->findSuccessfulCharge($pdo, $orderId);
                if ($charge !== null && strtoupper((string)$charge['provider']) !== 'COD') {
                    $this->refunds->initiateRefund($pdo, $order, null, "Hoàn tiền do kho duyệt hủy: {$reason}", $actorType, $actorId, $correlationId);
                    $refundInitiated = true;
                }
            }

            return [
                'order_code'            => $orderCode,
                'cancel_request_status' => 'APPROVED',
                'order_status'          => (string)$order['status'],
                'waybill_cancelled'     => $waybillCancelled,
                'inventory_released'    => $inventoryReleased,
                'refund_initiated'      => $refundInitiated,
            ];
        });
    }

    public function handleShippingWebhook(string $carrier, array $payload, string $correlationId): array
    {
        $carrier = strtoupper($carrier);
        $eventId = (string)($payload['event_id'] ?? '');
        $orderCode = (string)($payload['order_code'] ?? '');
        $eventType = strtoupper((string)($payload['event_type'] ?? ''));

        // Idempotency theo event_id (lưu Redis 7 ngày)
        if ($eventId !== '') {
            $dedupKey = "ship_evt:{$carrier}:{$eventId}";
            if (RedisClient::setNx($dedupKey, '1', 7 * 86400) === false) {
                return [
                    'acknowledged'   => true,
                    'idempotent_hit' => true,
                    'event_type'     => $eventType,
                ];
            }
        }

        return Database::transaction(function (PDO $pdo) use ($carrier, $payload, $orderCode, $eventType, $correlationId): array {
            $order = $this->orders->findByCodeForUpdate($pdo, $orderCode);
            if ($order === null) {
                throw ErrorCatalog::notFound("Không tìm thấy đơn hàng {$orderCode}.");
            }

            $orderId = (int)$order['order_id'];
            $now = date('Y-m-d H:i:s');

            if ($eventType === 'PICKED_UP') {
                if ($order['status'] === 'PROCESSING') {
                    $order = $this->stateMachine->transition(
                        $pdo,
                        $order,
                        'SHIPPING',
                        'CARRIER_3PL',
                        $carrier,
                        '3PL đã lấy hàng thành công',
                        $correlationId,
                        [
                            'shipped_at'    => $now,
                            'tracking_code' => $payload['tracking_code'] ?? $order['tracking_code'],
                        ]
                    );
                }
                return ['acknowledged' => true, 'order_status' => (string)$order['status'], 'event_type' => $eventType];
            }

            if ($eventType === 'DELIVERY_FAILED') {
                $attempts = min(3, (int)$order['delivery_attempts'] + 1);
                $failReason = (string)($payload['failure_reason'] ?? 'Giao hàng không thành công');

                if ($order['status'] === 'SHIPPING') {
                    if ($attempts >= 3) {
                        $order = $this->stateMachine->transition(
                            $pdo,
                            $order,
                            'FAILED_DELIVERY',
                            'CARRIER_3PL',
                            $carrier,
                            "EX-07 Giao thất bại lần {$attempts}/3: {$failReason}",
                            $correlationId,
                            ['delivery_attempts' => $attempts]
                        );
                        $threshold = Config::int('COD_BLOCK_FAILED_THRESHOLD', 3);
                        $this->users->incrementFailedDelivery($pdo, (int)$order['user_id'], $threshold);
                    } else {
                        $this->orders->updateFields($pdo, $orderId, ['delivery_attempts' => $attempts]);
                        $this->histories->append(
                            $pdo,
                            $orderId,
                            'SHIPPING',
                            'SHIPPING',
                            'CARRIER_3PL',
                            $carrier,
                            "Giao thất bại lần {$attempts}/3: {$failReason}",
                            $correlationId
                        );
                    }
                }
                return [
                    'acknowledged'      => true,
                    'order_status'      => (string)$order['status'],
                    'delivery_attempts' => $attempts,
                    'event_type'        => $eventType,
                ];
            }

            if ($eventType === 'DELIVERED') {
                if ($order['status'] === 'SHIPPING') {
                    // Kế toán tồn kho chuẩn: trừ đồng thời on_hand và reserved; reservation → COMMITTED
                    $reservations = $this->reservations->findByOrderId($pdo, $orderId, true);
                    foreach ($reservations as $res) {
                        if ($res['status'] === 'LOCKED') {
                            $this->inventory->deductOnHandAndReserved($pdo, (int)$res['sku_id'], (int)$res['quantity']);
                        }
                    }
                    $this->reservations->updateStatusByOrder($pdo, $orderId, 'COMMITTED');

                    $extra = [
                        'delivered_at' => $now,
                        'pod_url'      => $payload['pod_url'] ?? null,
                    ];

                    // Nếu đơn COD → ghi giao dịch thu hộ thành công
                    if (strtoupper((string)$order['payment_method']) === 'COD') {
                        $codAmount = isset($payload['cod_collected_amount']) && (int)$payload['cod_collected_amount'] > 0
                            ? (int)$payload['cod_collected_amount']
                            : Money::toInt((string)$order['total_amount']);

                        $this->txns->create($pdo, [
                            'order_id'            => $orderId,
                            'provider'            => 'COD',
                            'merchant_txn_ref'    => OrderCode::generateTxnRef($orderCode, 1) . '-COD',
                            'provider_txn_ref'    => (string)($payload['event_id'] ?? ('COD-' . $orderCode)),
                            'amount'              => Money::toDecimal($codAmount),
                            'txn_type'            => 'CHARGE',
                            'status'              => 'SUCCESS',
                            'raw_webhook_payload' => json_encode($payload, JSON_UNESCAPED_UNICODE),
                            'signature_verified'  => 1,
                            'verified_at'         => $now,
                        ]);
                        $extra['paid_at'] = $now;
                    }

                    $order = $this->stateMachine->transition(
                        $pdo,
                        $order,
                        'DELIVERED',
                        'CARRIER_3PL',
                        $carrier,
                        'Giao hàng thành công (có POD)',
                        $correlationId,
                        $extra
                    );
                }
                return ['acknowledged' => true, 'order_status' => (string)$order['status'], 'event_type' => $eventType];
            }

            if ($eventType === 'RETURNED') {
                $this->orders->updateFields($pdo, $orderId, ['returned_at' => $now]);
                $this->histories->append(
                    $pdo,
                    $orderId,
                    (string)$order['status'],
                    (string)$order['status'],
                    'CARRIER_3PL',
                    $carrier,
                    '3PL đã chuyển hoàn kiện hàng về cổng kho (chờ xác nhận kiểm hàng)',
                    $correlationId
                );
                return ['acknowledged' => true, 'order_status' => (string)$order['status'], 'event_type' => $eventType];
            }

            return ['acknowledged' => true, 'order_status' => (string)$order['status'], 'event_type' => $eventType];
        });
    }

    public function confirmReturnStock(
        array $authUser,
        string $orderCode,
        string $condition,
        ?string $note,
        string $correlationId
    ): array {
        $condition = strtoupper($condition);
        $actorId = (string)$authUser['user_id'];

        return Database::transaction(function (PDO $pdo) use ($orderCode, $condition, $note, $actorId, $correlationId): array {
            $order = $this->orders->findByCodeForUpdate($pdo, $orderCode);
            if ($order === null) {
                throw ErrorCatalog::notFound('Không tìm thấy đơn hàng.');
            }
            if (!in_array($order['status'], ['FAILED_DELIVERY', 'CANCELLED'], true)) {
                throw ErrorCatalog::invalidStateTransition((string)$order['status'], (string)$order['status'], 'Chỉ xác nhận nhập hoàn cho đơn FAILED_DELIVERY hoặc CANCELLED từ SHIPPING.');
            }

            $orderId = (int)$order['order_id'];
            $reservations = $this->reservations->findByOrderId($pdo, $orderId, true);
            $hasLocked = false;
            foreach ($reservations as $r) {
                if ($r['status'] === 'LOCKED') {
                    $hasLocked = true;
                    break;
                }
            }
            if (!$hasLocked) {
                throw ErrorCatalog::cancelNotAllowed('Đơn hàng này không còn tồn kho đang giữ chỗ để nhập hoàn.');
            }

            // Kế toán kho chuẩn (EX-07):
            // - INTACT: chỉ giảm reserved (on_hand chưa từng bị trừ ở SHIPPING)
            // - DAMAGED / LOST: trừ đồng thời on_hand & reserved
            $inventoryAction = $condition === 'INTACT' ? 'RELEASED_RESERVED_ONLY' : 'DEDUCTED_ON_HAND_AND_RESERVED';
            foreach ($reservations as $res) {
                if ($res['status'] !== 'LOCKED') {
                    continue;
                }
                if ($condition === 'INTACT') {
                    $this->inventory->releaseReserved($pdo, (int)$res['sku_id'], (int)$res['quantity']);
                } else {
                    $this->inventory->deductOnHandAndReserved($pdo, (int)$res['sku_id'], (int)$res['quantity']);
                }
            }

            $this->reservations->updateStatusByOrder($pdo, $orderId, $condition === 'INTACT' ? 'RELEASED' : 'COMMITTED');
            $this->vouchers->releaseUsagesByOrder($pdo, $orderId);

            $now = date('Y-m-d H:i:s');
            $this->orders->updateFields($pdo, $orderId, ['returned_at' => $now]);
            $this->histories->append(
                $pdo,
                $orderId,
                (string)$order['status'],
                (string)$order['status'],
                'WAREHOUSE',
                $actorId,
                "Xác nhận nhập hoàn ({$condition}): {$inventoryAction}" . ($note ? " - {$note}" : ''),
                $correlationId
            );

            $refundInitiated = false;
            $refundTxnRef = null;
            $charge = $this->txns->findSuccessfulCharge($pdo, $orderId);
            if ($charge !== null && strtoupper((string)$charge['provider']) !== 'COD') {
                $existingRefunded = $this->txns->sumRefundedOrPending($pdo, $orderId);
                if ($existingRefunded === 0) {
                    $rf = $this->refunds->initiateRefund(
                        $pdo,
                        $order,
                        null,
                        "Hoàn tiền sau khi kho xác nhận nhận lại hàng hoàn ({$condition})",
                        'WAREHOUSE',
                        $actorId,
                        $correlationId
                    );
                    $refundInitiated = true;
                    $refundTxnRef = $rf['refund_txn_ref'];
                }
            }

            return [
                'order_code'       => $orderCode,
                'returned_at'      => PaymentService::toIso($now),
                'inventory_action' => $inventoryAction,
                'refund_initiated' => $refundInitiated,
                'refund_txn_ref'   => $refundTxnRef,
            ];
        });
    }
}
