<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Core\JsonResponse;
use App\Core\Request;
use App\Core\Response;
use App\Services\ImageUploadService;
use App\Support\ErrorCatalog;

final class SkuImageController
{
    public function __construct(
        private readonly ImageUploadService $uploader = new ImageUploadService(),
    ) {}

    public function upload(Request $request, array $params): JsonResponse
    {
        $rawId = (string)($params['sku_id'] ?? '');
        if (!ctype_digit($rawId) || (int)$rawId <= 0) {
            throw ErrorCatalog::validation('sku_id không hợp lệ.', [
                'sku_id' => 'Phải là số nguyên dương.',
            ]);
        }

        $data = $this->uploader->uploadSkuImage((int)$rawId, $request->file('image'));
        return Response::success($data, 200, $request->correlationId);
    }
}
