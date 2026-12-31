<?php
declare(strict_types=1);

namespace App\Repositories;

use App\Core\Database;
use PDO;

final class ProductRepository
{
    /**
     * @return array{items: array<int, array>, total: int}
     */
    public function listActive(string $keyword, string $category, int $page, int $pageSize): array
    {
        $pdo = Database::connection();
        $where = ["p.status = 'ACTIVE'"];
        $params = [];

        if ($keyword !== '') {
            $where[] = '(p.product_name LIKE :kw OR p.description LIKE :kw2)';
            $params[':kw'] = '%' . $keyword . '%';
            $params[':kw2'] = '%' . $keyword . '%';
        }
        if ($category !== '') {
            $where[] = 'p.category_name = :cat';
            $params[':cat'] = $category;
        }

        $whereSql = implode(' AND ', $where);

        $countStmt = $pdo->prepare("SELECT COUNT(*) FROM products p WHERE {$whereSql}");
        $countStmt->execute($params);
        $total = (int)$countStmt->fetchColumn();

        $offset = ($page - 1) * $pageSize;
        $sql = "SELECT
                    p.product_id,
                    p.product_name,
                    p.slug,
                    p.category_name,
                    p.description,
                    p.status,
                    MIN(CASE WHEN s.status = 'ACTIVE' THEN s.sale_price END) AS min_sale_price,
                    MAX(CASE WHEN s.status = 'ACTIVE' THEN s.sale_price END) AS max_sale_price,
                    MIN(CASE WHEN s.status = 'ACTIVE' THEN s.thumbnail_url END) AS thumbnail_url,
                    COALESCE(SUM(CASE WHEN s.status = 'ACTIVE' THEN i.available_stock ELSE 0 END), 0) AS total_available_stock
                FROM products p
                LEFT JOIN product_skus s ON s.product_id = p.product_id
                LEFT JOIN inventory i ON i.sku_id = s.sku_id
                WHERE {$whereSql}
                GROUP BY p.product_id
                ORDER BY p.product_id ASC
                LIMIT :limit OFFSET :offset";

        $stmt = $pdo->prepare($sql);
        foreach ($params as $k => $v) {
            $stmt->bindValue($k, $v);
        }
        $stmt->bindValue(':limit', $pageSize, PDO::PARAM_INT);
        $stmt->bindValue(':offset', $offset, PDO::PARAM_INT);
        $stmt->execute();

        return ['items' => $stmt->fetchAll(), 'total' => $total];
    }

    /**
     * @return string[]
     */
    public function listDistinctCategories(bool $onlyActive = true): array
    {
        $sql = $onlyActive
            ? "SELECT DISTINCT category_name FROM products WHERE status = 'ACTIVE' AND category_name IS NOT NULL AND TRIM(category_name) <> '' ORDER BY category_name ASC"
            : "SELECT DISTINCT category_name FROM products WHERE category_name IS NOT NULL AND TRIM(category_name) <> '' ORDER BY category_name ASC";
        $stmt = Database::connection()->query($sql);
        return array_values(array_map('strval', $stmt->fetchAll(PDO::FETCH_COLUMN)));
    }

    public function findActiveBySlugOrId(string $slugOrId): ?array
    {
        $pdo = Database::connection();
        if (ctype_digit($slugOrId)) {
            $stmt = $pdo->prepare("SELECT * FROM products WHERE product_id = :id AND status = 'ACTIVE' LIMIT 1");
            $stmt->execute([':id' => (int)$slugOrId]);
        } else {
            $stmt = $pdo->prepare("SELECT * FROM products WHERE slug = :slug AND status = 'ACTIVE' LIMIT 1");
            $stmt->execute([':slug' => $slugOrId]);
        }
        $product = $stmt->fetch();
        if (!$product) {
            return null;
        }

        $skuStmt = $pdo->prepare(
            "SELECT
                s.sku_id, s.product_id, s.sku_code, s.variant_attributes, s.thumbnail_url,
                s.base_price, s.sale_price, s.weight_grams, s.dimensions_cm, s.status,
                COALESCE(i.available_stock, 0) AS available_stock
             FROM product_skus s
             LEFT JOIN inventory i ON i.sku_id = s.sku_id
             WHERE s.product_id = :pid AND s.status = 'ACTIVE'
             ORDER BY s.sku_id ASC"
        );
        $skuStmt->execute([':pid' => (int)$product['product_id']]);
        $product['skus'] = $skuStmt->fetchAll();

        return $product;
    }

    /**
     * @param int[] $skuIds
     * @return array<int, array> keyed by sku_id
     */
    public function findSkusWithInventory(array $skuIds, ?PDO $pdo = null): array
    {
        if ($skuIds === []) {
            return [];
        }
        $conn = $pdo ?? Database::connection();
        $skuIds = array_values(array_unique(array_map('intval', $skuIds)));
        $placeholders = implode(',', array_fill(0, count($skuIds), '?'));

        $sql = "SELECT
                    s.sku_id, s.product_id, s.sku_code, s.variant_attributes, s.thumbnail_url,
                    s.base_price, s.sale_price, s.weight_grams, s.dimensions_cm, s.status AS sku_status,
                    p.product_name, p.category_name, p.status AS product_status,
                    COALESCE(i.on_hand, 0) AS on_hand,
                    COALESCE(i.reserved, 0) AS reserved,
                    COALESCE(i.available_stock, 0) AS available_stock
                FROM product_skus s
                INNER JOIN products p ON p.product_id = s.product_id
                LEFT JOIN inventory i ON i.sku_id = s.sku_id
                WHERE s.sku_id IN ({$placeholders})";

        $stmt = $conn->prepare($sql);
        $stmt->execute($skuIds);

        $map = [];
        foreach ($stmt->fetchAll() as $row) {
            $map[(int)$row['sku_id']] = $row;
        }
        return $map;
    }

    public function findSkuById(int $skuId): ?array
    {
        $stmt = Database::connection()->prepare(
            'SELECT sku_id, product_id, sku_code, thumbnail_url, status
             FROM product_skus
             WHERE sku_id = :id
             LIMIT 1'
        );
        $stmt->execute([':id' => $skuId]);
        $row = $stmt->fetch();
        return $row ?: null;
    }

    public function findSkuByCode(string $skuCode): ?array
    {
        $stmt = Database::connection()->prepare(
            'SELECT sku_id, product_id, sku_code, thumbnail_url, status
             FROM product_skus
             WHERE UPPER(sku_code) = UPPER(:code)
             LIMIT 1'
        );
        $stmt->execute([':code' => trim($skuCode)]);
        $row = $stmt->fetch();
        return $row ?: null;
    }

    public function updateSkuThumbnail(int $skuId, string $thumbnailUrl): void
    {
        $stmt = Database::connection()->prepare(
            'UPDATE product_skus SET thumbnail_url = :url WHERE sku_id = :id'
        );
        $stmt->execute([
            ':url' => $thumbnailUrl,
            ':id'  => $skuId,
        ]);
    }

    /**
     * @return array{items: array<int, array>, total: int}
     */
    public function listAllForAdmin(string $keyword, string $category, string $status, int $page, int $pageSize): array
    {
        $pdo = Database::connection();
        $where = ['1 = 1'];
        $params = [];

        if ($keyword !== '') {
            $where[] = '(p.product_name LIKE :kw OR p.slug LIKE :kw2 OR EXISTS (SELECT 1 FROM product_skus sx WHERE sx.product_id = p.product_id AND sx.sku_code LIKE :kw3))';
            $like = '%' . $keyword . '%';
            $params[':kw'] = $like;
            $params[':kw2'] = $like;
            $params[':kw3'] = $like;
        }
        if ($category !== '') {
            $where[] = 'p.category_name = :cat';
            $params[':cat'] = $category;
        }
        if ($status !== '') {
            $where[] = 'p.status = :st';
            $params[':st'] = $status;
        }

        $whereSql = implode(' AND ', $where);
        $countStmt = $pdo->prepare("SELECT COUNT(*) FROM products p WHERE {$whereSql}");
        $countStmt->execute($params);
        $total = (int)$countStmt->fetchColumn();

        $offset = ($page - 1) * $pageSize;
        $sql = "SELECT p.* FROM products p WHERE {$whereSql} ORDER BY p.product_id DESC LIMIT :limit OFFSET :offset";
        $stmt = $pdo->prepare($sql);
        foreach ($params as $k => $v) {
            $stmt->bindValue($k, $v);
        }
        $stmt->bindValue(':limit', $pageSize, PDO::PARAM_INT);
        $stmt->bindValue(':offset', $offset, PDO::PARAM_INT);
        $stmt->execute();
        $products = $stmt->fetchAll();

        if ($products !== []) {
            $pids = array_map(static fn(array $r): int => (int)$r['product_id'], $products);
            $phs = implode(',', array_fill(0, count($pids), '?'));
            $skuStmt = $pdo->prepare(
                "SELECT s.*,
                        COALESCE(i.on_hand, 0) AS on_hand,
                        COALESCE(i.reserved, 0) AS reserved,
                        COALESCE(i.available_stock, 0) AS available_stock
                 FROM product_skus s
                 LEFT JOIN inventory i ON i.sku_id = s.sku_id
                 WHERE s.product_id IN ({$phs})
                 ORDER BY s.sku_id ASC"
            );
            $skuStmt->execute($pids);
            $grouped = [];
            foreach ($skuStmt->fetchAll() as $s) {
                $grouped[(int)$s['product_id']][] = $s;
            }
            foreach ($products as &$p) {
                $p['skus'] = $grouped[(int)$p['product_id']] ?? [];
            }
            unset($p);
        }

        return ['items' => $products, 'total' => $total];
    }

    public function findProductByIdForAdmin(int $productId, ?PDO $pdo = null): ?array
    {
        $conn = $pdo ?? Database::connection();
        $stmt = $conn->prepare('SELECT * FROM products WHERE product_id = :id LIMIT 1');
        $stmt->execute([':id' => $productId]);
        $product = $stmt->fetch();
        if (!$product) {
            return null;
        }

        $skuStmt = $conn->prepare(
            'SELECT s.*,
                    COALESCE(i.on_hand, 0) AS on_hand,
                    COALESCE(i.reserved, 0) AS reserved,
                    COALESCE(i.available_stock, 0) AS available_stock
             FROM product_skus s
             LEFT JOIN inventory i ON i.sku_id = s.sku_id
             WHERE s.product_id = :pid
             ORDER BY s.sku_id ASC'
        );
        $skuStmt->execute([':pid' => $productId]);
        $product['skus'] = $skuStmt->fetchAll();

        return $product;
    }

    public function slugExists(string $slug, ?int $excludeProductId = null, ?PDO $pdo = null): bool
    {
        $conn = $pdo ?? Database::connection();
        if ($excludeProductId !== null) {
            $stmt = $conn->prepare('SELECT 1 FROM products WHERE slug = :slug AND product_id <> :id LIMIT 1');
            $stmt->execute([':slug' => $slug, ':id' => $excludeProductId]);
        } else {
            $stmt = $conn->prepare('SELECT 1 FROM products WHERE slug = :slug LIMIT 1');
            $stmt->execute([':slug' => $slug]);
        }
        return $stmt->fetchColumn() !== false;
    }

    public function skuCodeExists(string $skuCode, ?int $excludeSkuId = null, ?PDO $pdo = null): bool
    {
        $conn = $pdo ?? Database::connection();
        if ($excludeSkuId !== null) {
            $stmt = $conn->prepare('SELECT 1 FROM product_skus WHERE sku_code = :code AND sku_id <> :id LIMIT 1');
            $stmt->execute([':code' => $skuCode, ':id' => $excludeSkuId]);
        } else {
            $stmt = $conn->prepare('SELECT 1 FROM product_skus WHERE sku_code = :code LIMIT 1');
            $stmt->execute([':code' => $skuCode]);
        }
        return $stmt->fetchColumn() !== false;
    }

    public function createProduct(PDO $pdo, array $data): int
    {
        $stmt = $pdo->prepare(
            'INSERT INTO products (product_name, slug, category_name, category_id, description, status)
             VALUES (:name, :slug, :cat, :cat_id, :desc, :status)'
        );
        $stmt->execute([
            ':name'   => $data['product_name'],
            ':slug'   => $data['slug'],
            ':cat'    => $data['category_name'],
            ':cat_id' => $data['category_id'] ?? null,
            ':desc'   => $data['description'],
            ':status' => $data['status'],
        ]);
        return (int)$pdo->lastInsertId();
    }

    public function updateProduct(PDO $pdo, int $productId, array $fields): void
    {
        if ($fields === []) {
            return;
        }
        $sets = [];
        $params = [':pid' => $productId];
        foreach ($fields as $col => $val) {
            $sets[] = "`{$col}` = :f_{$col}";
            $params[":f_{$col}"] = $val;
        }
        $sql = 'UPDATE products SET ' . implode(', ', $sets) . ' WHERE product_id = :pid';
        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
    }

    public function discontinueAllSkusByProduct(PDO $pdo, int $productId): void
    {
        $stmt = $pdo->prepare("UPDATE product_skus SET status = 'DISCONTINUED' WHERE product_id = :pid");
        $stmt->execute([':pid' => $productId]);
    }

    public function createSku(PDO $pdo, array $data): int
    {
        $stmt = $pdo->prepare(
            'INSERT INTO product_skus (
                product_id, sku_code, variant_attributes, thumbnail_url,
                base_price, sale_price, weight_grams, dimensions_cm, status
            ) VALUES (
                :product_id, :sku_code, :variant_attributes, :thumbnail_url,
                :base_price, :sale_price, :weight_grams, :dimensions_cm, :status
            )'
        );
        $stmt->execute([
            ':product_id'         => $data['product_id'],
            ':sku_code'           => $data['sku_code'],
            ':variant_attributes' => $data['variant_attributes'],
            ':thumbnail_url'      => $data['thumbnail_url'],
            ':base_price'         => $data['base_price'],
            ':sale_price'         => $data['sale_price'],
            ':weight_grams'       => $data['weight_grams'],
            ':dimensions_cm'      => $data['dimensions_cm'],
            ':status'             => $data['status'],
        ]);
        return (int)$pdo->lastInsertId();
    }

    public function updateSku(PDO $pdo, int $skuId, array $fields): void
    {
        if ($fields === []) {
            return;
        }
        $sets = [];
        $params = [':sid' => $skuId];
        foreach ($fields as $col => $val) {
            $sets[] = "`{$col}` = :f_{$col}";
            $params[":f_{$col}"] = $val;
        }
        $sql = 'UPDATE product_skus SET ' . implode(', ', $sets) . ' WHERE sku_id = :sid';
        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
    }

    public function insertInventory(PDO $pdo, int $skuId, int $onHand): void
    {
        $stmt = $pdo->prepare('INSERT INTO inventory (sku_id, on_hand, reserved) VALUES (:sid, :on_hand, 0)');
        $stmt->execute([':sid' => $skuId, ':on_hand' => $onHand]);
    }

    public function findInventoryBySku(PDO $pdo, int $skuId, bool $forUpdate = false): ?array
    {
        $lock = $forUpdate ? ' FOR UPDATE' : '';
        $stmt = $pdo->prepare("SELECT sku_id, on_hand, reserved, available_stock FROM inventory WHERE sku_id = :sid LIMIT 1{$lock}");
        $stmt->execute([':sid' => $skuId]);
        $row = $stmt->fetch();
        return $row ?: null;
    }

    public function updateInventoryOnHand(PDO $pdo, int $skuId, int $onHand): void
    {
        $stmt = $pdo->prepare('UPDATE inventory SET on_hand = :on_hand WHERE sku_id = :sid');
        $stmt->execute([':on_hand' => $onHand, ':sid' => $skuId]);
    }

    /**
     * Tìm sản phẩm tương tự theo Phương án 2:
     * 1. Ưu tiên cùng category_name và còn hàng
     * 2. Chấm điểm trùng từ khóa trong product_name (loại stopword)
     * 3. Tie-breaker: còn hàng > độ gần giá > product_id DESC
     * 4. Fallback: bù thêm sản phẩm ACTIVE còn hàng khác danh mục nếu chưa đủ $limit
     *
     * @return array<int, array>
     */
    public function findRelated(
        int $productId,
        ?string $categoryName,
        string $productName,
        int $currentMinPrice,
        int $limit = 4
    ): array {
        $pdo = Database::connection();
        $sql = "SELECT
                    p.product_id,
                    p.product_name,
                    p.slug,
                    p.category_name,
                    p.description,
                    p.status,
                    MIN(CASE WHEN s.status = 'ACTIVE' THEN s.sale_price END) AS min_sale_price,
                    MAX(CASE WHEN s.status = 'ACTIVE' THEN s.sale_price END) AS max_sale_price,
                    MIN(CASE WHEN s.status = 'ACTIVE' THEN s.thumbnail_url END) AS thumbnail_url,
                    COALESCE(SUM(CASE WHEN s.status = 'ACTIVE' THEN i.available_stock ELSE 0 END), 0) AS total_available_stock
                FROM products p
                LEFT JOIN product_skus s ON s.product_id = p.product_id
                LEFT JOIN inventory i ON i.sku_id = s.sku_id
                WHERE p.status = 'ACTIVE' AND p.product_id != :current_id
                GROUP BY p.product_id";

        $stmt = $pdo->prepare($sql);
        $stmt->bindValue(':current_id', $productId, PDO::PARAM_INT);
        $stmt->execute();
        $candidates = $stmt->fetchAll();

        if ($candidates === []) {
            return [];
        }

        $targetKeywords = self::extractKeywords($productName);
        $normTargetCat = $categoryName !== null ? mb_strtolower(trim($categoryName), 'UTF-8') : '';

        $sameCat = [];
        $otherCat = [];

        foreach ($candidates as $row) {
            $rowCat = $row['category_name'] !== null ? mb_strtolower(trim((string)$row['category_name']), 'UTF-8') : '';
            $isSameCat = $normTargetCat !== '' && $rowCat === $normTargetCat;
            $inStock = (int)$row['total_available_stock'] > 0 ? 1 : 0;
            $rowKeywords = self::extractKeywords((string)$row['product_name']);
            $keywordMatches = count(array_intersect($targetKeywords, $rowKeywords));
            $rowMinPrice = $row['min_sale_price'] !== null ? (int)round((float)$row['min_sale_price']) : 0;
            $priceDiff = abs($rowMinPrice - $currentMinPrice);

            $entry = [
                'row'             => $row,
                'in_stock'        => $inStock,
                'keyword_matches' => $keywordMatches,
                'price_diff'      => $priceDiff,
                'product_id'      => (int)$row['product_id'],
            ];

            if ($isSameCat) {
                $sameCat[] = $entry;
            } else {
                $otherCat[] = $entry;
            }
        }

        $sorter = static function (array $a, array $b): int {
            if ($a['keyword_matches'] !== $b['keyword_matches']) {
                return $b['keyword_matches'] <=> $a['keyword_matches'];
            }
            if ($a['in_stock'] !== $b['in_stock']) {
                return $b['in_stock'] <=> $a['in_stock'];
            }
            if ($a['price_diff'] !== $b['price_diff']) {
                return $a['price_diff'] <=> $b['price_diff'];
            }
            return $b['product_id'] <=> $a['product_id'];
        };

        usort($sameCat, $sorter);
        usort($otherCat, $sorter);

        $selected = array_slice($sameCat, 0, $limit);
        if (count($selected) < $limit) {
            $needed = $limit - count($selected);
            $fallback = array_values(array_filter($otherCat, static fn(array $e): bool => $e['in_stock'] === 1));
            $selected = array_merge($selected, array_slice($fallback, 0, $needed));
        }

        return array_map(static fn(array $e): array => $e['row'], $selected);
    }

    /**
     * @return string[]
     */
    private static function extractKeywords(string $text): array
    {
        static $stopwords = [
            'và', 'va', 'cho', 'của', 'cua', 'với', 'voi', 'các', 'cac', 'là', 'la',
            'có', 'co', 'trong', 'một', 'mot', 'những', 'nhung', 'từ', 'tu', 'đến', 'den',
            'the', 'with', 'for', 'and', 'from', 'new', 'in', 'of', 'to', 'a', 'an',
        ];

        $lower = mb_strtolower($text, 'UTF-8');
        $clean = preg_replace('/[^\p{L}\p{N}\s]+/u', ' ', $lower) ?? $lower;
        $tokens = preg_split('/\s+/u', trim($clean)) ?: [];

        $keywords = [];
        foreach ($tokens as $tok) {
            if (mb_strlen($tok, 'UTF-8') < 2) {
                continue;
            }
            if (in_array($tok, $stopwords, true)) {
                continue;
            }
            $keywords[$tok] = true;
        }
        return array_keys($keywords);
    }

    public function findSkuWithInventoryById(int $skuId, ?PDO $pdo = null): ?array
    {
        $conn = $pdo ?? Database::connection();
        $stmt = $conn->prepare(
            'SELECT s.*,
                    COALESCE(i.on_hand, 0) AS on_hand,
                    COALESCE(i.reserved, 0) AS reserved,
                    COALESCE(i.available_stock, 0) AS available_stock
             FROM product_skus s
             LEFT JOIN inventory i ON i.sku_id = s.sku_id
             WHERE s.sku_id = :sid
             LIMIT 1'
        );
        $stmt->execute([':sid' => $skuId]);
        $row = $stmt->fetch();
        return $row ?: null;
    }
}
