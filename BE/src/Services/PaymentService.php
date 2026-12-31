<?php
declare(strict_types=1);

namespace App\Services;

use App\Core\Config;
use App\Core\Database;
use App\Core\RedisClient;
use App\Gateways\PaymentGatewayFactory;
use App\Gateways\PaymentGatewayInterface;
use App\Gateways\SePayGateway;
use App\Repositories\InventoryRepository;
use App\Repositories\OrderRepository;
use App\Repositories\PaymentTransactionRepository;
use App\Repositories\ReservationRepository;
use App\Repositories\VoucherRepository;
use App\Support\ErrorCatalog;
use App\Support\Money;
use App\Support\OrderCode;
use PDO;

final class PaymentService
{
    private const ONLINE_METHODS = ['VNPAY', 'MOMO', 'ZALOPAY', 'CARD'];

    public function __construct(
        private readonly OrderRepository $orders = new OrderRepository(),
        private readonly PaymentTransactionRepository $txns = new PaymentTransactionRepository(),
        private readonly InventoryRepository $inventory = new InventoryRepository(),
        private readonly ReservationRepository $reservations = new ReservationRepository(),
        private readonly VoucherRepository $vouchers = new VoucherRepository(),
        private readonly OrderStateMachine $stateMachine = new OrderStateMachine(),
        private readonly RefundService $refunds = new RefundService(),
        private readonly ?PaymentGatewayInterface $gateway = null,
    ) {}

    private function gateway(string $provider = ''): PaymentGatewayInterface
    {
        return $this->gateway ?? PaymentGatewayFactory::make($provider);
    }

    /**
     * Tạo bản ghi CHARGE PENDING và trả payment_action cho đơn Online.
     */
    public function createChargeSession(PDO $pdo, array $order, string $provider): array
    {
        $provider = strtoupper($provider);
        $orderId = (int)$order['order_id'];
        $orderCode = (string)$order['order_code'];
        $amount = Money::toInt((string)$order['total_amount']);

        $seq = $this->txns->countChargesByOrder($pdo, $orderId) + 1;
        $merchantTxnRef = OrderCode::generateTxnRef($orderCode, $seq);

        $this->txns->create($pdo, [
            'order_id'         => $orderId,
            'provider'         => $provider,
            'merchant_txn_ref' => $merchantTxnRef,
            'amount'           => Money::toDecimal($amount),
            'txn_type'         => 'CHARGE',
            'status'           => 'PENDING',
        ]);

        $returnUrl = Config::get('PAYMENT_RETURN_URL', 'http://localhost:3000/checkout/return');
        $gateway = $this->gateway($provider);
        $paymentUrl = $gateway->createPaymentUrl($provider, $merchantTxnRef, $orderCode, $amount, $returnUrl);

        if ($gateway instanceof SePayGateway) {
            return [
                'type'             => 'VIETQR',
                'provider'         => 'SEPAY',
                'merchant_txn_ref' => $merchantTxnRef,
                'payment_url'      => $paymentUrl,
                'qr_info'          => [
                    'bank_code'      => Config::get('SEPAY_BANK_CODE', ''),
                    'account_number' => Config::get('SEPAY_ACCOUNT_NUMBER', ''),
                    'account_name'   => Config::get('SEPAY_ACCOUNT_NAME', ''),
                    'amount'         => $amount,
                    'content'        => $orderCode,
                ],
            ];
        }

        return [
            'type'             => 'REDIRECT_URL',
            'provider'         => $provider,
            'merchant_txn_ref' => $merchantTxnRef,
            'payment_url'      => $paymentUrl,
        ];
    }

    public function retryPayment(int $userId, string $orderCode, ?string $newMethod, string $correlationId): array
    {
        $result = Database::transaction(function (PDO $pdo) use ($userId, $orderCode, $newMethod, $correlationId): array {
            $order = $this->orders->findByCodeForUpdate($pdo, $orderCode);
            if ($order === null) {
                throw ErrorCatalog::notFound('Không tìm thấy đơn hàng.');
            }
            if ((int)$order['user_id'] !== $userId) {
                throw ErrorCatalog::forbidden('Bạn không có quyền thao tác trên đơn hàng này.');
            }

            if ($order['status'] === 'CANCELLED') {
                throw $this->buildTimeoutException($pdo, $order);
            }
            if ($order['status'] !== 'PENDING_PAYMENT') {
                throw ErrorCatalog::invalidStateTransition((string)$order['status'], 'PENDING_PAYMENT', 'Đơn hàng không ở trạng thái chờ thanh toán.');
            }

            if ($order['payment_expires_at'] !== null && strtotime((string)$order['payment_expires_at']) <= time()) {
                throw $this->buildTimeoutException($pdo, $order);
            }

            $provider = strtoupper($newMethod ?: (string)$order['payment_method']);
            if (!in_array($provider, self::ONLINE_METHODS, true)) {
                throw ErrorCatalog::validation('Phương thức thanh toán lại phải là thanh toán trực tuyến.', [
                    'payment_method' => 'Chỉ chấp nhận: ' . implode(', ', self::ONLINE_METHODS),
                ]);
            }

            // Hủy các giao dịch PENDING cũ trước khi tạo giao dịch mới
            $this->txns->markPendingChargesFailed($pdo, (int)$order['order_id']);
            if ($provider !== $order['payment_method']) {
                $this->orders->updateFields($pdo, (int)$order['order_id'], ['payment_method' => $provider]);
                $order['payment_method'] = $provider;
            }

            $action = $this->createChargeSession($pdo, $order, $provider);

            return [
                'order_code'         => $orderCode,
                'order_status'       => (string)$order['status'],
                'payment_method'     => $provider,
                'total_amount'       => Money::toInt((string)$order['total_amount']),
                'payment_expires_at' => self::toIso($order['payment_expires_at']),
                'payment_action'     => $action,
            ];
        });

        return $result;
    }

    public function getPaymentStatus(int $userId, string $orderCode, string $correlationId): array
    {
        $order = $this->orders->findByCode($orderCode);
        if ($order === null) {
            throw ErrorCatalog::notFound('Không tìm thấy đơn hàng.');
        }
        if ((int)$order['user_id'] !== $userId) {
            throw ErrorCatalog::forbidden('Bạn không có quyền xem đơn hàng này.');
        }

        $pdo = Database::connection();
        $transactions = $this->txns->findByOrderId((int)$order['order_id'], $pdo);

        // Nếu đang PENDING_PAYMENT và giao dịch PENDING > 10s → chủ động đối soát gateway (cache 5s/đơn)
        if ($order['status'] === 'PENDING_PAYMENT') {
            $latestPending = $this->txns->findLatestPendingCharge($pdo, (int)$order['order_id']);
            if ($latestPending !== null && (time() - strtotime((string)$latestPending['created_at'])) >= 10) {
                $cacheKey = "pay_query:{$orderCode}";
                if (RedisClient::setNx($cacheKey, '1', 5) !== false) {
                    $gw = $this->gateway((string)$latestPending['provider'])->queryTransaction(
                        (string)$latestPending['provider'],
                        (string)$latestPending['merchant_txn_ref'],
                        Money::toInt((string)$latestPending['amount'])
                    );
                    if ($gw['status'] === 'SUCCESS') {
                        $this->handlePaymentWebhook(
                            (string)$latestPending['provider'],
                            [
                                'provider'         => (string)$latestPending['provider'],
                                'merchant_txn_ref' => (string)$latestPending['merchant_txn_ref'],
                                'provider_txn_ref' => (string)($gw['provider_txn_ref'] ?? ('QRY-' . $latestPending['merchant_txn_ref'])),
                                'order_code'       => $orderCode,
                                'amount'           => (int)$gw['amount'],
                                'txn_type'         => 'CHARGE',
                                'status'           => 'SUCCESS',
                                'paid_at'          => $gw['paid_at'] ?? date('Y-m-d H:i:s'),
                            ],
                            $gw,
                            $correlationId
                        );
                        $order = $this->orders->findByCode($orderCode) ?? $order;
                        $transactions = $this->txns->findByOrderId((int)$order['order_id'], $pdo);
                    }
                }
            }
        }

        $paymentStatus = PaymentStatusResolver::resolve($order, $transactions);
        $note = match ($paymentStatus) {
            'PENDING_VERIFICATION' => 'Hệ thống đang chờ xác nhận từ ' . $order['payment_method'] . '. Nếu bạn đã bị trừ tiền, đơn sẽ tự động đồng bộ trong tối đa 5 phút.',
            'PAID'                 => 'Thanh toán đã được xác thực thành công.',
            'REFUND_PENDING'       => 'Đơn hàng đang trong tiến trình hoàn tiền (' . RefundService::ESTIMATED_DAYS_NOTE . ').',
            'CONFLICT'             => 'Phát hiện thanh toán đến trễ sau khi đơn đã hết hạn. Hệ thống đang xử lý.',
            default                => null,
        };

        return [
            'order_code'          => $orderCode,
            'order_status'        => (string)$order['status'],
            'payment_status'      => $paymentStatus,
            'provider'            => (string)$order['payment_method'],
            'amount'              => Money::toInt((string)$order['total_amount']),
            'payment_expires_at'  => self::toIso($order['payment_expires_at']),
            'has_payment_conflict'=> (int)$order['has_payment_conflict'] === 1,
            'next_poll_after_ms'  => $paymentStatus === 'PENDING_VERIFICATION' ? 3000 : null,
            'max_poll_attempts'   => $paymentStatus === 'PENDING_VERIFICATION' ? 10 : null,
            'reconciliation_note' => $note,
        ];
    }

    /**
     * Xử lý Webhook/IPN thanh toán (idempotent TC-07, EX-04 late webhook conflict).
     *
     * @param array<string, mixed> $canonical
     * @param array<string, mixed> $rawPayload
     */
    public function handlePaymentWebhook(
        string $provider,
        array $canonical,
        array $rawPayload,
        string $correlationId
    ): array {
        $provider = strtoupper($provider);
        $orderCode = (string)($canonical['order_code'] ?? '');
        $merchantTxnRef = (string)($canonical['merchant_txn_ref'] ?? '');
        $providerTxnRef = (string)($canonical['provider_txn_ref'] ?? '');
        $txnType = strtoupper((string)($canonical['txn_type'] ?? 'CHARGE'));
        $status = strtoupper((string)($canonical['status'] ?? ''));
        $amount = Money::toInt(is_numeric($canonical['amount'] ?? null) ? (string)(int)$canonical['amount'] : 0);
        $rawJson = json_encode($rawPayload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) ?: '{}';

        return Database::transaction(function (PDO $pdo) use (
            $provider, $orderCode, $merchantTxnRef, $providerTxnRef,
            $txnType, $status, $amount, $rawJson, $correlationId
        ): array {
            $order = $this->orders->findByCodeForUpdate($pdo, $orderCode);
            if ($order === null) {
                throw ErrorCatalog::notFound("Không tìm thấy đơn hàng {$orderCode}.");
            }

            $orderId = (int)$order['order_id'];
            $expectedAmount = Money::toInt((string)$order['total_amount']);

            // 1. Kiểm tra lũy đẳng theo UNIQUE KEY (provider, provider_txn_ref, txn_type)
            if ($providerTxnRef !== '') {
                $dup = $this->txns->findByProviderRef($pdo, $provider, $providerTxnRef, $txnType);
                if ($dup !== null && in_array($dup['status'], ['SUCCESS', 'CONFLICT'], true)) {
                    return [
                        'acknowledged'      => true,
                        'idempotent_hit'    => true,
                        'order_status'      => (string)$order['status'],
                        'conflict_detected' => (int)$order['has_payment_conflict'] === 1,
                    ];
                }
            }

            // 2. Xử lý txn đã tồn tại theo merchant_txn_ref
            $txn = $merchantTxnRef !== '' ? $this->txns->findByMerchantRef($merchantTxnRef, $pdo) : null;
            if ($txn !== null && $txn['status'] === 'SUCCESS' && $order['status'] === 'PAID') {
                return [
                    'acknowledged'      => true,
                    'idempotent_hit'    => true,
                    'order_status'      => (string)$order['status'],
                    'conflict_detected' => (int)$order['has_payment_conflict'] === 1,
                ];
            }

            // 3. Đối chiếu số tiền (chỉ áp dụng cho CHARGE)
            if ($txnType === 'CHARGE' && $amount !== $expectedAmount) {
                error_log("[{$correlationId}] Webhook amount mismatch order={$orderCode} got={$amount} expected={$expectedAmount}");
                if ($txn !== null) {
                    $this->txns->updateStatus($pdo, (int)$txn['transaction_id'], [
                        'status'              => 'FAILED',
                        'provider_txn_ref'    => $providerTxnRef ?: null,
                        'raw_webhook_payload' => $rawJson,
                        'signature_verified'  => 1,
                        'verified_at'         => date('Y-m-d H:i:s'),
                    ]);
                }
                return [
                    'acknowledged'      => true,
                    'idempotent_hit'    => false,
                    'order_status'      => (string)$order['status'],
                    'conflict_detected' => true,
                    'reason'            => 'AMOUNT_MISMATCH',
                ];
            }

            // 4. Nhánh gateway báo FAILED
            if ($status !== 'SUCCESS') {
                if ($txn !== null) {
                    $this->txns->updateStatus($pdo, (int)$txn['transaction_id'], [
                        'status'              => 'FAILED',
                        'provider_txn_ref'    => $providerTxnRef ?: null,
                        'raw_webhook_payload' => $rawJson,
                        'signature_verified'  => 1,
                        'verified_at'         => date('Y-m-d H:i:s'),
                    ]);
                }
                return [
                    'acknowledged'      => true,
                    'idempotent_hit'    => false,
                    'order_status'      => (string)$order['status'],
                    'conflict_detected' => false,
                ];
            }

            $now = date('Y-m-d H:i:s');

            // 5. Nhánh bình thường: PENDING_PAYMENT -> PAID
            if ($order['status'] === 'PENDING_PAYMENT') {
                $this->upsertOrUpdateCharge($pdo, $txn, $orderId, $provider, $merchantTxnRef, $providerTxnRef, $expectedAmount, 'SUCCESS', $rawJson, $now);
                $this->vouchers->markUsagesUsedByOrder($pdo, $orderId);
                $this->reservations->clearExpiryByOrder($pdo, $orderId);

                $this->stateMachine->transition(
                    $pdo,
                    $order,
                    'PAID',
                    'PAYMENT_GATEWAY',
                    $provider,
                    "{$provider} IPN Verified ({$providerTxnRef})",
                    $correlationId,
                    ['paid_at' => $now]
                );

                return [
                    'acknowledged'      => true,
                    'idempotent_hit'    => false,
                    'order_status'      => 'PAID',
                    'conflict_detected' => false,
                ];
            }

            // 6. Nhánh EX-04: Webhook báo thành công đến trễ sau khi đơn đã CANCELLED
            if ($order['status'] === 'CANCELLED') {
                $this->upsertOrUpdateCharge($pdo, $txn, $orderId, $provider, $merchantTxnRef, $providerTxnRef, $expectedAmount, 'CONFLICT', $rawJson, $now);
                $this->orders->updateFields($pdo, $orderId, ['has_payment_conflict' => 1]);
                $order['has_payment_conflict'] = 1;

                // Thử khóa lại tồn kho nguyên tử (sắp sku_id ASC từ reservation)
                $reservations = $this->reservations->findByOrderId($pdo, $orderId, true);
                $lockedSkus = [];
                $allRestored = $reservations !== [];

                foreach ($reservations as $res) {
                    $skuId = (int)$res['sku_id'];
                    $qty = (int)$res['quantity'];
                    if ($this->inventory->reserveAtomic($pdo, $skuId, $qty)) {
                        $lockedSkus[] = ['sku_id' => $skuId, 'qty' => $qty];
                    } else {
                        $allRestored = false;
                        break;
                    }
                }

                if ($allRestored) {
                    $this->reservations->relockByOrder($pdo, $orderId);
                    $this->stateMachine->transition(
                        $pdo,
                        $order,
                        'PAID',
                        'PAYMENT_GATEWAY',
                        $provider,
                        "EX-04 ORDER_RESTORED: Webhook đến trễ nhưng còn đủ tồn kho ({$providerTxnRef})",
                        $correlationId,
                        ['paid_at' => $now, 'has_payment_conflict' => 1]
                    );

                    return [
                        'acknowledged'      => true,
                        'idempotent_hit'    => false,
                        'order_status'      => 'PAID',
                        'conflict_detected' => true,
                        'resolution'        => 'ORDER_RESTORED',
                    ];
                }

                // Hết hàng → nhả lại phần đã tạm khóa & khởi tạo hoàn tiền tự động
                foreach ($lockedSkus as $ls) {
                    $this->inventory->releaseReserved($pdo, $ls['sku_id'], $ls['qty']);
                }

                $refund = $this->refunds->initiateRefund(
                    $pdo,
                    $order,
                    $expectedAmount,
                    "EX-04 Auto-Refund do webhook đến trễ và sản phẩm đã hết hàng ({$providerTxnRef})",
                    'SYSTEM',
                    'AUTO_REFUND',
                    $correlationId
                );

                return [
                    'acknowledged'      => true,
                    'idempotent_hit'    => false,
                    'order_status'      => 'CANCELLED',
                    'conflict_detected' => true,
                    'resolution'        => 'AUTO_REFUND_INITIATED',
                    'refund'            => $refund,
                ];
            }

            // Các trạng thái khác đã qua bước thanh toán (PAID, PROCESSING, SHIPPING, DELIVERED, COMPLETED)
            return [
                'acknowledged'      => true,
                'idempotent_hit'    => true,
                'order_status'      => (string)$order['status'],
                'conflict_detected' => (int)$order['has_payment_conflict'] === 1,
            ];
        });
    }

    private function upsertOrUpdateCharge(
        PDO $pdo,
        ?array $txn,
        int $orderId,
        string $provider,
        string $merchantTxnRef,
        string $providerTxnRef,
        int $amount,
        string $status,
        string $rawJson,
        string $now
    ): void {
        if ($txn !== null) {
            $this->txns->updateStatus($pdo, (int)$txn['transaction_id'], [
                'status'              => $status,
                'provider_txn_ref'    => $providerTxnRef ?: null,
                'raw_webhook_payload' => $rawJson,
                'signature_verified'  => 1,
                'verified_at'         => $now,
            ]);
            return;
        }

        $ref = $merchantTxnRef !== '' ? $merchantTxnRef : OrderCode::generateTxnRef('ORD-' . date('Ymd') . '-WH' . $orderId, random_int(10, 99));
        $this->txns->create($pdo, [
            'order_id'            => $orderId,
            'provider'            => $provider,
            'merchant_txn_ref'    => $ref,
            'provider_txn_ref'    => $providerTxnRef ?: null,
            'amount'              => Money::toDecimal($amount),
            'txn_type'            => 'CHARGE',
            'status'              => $status,
            'raw_webhook_payload' => $rawJson,
            'signature_verified'  => 1,
            'verified_at'         => $now,
        ]);
    }

    private function buildTimeoutException(PDO $pdo, array $order): \App\Core\ApiException
    {
        $usages = $this->vouchers->findUsagesByOrder($pdo, (int)$order['order_id']);
        $releasedCodes = [];
        foreach ($usages as $u) {
            if ($u['status'] === 'RELEASED') {
                $releasedCodes[] = (string)$u['voucher_id'];
            }
        }
        return ErrorCatalog::paymentTimeout([
            'order_code'         => (string)$order['order_code'],
            'order_status'       => (string)$order['status'],
            'payment_expires_at' => self::toIso($order['payment_expires_at']),
            'cancelled_at'       => self::toIso($order['cancelled_at']),
            'inventory_released' => true,
            'vouchers_released'  => $releasedCodes,
            'can_reorder'        => true,
        ]);
    }

    public static function toIso(?string $mysqlDatetime): ?string
    {
        if ($mysqlDatetime === null || $mysqlDatetime === '') {
            return null;
        }
        $dt = new \DateTimeImmutable($mysqlDatetime, new \DateTimeZone(\App\Core\Config::get('APP_TZ', 'Asia/Ho_Chi_Minh')));
        return $dt->format(\DateTimeImmutable::ATOM);
    }
}
