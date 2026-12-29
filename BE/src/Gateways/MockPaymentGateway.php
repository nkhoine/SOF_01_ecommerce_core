<?php
declare(strict_types=1);

namespace App\Gateways;

use App\Core\Config;
use App\Core\RedisClient;
use App\Core\Response;

final class MockPaymentGateway implements PaymentGatewayInterface
{
    public function createPaymentUrl(
        string $provider,
        string $merchantTxnRef,
        string $orderCode,
        int $amount,
        string $returnUrl
    ): string {
        $provider = strtoupper($provider);
        $base = match ($provider) {
            'VNPAY'   => 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html',
            'MOMO'    => 'https://test-payment.momo.vn/v2/gateway/pay',
            'ZALOPAY' => 'https://sbgateway.zalopay.vn/pay',
            default   => Config::get('APP_BASE_URL', 'http://127.0.0.1:8080') . '/mock-gateway/card',
        };

        $query = http_build_query([
            'txn_ref'    => $merchantTxnRef,
            'order_code' => $orderCode,
            'amount'     => $provider === 'VNPAY' ? $amount * 100 : $amount,
            'provider'   => $provider,
            'return_url' => $returnUrl,
        ]);

        return "{$base}?{$query}";
    }

    public function queryTransaction(string $provider, string $merchantTxnRef, int $expectedAmount): array
    {
        $raw = RedisClient::get("mock_gw:txn:{$merchantTxnRef}");
        if ($raw !== null) {
            $data = json_decode($raw, true);
            if (is_array($data)) {
                return [
                    'status'           => (string)($data['status'] ?? 'PENDING'),
                    'provider_txn_ref' => $data['provider_txn_ref'] ?? null,
                    'amount'           => (int)($data['amount'] ?? $expectedAmount),
                    'paid_at'          => $data['paid_at'] ?? null,
                ];
            }
        }

        return [
            'status'           => 'PENDING',
            'provider_txn_ref' => null,
            'amount'           => $expectedAmount,
            'paid_at'          => null,
        ];
    }

    public function refund(
        string $provider,
        string $originalProviderTxnRef,
        string $refundTxnRef,
        int $amount,
        string $reason
    ): array {
        return [
            'status'           => 'PENDING', // REFUND_PENDING (1-3 ngày ví / 5-14 ngày thẻ)
            'provider_txn_ref' => 'MOCK-RF-' . strtoupper(substr(md5($refundTxnRef . $originalProviderTxnRef), 0, 10)),
        ];
    }

    public static function markMockTxnStatus(string $merchantTxnRef, string $status, string $providerTxnRef, int $amount): void
    {
        $payload = json_encode([
            'status'           => strtoupper($status),
            'provider_txn_ref' => $providerTxnRef,
            'amount'           => $amount,
            'paid_at'          => $status === 'SUCCESS' ? Response::nowIso() : null,
        ], JSON_UNESCAPED_UNICODE);
        RedisClient::set("mock_gw:txn:{$merchantTxnRef}", $payload, 86400);
    }
}
