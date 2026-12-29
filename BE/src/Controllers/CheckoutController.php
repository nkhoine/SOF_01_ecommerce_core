<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Core\JsonResponse;
use App\Core\Request;
use App\Core\Response;
use App\Core\Validator;
use App\Gateways\MockCarrierGateway;
use App\Services\CartService;
use App\Services\PricingService;

final class CheckoutController
{
    private const PAYMENT_METHODS = ['COD', 'VNPAY', 'MOMO', 'ZALOPAY', 'CARD'];

    public function __construct(
        private readonly CartService $carts = new CartService(),
        private readonly PricingService $pricing = new PricingService(),
    ) {}

    public function validate(Request $request): JsonResponse
    {
        $v = new Validator();
        $v->nonEmptyArray($request->body, 'items')->throwIfInvalid();

        $items = $request->input('items');
        foreach ($items as $i => $item) {
            if (!is_array($item)) {
                $v->addError("items.{$i}", 'Phần tử phải là object.')->throwIfInvalid();
            }
            $iv = new Validator();
            $iv->positiveInt($item, 'sku_id', true)
                ->positiveInt($item, 'quantity', true)
                ->nonNegativeNumber($item, 'client_unit_price', false)
                ->throwIfInvalid("Dữ liệu item thứ {$i} không hợp lệ.");
        }

        $data = $this->carts->validateCheckout($request->userId(), $items);
        return Response::success($data, 200, $request->correlationId);
    }

    public function preview(Request $request): JsonResponse
    {
        $v = new Validator();
        $v->nonEmptyArray($request->body, 'items')
            ->enum($request->body, 'carrier_code', MockCarrierGateway::SUPPORTED_CARRIERS, true)
            ->enum($request->body, 'payment_method', self::PAYMENT_METHODS, true)
            ->stringMax($request->body, 'order_voucher_code', 50, false)
            ->stringMax($request->body, 'shipping_voucher_code', 50, false)
            ->throwIfInvalid('Dữ liệu xem trước đơn hàng không hợp lệ.');

        $items = $request->input('items');
        foreach ($items as $i => $item) {
            if (!is_array($item)) {
                (new Validator())->addError("items.{$i}", 'Phần tử phải là object.')->throwIfInvalid();
            }
            (new Validator())
                ->positiveInt($item, 'sku_id', true)
                ->positiveInt($item, 'quantity', true)
                ->throwIfInvalid("Dữ liệu item thứ {$i} không hợp lệ.");
        }

        $address = Validator::validateShippingAddress($request->input('shipping_address'));
        $normalized = PricingService::normalizeItems($items);

        $calc = $this->pricing->calculate(
            $request->userId(),
            $normalized,
            $address,
            (string)$request->input('carrier_code'),
            $request->input('order_voucher_code') !== null ? (string)$request->input('order_voucher_code') : null,
            $request->input('shipping_voucher_code') !== null ? (string)$request->input('shipping_voucher_code') : null,
            (string)$request->input('payment_method'),
            null,
            false,
            false
        );

        unset($calc['_sku_map'], $calc['_is_cod_blocked'], $calc['_max_cod_amount']);
        return Response::success($calc, 200, $request->correlationId);
    }
}
