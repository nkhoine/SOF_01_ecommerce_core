<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Core\JsonResponse;
use App\Core\Request;
use App\Core\Response;
use App\Core\Validator;
use App\Services\FulfillmentService;

final class WmsController
{
    public function __construct(
        private readonly FulfillmentService $fulfillment = new FulfillmentService(),
    ) {}

    public function orders(Request $request): JsonResponse
    {
        $page = $request->queryInt('page', 1, 1, 1000);
        $pageSize = $request->queryInt('page_size', 20, 1, 100);

        $res = $this->fulfillment->listWmsOrders($request->query, $page, $pageSize);
        return Response::success(
            ['items' => $res['items']],
            200,
            $request->correlationId,
            ['pagination' => $res['pagination']]
        );
    }

    public function confirm(Request $request, array $params): JsonResponse
    {
        (new Validator())
            ->stringMax($request->body, 'warehouse_id', 50, true)
            ->stringMax($request->body, 'pickup_shift', 30, false)
            ->positiveInt($request->body, 'package_weight_grams', false)
            ->stringMax($request->body, 'note', 300, false)
            ->throwIfInvalid('Thông tin xác nhận kho không hợp lệ.');

        $orderCode = (string)($params['order_code'] ?? '');
        $data = $this->fulfillment->confirmOrder($request->authUser ?? [], $orderCode, $request->body, $request->correlationId);
        return Response::success($data, 200, $request->correlationId);
    }

    public function cancelDecision(Request $request, array $params): JsonResponse
    {
        (new Validator())
            ->enum($request->body, 'decision', ['APPROVED', 'REJECTED'], true)
            ->stringMax($request->body, 'reason', 300, true)
            ->throwIfInvalid('Thông tin phê duyệt hủy đơn không hợp lệ.');

        $orderCode = (string)($params['order_code'] ?? '');
        $data = $this->fulfillment->decideCancelRequest(
            $request->authUser ?? [],
            $orderCode,
            (string)$request->input('decision'),
            (string)$request->input('reason'),
            $request->correlationId
        );
        return Response::success($data, 200, $request->correlationId);
    }

    public function confirmReturnStock(Request $request, array $params): JsonResponse
    {
        (new Validator())
            ->enum($request->body, 'condition', ['INTACT', 'DAMAGED', 'LOST'], true)
            ->stringMax($request->body, 'note', 300, false)
            ->throwIfInvalid('Thông tin nhập hoàn kho không hợp lệ.');

        $orderCode = (string)($params['order_code'] ?? '');
        $data = $this->fulfillment->confirmReturnStock(
            $request->authUser ?? [],
            $orderCode,
            (string)$request->input('condition'),
            $request->input('note') !== null ? (string)$request->input('note') : null,
            $request->correlationId
        );
        return Response::success($data, 200, $request->correlationId);
    }
}
