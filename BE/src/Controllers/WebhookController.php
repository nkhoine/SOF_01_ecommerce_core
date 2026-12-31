<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Core\Config;
use App\Core\JsonResponse;
use App\Core\Request;
use App\Core\Response;
use App\Core\Validator;
use App\Services\FulfillmentService;
use App\Services\PaymentService;
use App\Support\ErrorCatalog;

final class WebhookController
{
    public function __construct(
        private readonly PaymentService $payments = new PaymentService(),
        private readonly FulfillmentService $fulfillment = new FulfillmentService(),
    ) {}

    public function payment(Request $request, array $params): JsonResponse
    {
        $provider = strtoupper((string)($params['provider'] ?? ''));

        // Adapter chuẩn hóa payload (hỗ trợ cả canonical lẫn dạng thô VNPay vnp_*)
        $canonical = $this->normalizePaymentPayload($provider, $request->body);

        (new Validator())
            ->required($canonical, 'order_code')
            ->required($canonical, 'status')
            ->throwIfInvalid('Webhook payload thanh toán thiếu trường bắt buộc.');

        $result = $this->payments->handlePaymentWebhook($provider, $canonical, $request->body, $request->correlationId);

        // Nếu payload là dạng thô của VNPay (có vnp_ResponseCode) → trả định dạng RspCode đặc thù của VNPay
        if (isset($request->body['vnp_ResponseCode'])) {
            return Response::raw([
                'RspCode' => '00',
                'Message' => 'Confirm Success',
            ], 200);
        }

        return Response::success($result, 200, $request->correlationId);
    }

    public function sepay(Request $request): JsonResponse
    {
        $expectedKey = Config::get('SEPAY_API_KEY', '');
        $authHeader  = trim((string)($request->header('authorization') ?? ''));

        if ($expectedKey === '' || !hash_equals('Apikey ' . $expectedKey, $authHeader)) {
            error_log("[{$request->correlationId}] SePay webhook invalid API Key");
            throw ErrorCatalog::webhookInvalidSignature('SePay API Key không hợp lệ.');
        }

        $body = $request->body;
        if (strtolower((string)($body['transferType'] ?? '')) !== 'in') {
            return Response::raw(['success' => true, 'ignored' => true, 'reason' => 'not_incoming'], 200);
        }

        $content = (string)($body['content'] ?? '');
        $orderCode = null;
        if (preg_match('/ORD-(\d{8})-([0-9A-F]{6})/i', $content, $m)) {
            $orderCode = strtoupper("ORD-{$m[1]}-{$m[2]}");
        } elseif (preg_match('/ORD(\d{8})([0-9A-F]{6})/i', $content, $m)) {
            $orderCode = strtoupper("ORD-{$m[1]}-{$m[2]}");
        }

        if ($orderCode === null) {
            error_log("[{$request->correlationId}] SePay webhook order_code not found in content={$content}");
            return Response::raw(['success' => true, 'ignored' => true, 'reason' => 'order_code_not_found'], 200);
        }

        $canonical = [
            'provider'         => 'SEPAY',
            'merchant_txn_ref' => (string)($body['referenceCode'] ?? $body['id'] ?? ''),
            'provider_txn_ref' => (string)($body['id'] ?? $body['referenceCode'] ?? ''),
            'order_code'       => $orderCode,
            'amount'           => (int)($body['transferAmount'] ?? 0),
            'txn_type'         => 'CHARGE',
            'status'           => 'SUCCESS',
            'paid_at'          => $body['transactionDate'] ?? null,
        ];

        $result = $this->payments->handlePaymentWebhook('SEPAY', $canonical, $body, $request->correlationId);
        return Response::raw(['success' => true, 'data' => $result], 200);
    }

    public function shipping(Request $request, array $params): JsonResponse
    {
        $carrier = strtoupper((string)($params['carrier'] ?? ''));

        (new Validator())
            ->required($request->body, 'order_code')
            ->enum($request->body, 'event_type', ['PICKED_UP', 'IN_TRANSIT', 'DELIVERY_FAILED', 'DELIVERED', 'RETURNED'], true)
            ->throwIfInvalid('Webhook payload vận chuyển không hợp lệ.');

        $result = $this->fulfillment->handleShippingWebhook($carrier, $request->body, $request->correlationId);
        return Response::success($result, 200, $request->correlationId);
    }

    private function normalizePaymentPayload(string $provider, array $body): array
    {
        if (isset($body['vnp_ResponseCode'])) {
            return [
                'provider'         => $provider,
                'merchant_txn_ref' => (string)($body['vnp_TxnRef'] ?? ''),
                'provider_txn_ref' => (string)($body['vnp_TransactionNo'] ?? ''),
                'order_code'       => (string)($body['order_code'] ?? ''),
                'amount'           => isset($body['vnp_Amount']) ? (int)bcdiv((string)$body['vnp_Amount'], '100', 0) : 0,
                'txn_type'         => 'CHARGE',
                'status'           => ((string)$body['vnp_ResponseCode'] === '00') ? 'SUCCESS' : 'FAILED',
                'paid_at'          => $body['paid_at'] ?? null,
            ];
        }

        return [
            'provider'         => $provider,
            'merchant_txn_ref' => (string)($body['merchant_txn_ref'] ?? ''),
            'provider_txn_ref' => (string)($body['provider_txn_ref'] ?? ''),
            'order_code'       => (string)($body['order_code'] ?? ''),
            'amount'           => $body['amount'] ?? 0,
            'txn_type'         => (string)($body['txn_type'] ?? 'CHARGE'),
            'status'           => (string)($body['status'] ?? ''),
            'paid_at'          => $body['paid_at'] ?? null,
        ];
    }
}
