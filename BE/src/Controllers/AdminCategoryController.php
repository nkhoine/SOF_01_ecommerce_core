<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Core\ApiException;
use App\Core\JsonResponse;
use App\Core\Request;
use App\Core\Response;
use App\Core\Validator;
use App\Repositories\CategoryRepository;
use App\Support\ErrorCatalog;

final class AdminCategoryController
{
    public function __construct(
        private readonly CategoryRepository $categories = new CategoryRepository(),
    ) {}

    public function index(Request $request): JsonResponse
    {
        $rows = $this->categories->listAll();
        $items = array_map(static fn(array $c): array => [
            'category_id'   => (int)$c['category_id'],
            'name'          => (string)$c['name'],
            'slug'          => (string)$c['slug'],
            'description'   => $c['description'],
            'is_active'     => (int)$c['is_active'] === 1,
            'product_count' => (int)($c['product_count'] ?? 0),
            'created_at'    => (string)($c['created_at'] ?? ''),
            'updated_at'    => (string)($c['updated_at'] ?? ''),
        ], $rows);

        return Response::success(['items' => $items], 200, $request->correlationId);
    }

    public function store(Request $request): JsonResponse
    {
        $payload = $request->body;
        (new Validator())
            ->stringMax($payload, 'name', 120, true)
            ->stringMax($payload, 'slug', 140, false)
            ->stringMax($payload, 'description', 255, false)
            ->throwIfInvalid('Thông tin danh mục không hợp lệ.');

        $name = trim((string)$payload['name']);
        if ($this->categories->nameExists($name)) {
            throw new ApiException(409, 'ERR_DUPLICATE_CATEGORY_NAME', "Danh mục '{$name}' đã tồn tại.");
        }

        $rawSlug = isset($payload['slug']) ? trim((string)$payload['slug']) : '';
        if ($rawSlug !== '') {
            $slug = $this->slugify($rawSlug);
            if ($this->categories->slugExists($slug)) {
                throw new ApiException(409, 'ERR_DUPLICATE_CATEGORY_SLUG', "Slug danh mục '{$slug}' đã tồn tại.");
            }
        } else {
            $slug = $this->generateUniqueSlug($name);
        }

        $description = isset($payload['description']) && trim((string)$payload['description']) !== ''
            ? trim((string)$payload['description'])
            : null;
        $isActive = array_key_exists('is_active', $payload) ? ((bool)$payload['is_active'] ? 1 : 0) : 1;

        $id = $this->categories->create([
            'name'        => $name,
            'slug'        => $slug,
            'description' => $description,
            'is_active'   => $isActive,
        ]);

        $created = $this->categories->findById($id);
        return Response::success($this->format($created ?? []), 201, $request->correlationId);
    }

    public function update(Request $request, array $params): JsonResponse
    {
        $id = $this->parsePositiveId($params['category_id'] ?? '', 'category_id');
        $existing = $this->categories->findById($id);
        if ($existing === null) {
            throw ErrorCatalog::notFound("Không tìm thấy danh mục #{$id}.");
        }

        $payload = $request->body;
        (new Validator())
            ->stringMax($payload, 'name', 120, false)
            ->stringMax($payload, 'slug', 140, false)
            ->stringMax($payload, 'description', 255, false)
            ->throwIfInvalid('Thông tin cập nhật danh mục không hợp lệ.');

        $fields = [];
        if (array_key_exists('name', $payload)) {
            $name = trim((string)$payload['name']);
            if ($name === '') {
                throw ErrorCatalog::validation('Tên danh mục không được để trống.', ['name' => 'Bắt buộc nhập tên.']);
            }
            if ($this->categories->nameExists($name, $id)) {
                throw new ApiException(409, 'ERR_DUPLICATE_CATEGORY_NAME', "Danh mục '{$name}' đã tồn tại.");
            }
            $fields['name'] = $name;
        }
        if (array_key_exists('slug', $payload) && $payload['slug'] !== null && trim((string)$payload['slug']) !== '') {
            $slug = $this->slugify((string)$payload['slug']);
            if ($this->categories->slugExists($slug, $id)) {
                throw new ApiException(409, 'ERR_DUPLICATE_CATEGORY_SLUG', "Slug danh mục '{$slug}' đã tồn tại.");
            }
            $fields['slug'] = $slug;
        }
        if (array_key_exists('description', $payload)) {
            $desc = $payload['description'] !== null ? trim((string)$payload['description']) : '';
            $fields['description'] = $desc !== '' ? $desc : null;
        }
        if (array_key_exists('is_active', $payload)) {
            $fields['is_active'] = (bool)$payload['is_active'] ? 1 : 0;
        }

        $this->categories->update($id, $fields);
        $updated = $this->categories->findById($id);
        return Response::success($this->format($updated ?? []), 200, $request->correlationId);
    }

    public function destroy(Request $request, array $params): JsonResponse
    {
        $id = $this->parsePositiveId($params['category_id'] ?? '', 'category_id');
        $existing = $this->categories->findById($id);
        if ($existing === null) {
            throw ErrorCatalog::notFound("Không tìm thấy danh mục #{$id}.");
        }

        $count = $this->categories->countProducts($id);
        if ($count > 0) {
            throw new ApiException(
                409,
                'ERR_CATEGORY_IN_USE',
                "Không thể xóa danh mục đang có {$count} sản phẩm. Vui lòng tắt trạng thái hoạt động (is_active = 0) thay vì xóa."
            );
        }

        $this->categories->delete($id);
        return Response::success([
            'category_id' => $id,
            'deleted'     => true,
        ], 200, $request->correlationId);
    }

    private function format(array $c): array
    {
        return [
            'category_id'   => (int)$c['category_id'],
            'name'          => (string)$c['name'],
            'slug'          => (string)$c['slug'],
            'description'   => $c['description'],
            'is_active'     => (int)$c['is_active'] === 1,
            'product_count' => $this->categories->countProducts((int)$c['category_id']),
            'created_at'    => (string)($c['created_at'] ?? ''),
            'updated_at'    => (string)($c['updated_at'] ?? ''),
        ];
    }

    private function generateUniqueSlug(string $name): string
    {
        $base = $this->slugify($name);
        if ($base === '') {
            $base = 'danh-muc-' . bin2hex(random_bytes(3));
        }
        $slug = $base;
        $i = 2;
        while ($this->categories->slugExists($slug)) {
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

    private function parsePositiveId(string $raw, string $name): int
    {
        if (!ctype_digit($raw) || (int)$raw <= 0) {
            throw ErrorCatalog::validation("{$name} không hợp lệ.", [$name => 'Phải là số nguyên dương.']);
        }
        return (int)$raw;
    }
}
