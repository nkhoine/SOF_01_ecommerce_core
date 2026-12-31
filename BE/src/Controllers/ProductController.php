<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Core\JsonResponse;
use App\Core\Request;
use App\Core\Response;
use App\Repositories\CategoryRepository;
use App\Repositories\ProductRepository;
use App\Support\ErrorCatalog;
use App\Support\Money;

final class ProductController
{
    public function __construct(
        private readonly ProductRepository $products = new ProductRepository(),
        private readonly CategoryRepository $categories = new CategoryRepository(),
    ) {}

    public function index(Request $request): JsonResponse
    {
        $keyword = $request->queryParam('keyword', '') ?? '';
        $category = $request->queryParam('category', '') ?? '';
        $page = $request->queryInt('page', 1, 1, 1000);
        $pageSize = $request->queryInt('page_size', 20, 1, 100);

        $res = $this->products->listActive($keyword, $category, $page, $pageSize);
        $items = array_map(static fn(array $p): array => [
            'product_id'            => (int)$p['product_id'],
            'product_name'          => (string)$p['product_name'],
            'slug'                  => (string)$p['slug'],
            'category_name'         => $p['category_name'],
            'description'           => $p['description'],
            'min_sale_price'        => $p['min_sale_price'] !== null ? Money::toInt((string)$p['min_sale_price']) : 0,
            'max_sale_price'        => $p['max_sale_price'] !== null ? Money::toInt((string)$p['max_sale_price']) : 0,
            'thumbnail_url'         => $p['thumbnail_url'],
            'total_available_stock' => max(0, (int)$p['total_available_stock']),
        ], $res['items']);

        return Response::success(
            ['items' => $items],
            200,
            $request->correlationId,
            [
                'pagination' => [
                    'page'        => $page,
                    'page_size'   => $pageSize,
                    'total_items' => $res['total'],
                    'total_pages' => (int)ceil($res['total'] / max(1, $pageSize)),
                ],
            ]
        );
    }

    public function categories(Request $request): JsonResponse
    {
        $rows = $this->categories->listActive();
        $items = array_map(static fn(array $c): string => (string)$c['name'], $rows);
        return Response::success(['items' => $items], 200, $request->correlationId);
    }

    public function related(Request $request, array $params): JsonResponse
    {
        $slugOrId = (string)($params['id'] ?? '');
        $limit = $request->queryInt('limit', 4, 1, 12);

        $product = $this->products->findActiveBySlugOrId($slugOrId);
        if ($product === null) {
            throw ErrorCatalog::notFound('Không tìm thấy sản phẩm.');
        }

        $currentMinPrice = 0;
        if (!empty($product['skus'])) {
            $prices = array_map(static fn(array $s): int => Money::toInt((string)$s['sale_price']), $product['skus']);
            $currentMinPrice = min($prices);
        }

        $rows = $this->products->findRelated(
            (int)$product['product_id'],
            $product['category_name'] !== null ? (string)$product['category_name'] : null,
            (string)$product['product_name'],
            $currentMinPrice,
            $limit
        );

        $items = array_map(static fn(array $p): array => [
            'product_id'            => (int)$p['product_id'],
            'product_name'          => (string)$p['product_name'],
            'slug'                  => (string)$p['slug'],
            'category_name'         => $p['category_name'],
            'description'           => $p['description'],
            'min_sale_price'        => $p['min_sale_price'] !== null ? Money::toInt((string)$p['min_sale_price']) : 0,
            'max_sale_price'        => $p['max_sale_price'] !== null ? Money::toInt((string)$p['max_sale_price']) : 0,
            'thumbnail_url'         => $p['thumbnail_url'],
            'total_available_stock' => max(0, (int)$p['total_available_stock']),
        ], $rows);

        return Response::success(['items' => $items], 200, $request->correlationId);
    }

    public function show(Request $request, array $params): JsonResponse
    {
        $slugOrId = (string)($params['id'] ?? '');
        $product = $this->products->findActiveBySlugOrId($slugOrId);
        if ($product === null) {
            throw ErrorCatalog::notFound('Không tìm thấy sản phẩm.');
        }

        $skus = array_map(static fn(array $s): array => [
            'sku_id'             => (int)$s['sku_id'],
            'product_id'         => (int)$s['product_id'],
            'sku_code'           => (string)$s['sku_code'],
            'variant_attributes' => json_decode((string)$s['variant_attributes'], true) ?: new \stdClass(),
            'thumbnail_url'      => $s['thumbnail_url'],
            'base_price'         => Money::toInt((string)$s['base_price']),
            'sale_price'         => Money::toInt((string)$s['sale_price']),
            'weight_grams'       => (int)$s['weight_grams'],
            'dimensions_cm'      => $s['dimensions_cm'] ? json_decode((string)$s['dimensions_cm'], true) : null,
            'available_stock'    => max(0, (int)$s['available_stock']),
            'status'             => (string)$s['status'],
        ], $product['skus']);

        return Response::success([
            'product_id'    => (int)$product['product_id'],
            'product_name'  => (string)$product['product_name'],
            'slug'          => (string)$product['slug'],
            'category_name' => $product['category_name'],
            'description'   => $product['description'],
            'status'        => (string)$product['status'],
            'skus'          => $skus,
        ], 200, $request->correlationId);
    }
}
