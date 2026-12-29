<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Core\Config;
use App\Core\JsonResponse;
use App\Core\Request;
use App\Core\Response;
use App\Gateways\MockPaymentGateway;
use App\Repositories\OrderRepository;
use App\Repositories\PaymentTransactionRepository;
use App\Services\PaymentService;
use App\Support\ErrorCatalog;
use App\Support\Money;

/**
 * CHỈ DÙNG Ở MÔI TRƯỜNG APP_ENV=local:
 * Giả lập khách thanh toán xong trên cổng thanh toán → cập nhật mock gateway + xử lý webhook nội bộ.
 */
final class DevMockGatewayController
{
    public function __construct(
        private readonly PaymentTransactionRepository $txns = new PaymentTransactionRepository(),
        private readonly OrderRepository $orders = new OrderRepository(),
        private readonly PaymentService $payments = new PaymentService(),
    ) {}

    public function pay(Request $request, array $params): JsonResponse
    {
        if (!Config::isLocal()) {
            throw ErrorCatalog::notFound('Endpoint không tồn tại.');
        }

        $merchantTxnRef = (string)($params['merchant_txn_ref'] ?? '');
        $txn = $this->txns->findByMerchantRef($merchantTxnRef);
        if ($txn === null) {
            throw ErrorCatalog::notFound("Không tìm thấy giao dịch {$merchantTxnRef}.");
        }

        $order = $this->orders->findById((int)$txn['order_id']);
        if ($order === null) {
            throw ErrorCatalog::notFound('Không tìm thấy đơn hàng.');
        }

        $status = strtoupper((string)($request->input('status', 'SUCCESS')));
        $provider = strtoupper((string)$txn['provider']);
        $amount = Money::toInt((string)$txn['amount']);
        $providerTxnRef = (string)($request->input('provider_txn_ref') ?: ('MOCK-' . date('His') . '-' . random_int(1000, 9999)));

        MockPaymentGateway::markMockTxnStatus($merchantTxnRef, $status, $providerTxnRef, $amount);

        $canonical = [
            'provider'         => $provider,
            'merchant_txn_ref' => $merchantTxnRef,
            'provider_txn_ref' => $providerTxnRef,
            'order_code'       => (string)$order['order_code'],
            'amount'           => $amount,
            'txn_type'         => 'CHARGE',
            'status'           => $status,
            'paid_at'          => Response::nowIso(),
        ];

        $result = $this->payments->handlePaymentWebhook($provider, $canonical, $canonical, $request->correlationId);

        // Kèm chữ ký HMAC mẫu để dev tiện test webhook trực tiếp
        $ts = time();
        $raw = json_encode($canonical, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) ?: '{}';
        $sig = 'sha256=' . hash_hmac('sha256', "{$ts}.{$raw}", Config::webhookSecret($provider));

        return Response::success([
            'webhook_result' => $result,
            'canonical'      => $canonical,
            'sample_headers' => [
                'X-Timestamp' => (string)$ts,
                'X-Signature' => $sig,
            ],
        ], 200, $request->correlationId);
    }
}
