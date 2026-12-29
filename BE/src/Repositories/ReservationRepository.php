<?php
declare(strict_types=1);

namespace App\Repositories;

use PDO;

final class ReservationRepository
{
    public function bulkInsert(PDO $pdo, int $orderId, array $items, ?string $expiresAt): void
    {
        $stmt = $pdo->prepare(
            "INSERT INTO inventory_reservations (order_id, sku_id, quantity, status, expires_at)
             VALUES (:oid, :sid, :qty, 'LOCKED', :exp)"
        );
        foreach ($items as $item) {
            $stmt->execute([
                ':oid' => $orderId,
                ':sid' => (int)$item['sku_id'],
                ':qty' => (int)$item['quantity'],
                ':exp' => $expiresAt,
            ]);
        }
    }

    public function findByOrderId(PDO $pdo, int $orderId, bool $forUpdate = false): array
    {
        $lock = $forUpdate ? ' FOR UPDATE' : '';
        $stmt = $pdo->prepare(
            "SELECT * FROM inventory_reservations WHERE order_id = :oid ORDER BY sku_id ASC{$lock}"
        );
        $stmt->execute([':oid' => $orderId]);
        return $stmt->fetchAll();
    }

    public function updateStatusByOrder(PDO $pdo, int $orderId, string $status): void
    {
        $stmt = $pdo->prepare(
            'UPDATE inventory_reservations SET status = :st, expires_at = NULL WHERE order_id = :oid'
        );
        $stmt->execute([':st' => $status, ':oid' => $orderId]);
    }

    public function clearExpiryByOrder(PDO $pdo, int $orderId): void
    {
        $stmt = $pdo->prepare(
            "UPDATE inventory_reservations SET expires_at = NULL WHERE order_id = :oid AND status = 'LOCKED'"
        );
        $stmt->execute([':oid' => $orderId]);
    }

    public function relockByOrder(PDO $pdo, int $orderId): void
    {
        $stmt = $pdo->prepare(
            "UPDATE inventory_reservations SET status = 'LOCKED', expires_at = NULL WHERE order_id = :oid"
        );
        $stmt->execute([':oid' => $orderId]);
    }
}
