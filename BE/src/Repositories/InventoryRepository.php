<?php
declare(strict_types=1);

namespace App\Repositories;

use PDO;

final class InventoryRepository
{
    /**
     * Khóa giữ chỗ nguyên tử chống overselling. Trả về true nếu giữ được.
     */
    public function reserveAtomic(PDO $pdo, int $skuId, int $qty): bool
    {
        $stmt = $pdo->prepare(
            'UPDATE inventory
             SET reserved = reserved + :qty
             WHERE sku_id = :sku_id AND (CAST(on_hand AS SIGNED) - CAST(reserved AS SIGNED)) >= :qty_check'
        );
        $stmt->execute([
            ':qty'       => $qty,
            ':sku_id'    => $skuId,
            ':qty_check' => $qty,
        ]);
        return $stmt->rowCount() === 1;
    }

    /**
     * Giải phóng tồn giữ chỗ (CANCELLED / PAYMENT_TIMEOUT / FAILED_DELIVERY INTACT).
     */
    public function releaseReserved(PDO $pdo, int $skuId, int $qty): void
    {
        $stmt = $pdo->prepare(
            'UPDATE inventory
             SET reserved = GREATEST(0, CAST(reserved AS SIGNED) - :qty)
             WHERE sku_id = :sku_id'
        );
        $stmt->execute([':qty' => $qty, ':sku_id' => $skuId]);
    }

    /**
     * Trừ đồng thời on_hand & reserved khi giao thành công (DELIVERED) hoặc hàng hoàn hư hỏng/thất lạc.
     */
    public function deductOnHandAndReserved(PDO $pdo, int $skuId, int $qty): void
    {
        $stmt = $pdo->prepare(
            'UPDATE inventory
             SET on_hand  = GREATEST(0, CAST(on_hand AS SIGNED) - :qty1),
                 reserved = GREATEST(0, CAST(reserved AS SIGNED) - :qty2)
             WHERE sku_id = :sku_id'
        );
        $stmt->execute([':qty1' => $qty, ':qty2' => $qty, ':sku_id' => $skuId]);
    }

    public function getAvailableStock(PDO $pdo, int $skuId): int
    {
        $stmt = $pdo->prepare('SELECT available_stock FROM inventory WHERE sku_id = :sku_id LIMIT 1');
        $stmt->execute([':sku_id' => $skuId]);
        $val = $stmt->fetchColumn();
        return $val === false ? 0 : (int)$val;
    }
}
