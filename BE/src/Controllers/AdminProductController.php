<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Core\JsonResponse;
use App\Core\Request;
use App\Core\Response;
use App\Services\ProductAdminService;
use App\Support\ErrorCatalog;

final class AdminProductController
{
    public function __construct(
        private readonly ProductAdminService $service = new ProductAdminService(),
    ) {}

    public function index(Request $request): JsonResponse
    {
        $keyword = $request->queryParam('keyword', '') ?? '';
        $category = $request->queryParam('category', '') ?? '';
        $status = $request->queryParam('status', '') ?? '';
        $page = $request->queryInt('page', 1, 1, 1000);
        $pageSize = $request->queryInt('page_size', 20, 1, 100);

        $res = $this->service->listProducts($keyword, $category, $status, $page, $pageSize);
        return Response::success(
            ['items' => $res['items']],
            200,
            $request->correlationId,
            ['pagination' => $res['pagination']]
        );
    }

    public function show(Request $request, array $params): JsonResponse
    {
        $id = $this->parsePositiveId($params['product_id'] ?? '', 'product_id');
        return Response::success($this->service->getProduct($id), 200, $request->correlationId);
    }

    public function store(Request $request): JsonResponse
    {
        return Response::success($this->service->createProduct($request->body), 201, $request->correlationId);
    }

    public function update(Request $request, array $params): JsonResponse
    {
        $id = $this->parsePositiveId($params['product_id'] ?? '', 'product_id');
        return Response::success($this->service->updateProduct($id, $request->body), 200, $request->correlationId);
    }

    public function destroy(Request $request, array $params): JsonResponse
    {
        $id = $this->parsePositiveId($params['product_id'] ?? '', 'product_id');
        return Response::success($this->service->deleteProduct($id), 200, $request->correlationId);
    }

    public function storeSku(Request $request, array $params): JsonResponse
    {
        $productId = $this->parsePositiveId($params['product_id'] ?? '', 'product_id');
        return Response::success($this->service->createSku($productId, $request->body), 201, $request->correlationId);
    }

    public function updateSku(Request $request, array $params): JsonResponse
    {
        $skuId = $this->parsePositiveId($params['sku_id'] ?? '', 'sku_id');
        return Response::success($this->service->updateSku($skuId, $request->body), 200, $request->correlationId);
    }

    public function destroySku(Request $request, array $params): JsonResponse
    {
        $skuId = $this->parsePositiveId($params['sku_id'] ?? '', 'sku_id');
        return Response::success($this->service->deleteSku($skuId), 200, $request->correlationId);
    }

    private function parsePositiveId(string $raw, string $name): int
    {
        if (!ctype_digit($raw) || (int)$raw <= 0) {
            throw ErrorCatalog::validation("{$name} không hợp lệ.", [$name => 'Phải là số nguyên dương.']);
        }
        return (int)$raw;
    }
}
