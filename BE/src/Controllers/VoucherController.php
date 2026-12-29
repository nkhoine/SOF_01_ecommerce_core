<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Core\JsonResponse;
use App\Core\Request;
use App\Core\Response;
use App\Core\Validator;
use App\Services\VoucherService;
use App\Support\ErrorCatalog;

final class VoucherController
{
    public function __construct(
        private readonly VoucherService $vouchers = new VoucherService(),
    ) {}

    public function available(Request $request): JsonResponse
    {
        $amountRaw = $request->queryParam('order_merchandise_amount');
        if ($amountRaw === null || $amountRaw === '' || !is_numeric($amountRaw) || (int)$amountRaw < 0) {
            throw ErrorCatalog::validation('Thiếu hoặc sai tham số order_merchandise_amount.', [
                'order_merchandise_amount' => 'Phải là số nguyên không âm.',
            ]);
        }

        $skuIdsRaw = $request->queryParam('sku_ids', '') ?? '';
        $skuIds = [];
        if ($skuIdsRaw !== '') {
            foreach (explode(',', $skuIdsRaw) as $part) {
                $part = trim($part);
                if (ctype_digit($part) && (int)$part > 0) {
                    $skuIds[] = (int)$part;
                }
            }
        }

        $data = $this->vouchers->listAvailable($request->userId(), (int)$amountRaw, $skuIds);
        return Response::success($data, 200, $request->correlationId);
    }
}
