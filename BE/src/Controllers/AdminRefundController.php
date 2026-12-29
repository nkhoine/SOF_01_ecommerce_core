<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Core\Database;
use App\Core\JsonResponse;
use App\Core\Request;
use App\Core\Response;
use App\Core\Validator;
use App\Repositories\OrderRepository;
use App\Services\RefundService;
use App\Support\ErrorCatalog;
use App\Support\Money;
use PDO;

final class AdminRefundController
{
    public function __construct(
        private readonly OrderRepository $orders = new OrderRepository(),
        private readonly RefundService $refunds = new RefundService(),
    ) {}

    public function store(Request $request, array $params): JsonResponse
    {
        (new Validator())
            ->positiveInt($request->body, 'amount', true)
            ->stringMax($request->body, 'reason', 300, true)
            ->throwIfInvalid('Thông tin hoàn tiền không hợp lệ.');

        $orderCode = (string)($params['order_code'] ?? '');
        $amount = Money::toInt((string)(int)$request->input('amount'));
        $reason = (string)$request->input('reason');
        $actorId = (string)$request->userId();

        $refund = Database::transaction(function (PDO $pdo) use ($orderCode, $amount, $reason, $actorId, $request): array {
            $order = $this->orders->findByCodeForUpdate($pdo, $orderCode);
            if ($order === null) {
                throw ErrorCatalog::notFound('Không tìm thấy đơn hàng.');
            }
            return $this->refunds->initiateRefund($pdo, $order, $amount, $reason, 'SYSTEM', $actorId, $request->correlationId);
        });

        return Response::success($refund, 201, $request->correlationId);
    }
}
