<?php
declare(strict_types=1);

/**
 * Job nền EX-03: Đối soát các giao dịch CHARGE PENDING quá 5 phút với cổng thanh toán.
 * Cron khuyến nghị: mỗi 5 phút (`php /path/to/BE/bin/reconcile_payments.php`)
 */

require_once __DIR__ . '/../vendor/autoload.php';

use App\Core\Config;
use App\Core\Request;
use App\Gateways\MockPaymentGateway;
use App\Repositories\PaymentTransactionRepository;
use App\Services\PaymentService;
use App\Support\Money;
use Dotenv\Dotenv;

Dotenv::createImmutable(dirname(__DIR__))->safeLoad();
date_default_timezone_set(Config::get('APP_TZ', 'Asia/Ho_Chi_Minh'));

$correlationId = 'job-rec-' . Request::uuidV4();
$txnRepo = new PaymentTransactionRepository();
$gateway = new MockPaymentGateway();
$paymentService = new PaymentService();

$pending = $txnRepo->findPendingChargesOlderThanMinutes(5, 100);
$synced = 0;

foreach ($pending as $txn) {
    $gw = $gateway->queryTransaction(
        (string)$txn['provider'],
        (string)$txn['merchant_txn_ref'],
        Money::toInt((string)$txn['amount'])
    );

    if ($gw['status'] === 'SUCCESS') {
        $payload = [
            'provider'         => (string)$txn['provider'],
            'merchant_txn_ref' => (string)$txn['merchant_txn_ref'],
            'provider_txn_ref' => (string)($gw['provider_txn_ref'] ?? ('REC-' . $txn['merchant_txn_ref'])),
            'order_code'       => (string)$txn['order_code'],
            'amount'           => (int)$gw['amount'],
            'txn_type'         => 'CHARGE',
            'status'           => 'SUCCESS',
            'paid_at'          => $gw['paid_at'] ?? date('Y-m-d H:i:s'),
        ];
        $paymentService->handlePaymentWebhook((string)$txn['provider'], $payload, $payload, $correlationId);
        $synced++;
    }
}

echo json_encode([
    'job'            => 'reconcile_payments',
    'correlation_id' => $correlationId,
    'checked'        => count($pending),
    'synced'         => $synced,
], JSON_UNESCAPED_UNICODE) . PHP_EOL;
