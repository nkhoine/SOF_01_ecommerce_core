<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Core\JsonResponse;
use App\Core\Request;
use App\Core\Response;
use App\Core\Validator;
use App\Services\CartService;
use App\Support\ErrorCatalog;

final class CartController
{
    public function __construct(
        private readonly CartService $carts = new CartService(),
    ) {}

    public function index(Request $request): JsonResponse
    {
        $data = $this->carts->getCart($request->userId());
        return Response::success($data, 200, $request->correlationId);
    }

    public function store(Request $request): JsonResponse
    {
        (new Validator())
            ->positiveInt($request->body, 'sku_id', true)
            ->positiveInt($request->body, 'quantity', true)
            ->throwIfInvalid('Thông tin sản phẩm thêm vào giỏ không hợp lệ.');

        $data = $this->carts->addItem(
            $request->userId(),
            (int)$request->input('sku_id'),
            (int)$request->input('quantity')
        );
        return Response::success($data, 201, $request->correlationId);
    }

    public function update(Request $request, array $params): JsonResponse
    {
        $cartItemId = (int)($params['cart_item_id'] ?? 0);
        if ($cartItemId <= 0) {
            throw ErrorCatalog::validation('cart_item_id không hợp lệ.');
        }

        (new Validator())
            ->positiveInt($request->body, 'quantity', true)
            ->throwIfInvalid('Số lượng không hợp lệ.');

        $data = $this->carts->updateItem($request->userId(), $cartItemId, (int)$request->input('quantity'));
        return Response::success($data, 200, $request->correlationId);
    }

    public function destroy(Request $request, array $params): JsonResponse
    {
        $cartItemId = (int)($params['cart_item_id'] ?? 0);
        if ($cartItemId <= 0) {
            throw ErrorCatalog::validation('cart_item_id không hợp lệ.');
        }

        $data = $this->carts->deleteItem($request->userId(), $cartItemId);
        return Response::success($data, 200, $request->correlationId);
    }
}
