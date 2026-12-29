<?php
declare(strict_types=1);

namespace App\Services;

use App\Repositories\OrderRepository;
use App\Repositories\StatusHistoryRepository;
use App\Support\ErrorCatalog;
use PDO;

final class OrderStateMachine
{
    /**
     * Khớp 100% với trigger trg_validate_order_status_transition trong DB_TMDT_MySQL.sql
     */
    private const MATRIX = [
        'PENDING_PAYMENT'      => ['PAID', 'CANCELLED'],
        'PENDING_CONFIRMATION' => ['PROCESSING', 'CANCELLED'],
        'PAID'                 => ['PROCESSING', 'CANCELLED'],
        'PROCESSING'           => ['SHIPPING', 'CANCELLED'],
        'SHIPPING'             => ['DELIVERED', 'FAILED_DELIVERY', 'CANCELLED'],
        'DELIVERED'            => ['COMPLETED', 'REFUNDED'],
        'CANCELLED'            => ['REFUNDED', 'PAID'],
        'FAILED_DELIVERY'      => ['REFUNDED'],
        'COMPLETED'            => [],
        'REFUNDED'             => [],
    ];

    public function __construct(
        private readonly OrderRepository $orders = new OrderRepository(),
        private readonly StatusHistoryRepository $histories = new StatusHistoryRepository(),
    ) {}

    public static function canTransition(string $from, string $to): bool
    {
        return in_array($to, self::MATRIX[$from] ?? [], true);
    }

    public function transition(
        PDO $pdo,
        array $order,
        string $toStatus,
        string $actorType,
        ?string $actorId,
        string $reason,
        ?string $correlationId,
        array $extraFields = []
    ): array {
        $fromStatus = (string)$order['status'];
        if ($fromStatus !== $toStatus && !self::canTransition($fromStatus, $toStatus)) {
            throw ErrorCatalog::invalidStateTransition($fromStatus, $toStatus);
        }

        $fields = array_merge(['status' => $toStatus], $extraFields);
        $this->orders->updateFields($pdo, (int)$order['order_id'], $fields);

        if ($fromStatus !== $toStatus) {
            $this->histories->append(
                $pdo,
                (int)$order['order_id'],
                $fromStatus,
                $toStatus,
                $actorType,
                $actorId,
                $reason,
                $correlationId
            );
        }

        return array_merge($order, $fields);
    }
}
