<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Core\JsonResponse;
use App\Core\Request;
use App\Core\Response;
use App\Core\Validator;
use App\Services\PaymentService;

final class PaymentController
{
    public function __construct(
        private readonly PaymentService $payments = new PaymentService(),
    ) {}

    public function retry(Request $request, array $params): JsonResponse
    {
        (new Validator())
            ->enum($request->body, 'payment_method', ['VNPAY', 'MOMO', 'ZALOPAY', 'CARD'], false)
            ->throwIfInvalid('Phương thức thanh toán không hợp lệ.');

        $orderCode = (string)($params['order_code'] ?? '');
        $method = $request->input('payment_method') !== null ? (string)$request->input('payment_method') : null;

        $data = $this->payments->retryPayment($request->userId(), $orderCode, $method, $request->correlationId);
        return Response::success($data, 200, $request->correlationId);
    }

    public function status(Request $request, array $params): JsonResponse
    {
        $orderCode = (string)($params['order_code'] ?? '');
        $data = $this->payments->getPaymentStatus($request->userId(), $orderCode, $request->correlationId);
        return Response::success($data, 200, $request->correlationId);
    }
}
