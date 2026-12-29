<?php
declare(strict_types=1);

/**
 * Job nền EX-02 / TC-04: Quét các đơn PENDING_PAYMENT quá hạn giữ chỗ (mặc định 15 phút).
 * Chạy an toàn đa instance nhờ FOR UPDATE SKIP LOCKED.
 * Cron khuyến nghị: * * * * * php /path/to/BE/bin/expire_pending_payments.php
 */

require_once __DIR__ . '/../vendor/autoload.php';

use App\Core\Config;
use App\Core\Database;
use App\Core\Request;
use App\Gateways\MockPaymentGateway;
use App\Repositories\InventoryRepository;
use App\Repositories\OrderRepository;
use App\Repositories\PaymentTransactionRepository;
use App\Repositories\ReservationRepository;
use App\Repositories\VoucherRepository;
use App\Services\OrderStateMachine;
use App\Services\PaymentService;
use App\Support\Money;
use Dotenv\Dotenv;

Dotenv::createImmutable(dirname(__DIR__))->safeLoad();
date_default_timezone_set(Config::get('APP_TZ', 'Asia/Ho_Chi_Minh'));

$correlationId = 'job-exp-' . Request::uuidV4();
$ordersRepo = new OrderRepository();
$txnRepo = new PaymentTransactionRepository();
$invRepo = new InventoryRepository();
$resRepo = new ReservationRepository();
$voucherRepo = new VoucherRepository();
$stateMachine = new OrderStateMachine();
$gateway = new MockPaymentGateway();
$paymentService = new PaymentService();

$expiredCount = 0;
$restoredPaidCount = 0;

while (true) {
    $batch = Database::transaction(function (PDO $pdo) use (
        $ordersRepo, $txnRepo, $invRepo, $resRepo, $voucherRepo,
        $stateMachine, $gateway, $correlationId
    ): array {
        $locked = $ordersRepo->lockExpiredPendingPayments($pdo, 100);
        if ($locked === []) {
            return ['total' => 0, 'cancelled' => 0, 'paid_orders' => []];
        }

        $cancelled = 0;
        $paidOrders = [];
        $now = date('Y-m-d H:i:s');

        foreach ($locked as $order) {
            $orderId = (int)$order['order_id'];
            $orderCode = (string)$order['order_code'];

            // Kiểm tra lần cuối với cổng thanh toán trước khi hủy
            $latestPending = $txnRepo->findLatestPendingCharge($pdo, $orderId);
            if ($latestPending !== null) {
                $gw = $gateway->queryTransaction(
                    (string)$latestPending['provider'],
                    (string)$latestPending['merchant_txn_ref'],
                    Money::toInt((string)$latestPending['amount'])
                );
                if ($gw['status'] === 'SUCCESS') {
                    $paidOrders[] = [
                        'provider' => (string)$latestPending['provider'],
                        'payload'  => [
                            'provider'         => (string)$latestPending['provider'],
                            'merchant_txn_ref' => (string)$latestPending['merchant_txn_ref'],
                            'provider_txn_ref' => (string)($gw['provider_txn_ref'] ?? ('EXPCHK-' . $latestPending['merchant_txn_ref'])),
                            'order_code'       => $orderCode,
                            'amount'           => (int)$gw['amount'],
                            'txn_type'         => 'CHARGE',
                            'status'           => 'SUCCESS',
                            'paid_at'          => $gw['paid_at'] ?? $now,
                        ],
                    ];
                    continue;
                }
            }

            // Chưa thanh toán → nhả tồn kho, hoàn voucher, đánh dấu FAILED txn PENDING, hủy đơn
            $reservations = $resRepo->findByOrderId($pdo, $orderId, true);
            foreach ($reservations as $res) {
                if ($res['status'] === 'LOCKED') {
                    $invRepo->releaseReserved($pdo, (int)$res['sku_id'], (int)$res['quantity']);
                }
            }
            $resRepo->updateStatusByOrder($pdo, $orderId, 'RELEASED');
            $voucherRepo->releaseUsagesByOrder($pdo, $orderId);
            $txnRepo->markPendingChargesFailed($pdo, $orderId);

            $stateMachine->transition(
                $pdo,
                $order,
                'CANCELLED',
                'SYSTEM',
                'TIMEOUT_JOB',
                'PAYMENT_TIMEOUT',
                $correlationId,
                ['cancelled_at' => $now, 'cancel_reason' => 'PAYMENT_TIMEOUT']
            );
            $cancelled++;
        }

        return ['total' => count($locked), 'cancelled' => $cancelled, 'paid_orders' => $paidOrders];
    });

    $expiredCount += $batch['cancelled'];
    foreach ($batch['paid_orders'] as $po) {
        $paymentService->handlePaymentWebhook($po['provider'], $po['payload'], $po['payload'], $correlationId);
        $restoredPaidCount++;
    }

    if ($batch['total'] < 100) {
        break;
    }
}

echo json_encode([
    'job'            => 'expire_pending_payments',
    'correlation_id' => $correlationId,
    'cancelled'      => $expiredCount,
    'paid_synced'    => $restoredPaidCount,
], JSON_UNESCAPED_UNICODE) . PHP_EOL;
