<?php
declare(strict_types=1);

namespace App\Repositories;

use App\Core\Database;
use PDO;

final class StatusHistoryRepository
{
    /**
     * CHỈ INSERT — bảng order_status_histories có trigger chặn UPDATE/DELETE.
     */
    public function append(
        PDO $pdo,
        int $orderId,
        ?string $fromStatus,
        string $toStatus,
        string $actorType,
        ?string $actorId,
        string $reason,
        ?string $correlationId
    ): void {
        $stmt = $pdo->prepare(
            'INSERT INTO order_status_histories (
                order_id, from_status, to_status, actor_type, actor_id, reason, correlation_id
            ) VALUES (
                :oid, :from_status, :to_status, :actor_type, :actor_id, :reason, :correlation_id
            )'
        );
        $stmt->execute([
            ':oid'            => $orderId,
            ':from_status'    => $fromStatus,
            ':to_status'      => $toStatus,
            ':actor_type'     => $actorType,
            ':actor_id'       => $actorId,
            ':reason'         => $reason,
            ':correlation_id' => $correlationId,
        ]);
    }

    public function findByOrderId(int $orderId, ?PDO $pdo = null): array
    {
        $conn = $pdo ?? Database::connection();
        $stmt = $conn->prepare(
            'SELECT from_status, to_status, actor_type, actor_id, reason, correlation_id, created_at
             FROM order_status_histories
             WHERE order_id = :oid
             ORDER BY created_at ASC, history_id ASC'
        );
        $stmt->execute([':oid' => $orderId]);
        return $stmt->fetchAll();
    }
}
