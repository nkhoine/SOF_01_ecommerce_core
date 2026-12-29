<?php
declare(strict_types=1);

namespace App\Repositories;

use App\Core\Database;
use PDO;

final class CartRepository
{
    public function getItemsByUser(int $userId): array
    {
        $sql = "SELECT
                    c.cart_item_id,
                    c.user_id,
                    c.sku_id,
                    c.quantity,
                    s.product_id,
                    s.sku_code,
                    s.variant_attributes,
                    s.thumbnail_url,
                    s.base_price,
                    s.sale_price,
                    s.status AS sku_status,
                    p.product_name,
                    p.status AS product_status,
                    COALESCE(i.available_stock, 0) AS available_stock
                FROM cart_items c
                INNER JOIN product_skus s ON s.sku_id = c.sku_id
                INNER JOIN products p ON p.product_id = s.product_id
                LEFT JOIN inventory i ON i.sku_id = s.sku_id
                WHERE c.user_id = :uid
                ORDER BY c.created_at DESC, c.cart_item_id DESC";

        $stmt = Database::connection()->prepare($sql);
        $stmt->execute([':uid' => $userId]);
        return $stmt->fetchAll();
    }

    public function findItemByUserAndSku(int $userId, int $skuId): ?array
    {
        $stmt = Database::connection()->prepare(
            'SELECT * FROM cart_items WHERE user_id = :uid AND sku_id = :sid LIMIT 1'
        );
        $stmt->execute([':uid' => $userId, ':sid' => $skuId]);
        $row = $stmt->fetch();
        return $row ?: null;
    }

    public function findItemByIdAndUser(int $cartItemId, int $userId): ?array
    {
        $stmt = Database::connection()->prepare(
            'SELECT * FROM cart_items WHERE cart_item_id = :cid AND user_id = :uid LIMIT 1'
        );
        $stmt->execute([':cid' => $cartItemId, ':uid' => $userId]);
        $row = $stmt->fetch();
        return $row ?: null;
    }

    public function upsertAdd(int $userId, int $skuId, int $quantity): int
    {
        $pdo = Database::connection();
        $stmt = $pdo->prepare(
            'INSERT INTO cart_items (user_id, sku_id, quantity)
             VALUES (:uid, :sid, :qty)
             ON DUPLICATE KEY UPDATE quantity = quantity + VALUES(quantity)'
        );
        $stmt->execute([':uid' => $userId, ':sid' => $skuId, ':qty' => $quantity]);

        $item = $this->findItemByUserAndSku($userId, $skuId);
        return (int)($item['cart_item_id'] ?? 0);
    }

    public function updateQuantity(int $cartItemId, int $userId, int $quantity): void
    {
        $stmt = Database::connection()->prepare(
            'UPDATE cart_items SET quantity = :qty WHERE cart_item_id = :cid AND user_id = :uid'
        );
        $stmt->execute([':qty' => $quantity, ':cid' => $cartItemId, ':uid' => $userId]);
    }

    public function deleteItem(int $cartItemId, int $userId): bool
    {
        $stmt = Database::connection()->prepare(
            'DELETE FROM cart_items WHERE cart_item_id = :cid AND user_id = :uid'
        );
        $stmt->execute([':cid' => $cartItemId, ':uid' => $userId]);
        return $stmt->rowCount() > 0;
    }

    /**
     * @param int[] $skuIds
     */
    public function deleteByUserAndSkuIds(PDO $pdo, int $userId, array $skuIds): void
    {
        if ($skuIds === []) {
            return;
        }
        $placeholders = implode(',', array_fill(0, count($skuIds), '?'));
        $params = array_merge([$userId], array_values($skuIds));
        $stmt = $pdo->prepare("DELETE FROM cart_items WHERE user_id = ? AND sku_id IN ({$placeholders})");
        $stmt->execute($params);
    }
}
