<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Core\JsonResponse;
use App\Core\Request;
use App\Core\Response;
use App\Core\Validator;
use App\Gateways\MockCarrierGateway;
use App\Services\OrderService;

final class OrderController
{
    private const PAYMENT_METHODS = ['COD', 'VNPAY', 'MOMO', 'ZALOPAY', 'CARD'];

    public function __construct(
        private readonly OrderService $orders = new OrderService(),
    ) {}

    public function store(Request $request): JsonResponse
    {
        $v = new Validator();
        $v->nonEmptyArray($request->body, 'items')
            ->enum($request->body, 'carrier_code', MockCarrierGateway::SUPPORTED_CARRIERS, true)
            ->enum($request->body, 'payment_method', self::PAYMENT_METHODS, true)
            ->nonNegativeNumber($request->body, 'expected_total_amount', true)
            ->stringMax($request->body, 'order_voucher_code', 50, false)
            ->stringMax($request->body, 'shipping_voucher_code', 50, false)
            ->stringMax($request->body, 'note', 500, false)
            ->throwIfInvalid('Dữ liệu tạo đơn hàng không hợp lệ.');

        $items = $request->input('items');
        foreach ($items as $i => $item) {
            if (!is_array($item)) {
                (new Validator())->addError("items.{$i}", 'Phần tử phải là object.')->throwIfInvalid();
            }
            (new Validator())
                ->positiveInt($item, 'sku_id', true)
                ->positiveInt($item, 'quantity', true)
                ->nonNegativeNumber($item, 'client_unit_price', false)
                ->throwIfInvalid("Dữ liệu item thứ {$i} không hợp lệ.");
        }

        $address = Validator::validateShippingAddress($request->input('shipping_address'));
        $payload = $request->body;
        $payload['shipping_address'] = $address;

        $idempotencyKey = (string)$request->header('idempotency-key');
        $res = $this->orders->createOrder($request->userId(), $payload, $idempotencyKey, $request->correlationId);

        return Response::success(
            $res['data'],
            $res['status'],
            $request->correlationId,
            ['idempotency_replayed' => $res['replayed']]
        );
    }

    public function index(Request $request): JsonResponse
    {
        $page = $request->queryInt('page', 1, 1, 1000);
        $pageSize = $request->queryInt('page_size', 20, 1, 100);

        $res = $this->orders->listOrders($request->authUser ?? [], $request->query, $page, $pageSize);
        return Response::success(
            ['items' => $res['items']],
            200,
            $request->correlationId,
            ['pagination' => $res['pagination']]
        );
    }

    public function show(Request $request, array $params): JsonResponse
    {
        $orderCode = (string)($params['order_code'] ?? '');
        $data = $this->orders->getOrderDetail($request->authUser ?? [], $orderCode);
        return Response::success($data, 200, $request->correlationId);
    }

    public function cancel(Request $request, array $params): JsonResponse
    {
        (new Validator())
            ->stringMax($request->body, 'reason_code', 60, true)
            ->stringMax($request->body, 'reason_detail', 300, false)
            ->throwIfInvalid('Vui lòng chọn lý do hủy đơn.');

        $orderCode = (string)($params['order_code'] ?? '');
        $res = $this->orders->cancelOrder(
            $request->userId(),
            $orderCode,
            (string)$request->input('reason_code'),
            $request->input('reason_detail') !== null ? (string)$request->input('reason_detail') : null,
            $request->correlationId
        );

        return Response::success($res['data'], $res['status'], $request->correlationId);
    }

    public function confirmReceived(Request $request, array $params): JsonResponse
    {
        $orderCode = (string)($params['order_code'] ?? '');
        $data = $this->orders->confirmReceived($request->userId(), $orderCode, $request->correlationId);
        return Response::success($data, 200, $request->correlationId);
    }
}
