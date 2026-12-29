<?php
declare(strict_types=1);

namespace App\Repositories;

use App\Core\Database;
use PDO;

final class OrderItemRepository
{
    public function bulkInsert(PDO $pdo, int $orderId, array $items): void
    {
        $stmt = $pdo->prepare(
            'INSERT INTO order_items (
                order_id, product_id, sku_id,
                product_name_snapshot, variant_snapshot, image_snapshot,
                original_price, unit_price, quantity
            ) VALUES (
                :order_id, :product_id, :sku_id,
                :product_name_snapshot, :variant_snapshot, :image_snapshot,
                :original_price, :unit_price, :quantity
            )'
        );

        foreach ($items as $item) {
            $stmt->execute([
                ':order_id'              => $orderId,
                ':product_id'            => $item['product_id'],
                ':sku_id'                => $item['sku_id'],
                ':product_name_snapshot' => $item['product_name_snapshot'],
                ':variant_snapshot'      => $item['variant_snapshot'],
                ':image_snapshot'        => $item['image_snapshot'],
                ':original_price'        => $item['original_price'],
                ':unit_price'            => $item['unit_price'],
                ':quantity'              => $item['quantity'],
            ]);
        }
    }

    public function findByOrderId(int $orderId, ?PDO $pdo = null): array
    {
        $conn = $pdo ?? Database::connection();
        $stmt = $conn->prepare('SELECT * FROM order_items WHERE order_id = :oid ORDER BY item_id ASC');
        $stmt->execute([':oid' => $orderId]);
        return $stmt->fetchAll();
    }
}
