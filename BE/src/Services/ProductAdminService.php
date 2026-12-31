<?php
declare(strict_types=1);

namespace App\Services;

use App\Core\ApiException;
use App\Core\Database;
use App\Core\Validator;
use App\Repositories\CategoryRepository;
use App\Repositories\ProductRepository;
use App\Support\ErrorCatalog;
use App\Support\Money;
use PDO;
use PDOException;

final class ProductAdminService
{
    private const STATUSES = ['ACTIVE', 'HIDDEN', 'DISCONTINUED'];

    public function __construct(
        private readonly ProductRepository $products = new ProductRepository(),
        private readonly CategoryRepository $categories = new CategoryRepository(),
    ) {}

    public function listProducts(string $keyword, string $category, string $status, int $page, int $pageSize): array
    {
        $normalizedStatus = strtoupper(trim($status));
        if ($normalizedStatus !== '' && !in_array($normalizedStatus, self::STATUSES, true)) {
            throw ErrorCatalog::validation('status không hợp lệ.', [
                'status' => 'Chỉ chấp nhận ACTIVE, HIDDEN, DISCONTINUED.',
            ]);
        }

        $res = $this->products->listAllForAdmin($keyword, $category, $normalizedStatus, $page, $pageSize);
        $items = array_map([$this, 'formatProduct'], $res['items']);

        return [
            'items'      => $items,
            'pagination' => [
                'page'        => $page,
                'page_size'   => $pageSize,
                'total_items' => $res['total'],
                'total_pages' => (int)ceil($res['total'] / max(1, $pageSize)),
            ],
        ];
    }

    public function getProduct(int $productId): array
    {
        $product = $this->products->findProductByIdForAdmin($productId);
        if ($product === null) {
            throw ErrorCatalog::notFound("Không tìm thấy sản phẩm #{$productId}.");
        }
        return $this->formatProduct($product);
    }

    public function createProduct(array $payload): array
    {
        (new Validator())
            ->stringMax($payload, 'product_name', 255, true)
            ->stringMax($payload, 'slug', 255, false)
            ->stringMax($payload, 'category_name', 100, false)
            ->stringMax($payload, 'description', 5000, false)
            ->enum($payload, 'status', self::STATUSES, false)
            ->throwIfInvalid('Thông tin sản phẩm không hợp lệ.');

        $productName = trim((string)$payload['product_name']);
        $rawSlug = isset($payload['slug']) ? trim((string)$payload['slug']) : '';
        $category = isset($payload['category_name']) && trim((string)$payload['category_name']) !== ''
            ? trim((string)$payload['category_name'])
            : null;
        $categoryId = null;
        if (array_key_exists('category_id', $payload) && $payload['category_id'] !== null && $payload['category_id'] !== '') {
            $cid = (int)$payload['category_id'];
            $catRow = $cid > 0 ? $this->categories->findById($cid) : null;
            if ($catRow === null) {
                throw ErrorCatalog::validation('Danh mục không tồn tại.', ['category_id' => 'category_id không hợp lệ.']);
            }
            $categoryId = $cid;
            $category = (string)$catRow['name'];
        }
        $description = isset($payload['description']) && trim((string)$payload['description']) !== ''
            ? trim((string)$payload['description'])
            : null;
        $status = !empty($payload['status']) ? strtoupper((string)$payload['status']) : 'ACTIVE';

        $skusInput = [];
        if (array_key_exists('skus', $payload)) {
            if (!is_array($payload['skus'])) {
                throw ErrorCatalog::validation('skus phải là mảng.', ['skus' => 'Phải là danh sách SKU.']);
            }
            $seenCodes = [];
            foreach ($payload['skus'] as $idx => $s) {
                if (!is_array($s)) {
                    throw ErrorCatalog::validation("SKU thứ {$idx} không hợp lệ.");
                }
                $validated = $this->validateSkuInput($s, false);
                if (in_array($validated['sku_code'], $seenCodes, true)) {
                    throw new ApiException(409, 'ERR_DUPLICATE_SKU_CODE', "Trùng mã SKU '{$validated['sku_code']}' trong danh sách gửi lên.");
                }
                $seenCodes[] = $validated['sku_code'];
                $skusInput[] = $validated;
            }
        }

        try {
            $productId = Database::transaction(function (PDO $pdo) use (
                $productName, $rawSlug, $category, $categoryId, $description, $status, $skusInput
            ): int {
                if ($rawSlug !== '') {
                    $slug = $this->slugify($rawSlug);
                    if ($this->products->slugExists($slug, null, $pdo)) {
                        throw new ApiException(409, 'ERR_DUPLICATE_SLUG', "Slug '{$slug}' đã tồn tại.");
                    }
                } else {
                    $slug = $this->generateUniqueSlug($productName, null, $pdo);
                }

                $pid = $this->products->createProduct($pdo, [
                    'product_name'  => $productName,
                    'slug'          => $slug,
                    'category_name' => $category,
                    'category_id'   => $categoryId,
                    'description'   => $description,
                    'status'        => $status,
                ]);

                foreach ($skusInput as $skuData) {
                    if ($this->products->skuCodeExists($skuData['sku_code'], null, $pdo)) {
                        throw new ApiException(409, 'ERR_DUPLICATE_SKU_CODE', "Mã SKU '{$skuData['sku_code']}' đã tồn tại.");
                    }
                    $skuId = $this->products->createSku($pdo, [
                        'product_id'         => $pid,
                        'sku_code'           => $skuData['sku_code'],
                        'variant_attributes' => json_encode($skuData['variant_attributes'], JSON_UNESCAPED_UNICODE),
                        'thumbnail_url'      => $skuData['thumbnail_url'],
                        'base_price'         => Money::toDecimal($skuData['base_price']),
                        'sale_price'         => Money::toDecimal($skuData['sale_price']),
                        'weight_grams'       => $skuData['weight_grams'],
                        'dimensions_cm'      => $skuData['dimensions_cm'] !== null ? json_encode($skuData['dimensions_cm']) : null,
                        'status'             => $skuData['status'],
                    ]);
                    $this->products->insertInventory($pdo, $skuId, $skuData['on_hand']);
                }

                return $pid;
            });
        } catch (PDOException $e) {
            $this->rethrowDuplicateKey($e);
            throw $e;
        }

        return $this->getProduct($productId);
    }

    public function updateProduct(int $productId, array $payload): array
    {
        $existing = $this->products->findProductByIdForAdmin($productId);
        if ($existing === null) {
            throw ErrorCatalog::notFound("Không tìm thấy sản phẩm #{$productId}.");
        }

        (new Validator())
            ->stringMax($payload, 'product_name', 255, false)
            ->stringMax($payload, 'slug', 255, false)
            ->stringMax($payload, 'category_name', 100, false)
            ->stringMax($payload, 'description', 5000, false)
            ->enum($payload, 'status', self::STATUSES, false)
            ->throwIfInvalid('Thông tin cập nhật sản phẩm không hợp lệ.');

        $fields = [];
        if (array_key_exists('product_name', $payload)) {
            $name = trim((string)$payload['product_name']);
            if ($name === '') {
                throw ErrorCatalog::validation('product_name không được để trống.', ['product_name' => 'Bắt buộc nhập tên.']);
            }
            $fields['product_name'] = $name;
        }
        if (array_key_exists('category_id', $payload)) {
            if ($payload['category_id'] === null || $payload['category_id'] === '') {
                $fields['category_id'] = null;
                $fields['category_name'] = null;
            } else {
                $cid = (int)$payload['category_id'];
                $catRow = $cid > 0 ? $this->categories->findById($cid) : null;
                if ($catRow === null) {
                    throw ErrorCatalog::validation('Danh mục không tồn tại.', ['category_id' => 'category_id không hợp lệ.']);
                }
                $fields['category_id'] = $cid;
                $fields['category_name'] = (string)$catRow['name'];
            }
        } elseif (array_key_exists('category_name', $payload)) {
            $cat = $payload['category_name'] !== null ? trim((string)$payload['category_name']) : '';
            $fields['category_name'] = $cat !== '' ? $cat : null;
        }
        if (array_key_exists('description', $payload)) {
            $desc = $payload['description'] !== null ? trim((string)$payload['description']) : '';
            $fields['description'] = $desc !== '' ? $desc : null;
        }
        if (array_key_exists('status', $payload) && $payload['status'] !== null && $payload['status'] !== '') {
            $fields['status'] = strtoupper((string)$payload['status']);
        }
        if (array_key_exists('slug', $payload) && $payload['slug'] !== null && trim((string)$payload['slug']) !== '') {
            $slug = $this->slugify((string)$payload['slug']);
            if ($this->products->slugExists($slug, $productId)) {
                throw new ApiException(409, 'ERR_DUPLICATE_SLUG', "Slug '{$slug}' đã tồn tại.");
            }
            $fields['slug'] = $slug;
        }

        try {
            Database::transaction(function (PDO $pdo) use ($productId, $fields): void {
                $this->products->updateProduct($pdo, $productId, $fields);
            });
        } catch (PDOException $e) {
            $this->rethrowDuplicateKey($e);
            throw $e;
        }

        return $this->getProduct($productId);
    }

    public function deleteProduct(int $productId): array
    {
        $existing = $this->products->findProductByIdForAdmin($productId);
        if ($existing === null) {
            throw ErrorCatalog::notFound("Không tìm thấy sản phẩm #{$productId}.");
        }

        Database::transaction(function (PDO $pdo) use ($productId): void {
            $this->products->updateProduct($pdo, $productId, ['status' => 'DISCONTINUED']);
            $this->products->discontinueAllSkusByProduct($pdo, $productId);
        });

        return [
            'product_id'   => $productId,
            'status'       => 'DISCONTINUED',
            'soft_deleted' => true,
        ];
    }

    public function createSku(int $productId, array $payload): array
    {
        $product = $this->products->findProductByIdForAdmin($productId);
        if ($product === null) {
            throw ErrorCatalog::notFound("Không tìm thấy sản phẩm #{$productId}.");
        }

        $skuData = $this->validateSkuInput($payload, false);

        try {
            $skuId = Database::transaction(function (PDO $pdo) use ($productId, $skuData): int {
                if ($this->products->skuCodeExists($skuData['sku_code'], null, $pdo)) {
                    throw new ApiException(409, 'ERR_DUPLICATE_SKU_CODE', "Mã SKU '{$skuData['sku_code']}' đã tồn tại.");
                }
                $id = $this->products->createSku($pdo, [
                    'product_id'         => $productId,
                    'sku_code'           => $skuData['sku_code'],
                    'variant_attributes' => json_encode($skuData['variant_attributes'], JSON_UNESCAPED_UNICODE),
                    'thumbnail_url'      => $skuData['thumbnail_url'],
                    'base_price'         => Money::toDecimal($skuData['base_price']),
                    'sale_price'         => Money::toDecimal($skuData['sale_price']),
                    'weight_grams'       => $skuData['weight_grams'],
                    'dimensions_cm'      => $skuData['dimensions_cm'] !== null ? json_encode($skuData['dimensions_cm']) : null,
                    'status'             => $skuData['status'],
                ]);
                $this->products->insertInventory($pdo, $id, $skuData['on_hand']);
                return $id;
            });
        } catch (PDOException $e) {
            $this->rethrowDuplicateKey($e);
            throw $e;
        }

        $row = $this->products->findSkuWithInventoryById($skuId);
        return $this->formatSku($row ?? []);
    }

    public function updateSku(int $skuId, array $payload): array
    {
        $existing = $this->products->findSkuWithInventoryById($skuId);
        if ($existing === null) {
            throw ErrorCatalog::notFound("Không tìm thấy SKU #{$skuId}.");
        }

        $skuData = $this->validateSkuInput($payload, true);

        $fields = [];
        if (array_key_exists('sku_code', $payload)) {
            if ($this->products->skuCodeExists($skuData['sku_code'], $skuId)) {
                throw new ApiException(409, 'ERR_DUPLICATE_SKU_CODE', "Mã SKU '{$skuData['sku_code']}' đã tồn tại.");
            }
            $fields['sku_code'] = $skuData['sku_code'];
        }
        if (array_key_exists('variant_attributes', $payload)) {
            $fields['variant_attributes'] = json_encode($skuData['variant_attributes'], JSON_UNESCAPED_UNICODE);
        }
        if (array_key_exists('thumbnail_url', $payload)) {
            $fields['thumbnail_url'] = $skuData['thumbnail_url'];
        }
        if (array_key_exists('weight_grams', $payload)) {
            $fields['weight_grams'] = $skuData['weight_grams'];
        }
        if (array_key_exists('dimensions_cm', $payload)) {
            $fields['dimensions_cm'] = $skuData['dimensions_cm'] !== null ? json_encode($skuData['dimensions_cm']) : null;
        }
        if (array_key_exists('status', $payload)) {
            $fields['status'] = $skuData['status'];
        }

        // Kiểm tra chéo sale_price <= base_price kể cả khi chỉ gửi 1 trong 2 giá
        $newBase = array_key_exists('base_price', $payload)
            ? $skuData['base_price']
            : Money::toInt((string)$existing['base_price']);
        $newSale = array_key_exists('sale_price', $payload)
            ? $skuData['sale_price']
            : Money::toInt((string)$existing['sale_price']);

        if ($newSale > $newBase) {
            throw ErrorCatalog::validation('Giá bán (sale_price) không được lớn hơn giá gốc (base_price).', [
                'sale_price' => "sale_price ({$newSale}) phải <= base_price ({$newBase}).",
            ]);
        }
        if (array_key_exists('base_price', $payload)) {
            $fields['base_price'] = Money::toDecimal($newBase);
        }
        if (array_key_exists('sale_price', $payload)) {
            $fields['sale_price'] = Money::toDecimal($newSale);
        }

        try {
            Database::transaction(function (PDO $pdo) use ($skuId, $fields, $payload, $skuData): void {
                if ($fields !== []) {
                    $this->products->updateSku($pdo, $skuId, $fields);
                }
                if (array_key_exists('on_hand', $payload)) {
                    $inv = $this->products->findInventoryBySku($pdo, $skuId, true);
                    if ($inv === null) {
                        $this->products->insertInventory($pdo, $skuId, $skuData['on_hand']);
                    } else {
                        $reserved = (int)$inv['reserved'];
                        if ($skuData['on_hand'] < $reserved) {
                            throw new ApiException(
                                409,
                                'ERR_INVENTORY_BELOW_RESERVED',
                                "Tồn vật lý (on_hand={$skuData['on_hand']}) không được nhỏ hơn số lượng đang giữ chỗ (reserved={$reserved}).",
                                'FIX_INPUT_FIELDS',
                                null,
                                ['on_hand' => $skuData['on_hand'], 'reserved' => $reserved]
                            );
                        }
                        $this->products->updateInventoryOnHand($pdo, $skuId, $skuData['on_hand']);
                    }
                }
            });
        } catch (PDOException $e) {
            $this->rethrowDuplicateKey($e);
            throw $e;
        }

        $row = $this->products->findSkuWithInventoryById($skuId);
        return $this->formatSku($row ?? []);
    }

    public function deleteSku(int $skuId): array
    {
        $existing = $this->products->findSkuById($skuId);
        if ($existing === null) {
            throw ErrorCatalog::notFound("Không tìm thấy SKU #{$skuId}.");
        }

        Database::transaction(function (PDO $pdo) use ($skuId): void {
            $this->products->updateSku($pdo, $skuId, ['status' => 'DISCONTINUED']);
        });

        return [
            'sku_id'       => $skuId,
            'status'       => 'DISCONTINUED',
            'soft_deleted' => true,
        ];
    }

    private function validateSkuInput(array $payload, bool $partial): array
    {
        $v = new Validator();
        $v->stringMax($payload, 'sku_code', 64, !$partial)
            ->nonNegativeNumber($payload, 'base_price', !$partial)
            ->nonNegativeNumber($payload, 'sale_price', !$partial)
            ->nonNegativeNumber($payload, 'weight_grams', false)
            ->nonNegativeNumber($payload, 'on_hand', false)
            ->stringMax($payload, 'thumbnail_url', 500, false)
            ->enum($payload, 'status', self::STATUSES, false)
            ->throwIfInvalid('Thông tin biến thể SKU không hợp lệ.');

        $skuCode = isset($payload['sku_code']) ? strtoupper(trim((string)$payload['sku_code'])) : '';
        $basePrice = isset($payload['base_price']) ? (int)round((float)$payload['base_price']) : 0;
        $salePrice = isset($payload['sale_price']) ? (int)round((float)$payload['sale_price']) : 0;

        if (!$partial && $salePrice > $basePrice) {
            throw ErrorCatalog::validation('Giá bán (sale_price) không được lớn hơn giá gốc (base_price).', [
                'sale_price' => "sale_price ({$salePrice}) phải <= base_price ({$basePrice}).",
            ]);
        }

        $variant = [];
        if (array_key_exists('variant_attributes', $payload)) {
            if (!is_array($payload['variant_attributes'])) {
                throw ErrorCatalog::validation('variant_attributes phải là object JSON.');
            }
            $variant = $payload['variant_attributes'];
        }

        $dimensions = null;
        if (array_key_exists('dimensions_cm', $payload) && $payload['dimensions_cm'] !== null) {
            if (!is_array($payload['dimensions_cm'])) {
                throw ErrorCatalog::validation('dimensions_cm phải là object JSON hoặc null.');
            }
            $dimensions = $payload['dimensions_cm'];
        }

        return [
            'sku_code'           => $skuCode,
            'variant_attributes' => $variant ?: new \stdClass(),
            'thumbnail_url'      => isset($payload['thumbnail_url']) && trim((string)$payload['thumbnail_url']) !== ''
                ? trim((string)$payload['thumbnail_url'])
                : null,
            'base_price'         => $basePrice,
            'sale_price'         => $salePrice,
            'weight_grams'       => isset($payload['weight_grams']) ? max(0, (int)round((float)$payload['weight_grams'])) : 0,
            'dimensions_cm'      => $dimensions,
            'on_hand'            => isset($payload['on_hand']) ? max(0, (int)round((float)$payload['on_hand'])) : 0,
            'status'             => !empty($payload['status']) ? strtoupper((string)$payload['status']) : 'ACTIVE',
        ];
    }

    private function generateUniqueSlug(string $name, ?int $excludeId, PDO $pdo): string
    {
        $base = $this->slugify($name);
        if ($base === '') {
            $base = 'san-pham-' . bin2hex(random_bytes(3));
        }
        $slug = $base;
        $i = 2;
        while ($this->products->slugExists($slug, $excludeId, $pdo)) {
            $slug = "{$base}-{$i}";
            $i++;
        }
        return $slug;
    }

    private function slugify(string $text): string
    {
        $text = trim($text);
        $vn = [
            'à','á','ạ','ả','ã','â','ầ','ấ','ậ','ẩ','ẫ','ă','ằ','ắ','ặ','ẳ','ẵ',
            'è','é','ẹ','ẻ','ẽ','ê','ề','ế','ệ','ể','ễ',
            'ì','í','ị','ỉ','ĩ',
            'ò','ó','ọ','ỏ','õ','ô','ồ','ố','ộ','ổ','ỗ','ơ','ờ','ớ','ợ','ở','ỡ',
            'ù','ú','ụ','ủ','ũ','ư','ừ','ứ','ự','ử','ữ',
            'ỳ','ý','ỵ','ỷ','ỹ','đ',
            'À','Á','Ạ','Ả','Ã','Â','Ầ','Ấ','Ậ','Ẩ','Ẫ','Ă','Ằ','Ắ','Ặ','Ẳ','Ẵ',
            'È','É','Ẹ','Ẻ','Ẽ','Ê','Ề','Ế','Ệ','Ể','Ễ',
            'Ì','Í','Ị','Ỉ','Ĩ',
            'Ò','Ó','Ọ','Ỏ','Õ','Ô','Ồ','Ố','Ộ','Ổ','Ỗ','Ơ','Ờ','Ớ','Ợ','Ở','Ỡ',
            'Ù','Ú','Ụ','Ủ','Ũ','Ư','Ừ','Ứ','Ự','Ử','Ữ',
            'Ỳ','Ý','Ỵ','Ỷ','Ỹ','Đ',
        ];
        $en = [
            'a','a','a','a','a','a','a','a','a','a','a','a','a','a','a','a','a',
            'e','e','e','e','e','e','e','e','e','e','e',
            'i','i','i','i','i',
            'o','o','o','o','o','o','o','o','o','o','o','o','o','o','o','o','o',
            'u','u','u','u','u','u','u','u','u','u','u',
            'y','y','y','y','y','d',
            'a','a','a','a','a','a','a','a','a','a','a','a','a','a','a','a','a',
            'e','e','e','e','e','e','e','e','e','e','e',
            'i','i','i','i','i',
            'o','o','o','o','o','o','o','o','o','o','o','o','o','o','o','o','o',
            'u','u','u','u','u','u','u','u','u','u','u',
            'y','y','y','y','y','d',
        ];
        $text = str_replace($vn, $en, $text);
        $text = strtolower($text);
        $text = preg_replace('/[^a-z0-9]+/', '-', $text) ?? '';
        return trim($text, '-');
    }

    private function formatProduct(array $p): array
    {
        $skus = [];
        foreach (($p['skus'] ?? []) as $s) {
            $skus[] = $this->formatSku($s);
        }
        return [
            'product_id'    => (int)$p['product_id'],
            'product_name'  => (string)$p['product_name'],
            'slug'          => (string)$p['slug'],
            'category_id'   => isset($p['category_id']) && $p['category_id'] !== null ? (int)$p['category_id'] : null,
            'category_name' => $p['category_name'],
            'description'   => $p['description'],
            'status'        => (string)$p['status'],
            'created_at'    => (string)($p['created_at'] ?? ''),
            'updated_at'    => (string)($p['updated_at'] ?? ''),
            'skus'          => $skus,
        ];
    }

    private function formatSku(array $s): array
    {
        return [
            'sku_id'             => (int)$s['sku_id'],
            'product_id'         => (int)$s['product_id'],
            'sku_code'           => (string)$s['sku_code'],
            'variant_attributes' => json_decode((string)$s['variant_attributes'], true) ?: new \stdClass(),
            'thumbnail_url'      => $s['thumbnail_url'],
            'base_price'         => Money::toInt((string)$s['base_price']),
            'sale_price'         => Money::toInt((string)$s['sale_price']),
            'weight_grams'       => (int)$s['weight_grams'],
            'dimensions_cm'      => !empty($s['dimensions_cm']) ? json_decode((string)$s['dimensions_cm'], true) : null,
            'on_hand'            => (int)($s['on_hand'] ?? 0),
            'reserved'           => (int)($s['reserved'] ?? 0),
            'available_stock'    => max(0, (int)($s['available_stock'] ?? 0)),
            'status'             => (string)$s['status'],
        ];
    }

    private function rethrowDuplicateKey(PDOException $e): void
    {
        if ((int)($e->errorInfo[1] ?? 0) !== 1062) {
            return;
        }
        $msg = $e->getMessage();
        if (str_contains($msg, 'uq_products_slug')) {
            throw new ApiException(409, 'ERR_DUPLICATE_SLUG', 'Slug sản phẩm đã tồn tại.');
        }
        if (str_contains($msg, 'uq_skus_code')) {
            throw new ApiException(409, 'ERR_DUPLICATE_SKU_CODE', 'Mã SKU đã tồn tại.');
        }
    }
}
