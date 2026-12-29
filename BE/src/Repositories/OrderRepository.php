<?php
declare(strict_types=1);

namespace App\Repositories;

use App\Core\Database;
use PDO;

final class OrderRepository
{
    public function create(PDO $pdo, array $data): int
    {
        $sql = 'INSERT INTO orders (
                    order_code, user_id, status, payment_method,
                    subtotal, product_discount_amount, order_voucher_discount,
                    shipping_fee, shipping_voucher_discount, total_amount,
                    shipping_address_snapshot, idempotency_key,
                    carrier_code, payment_expires_at, paid_at
                ) VALUES (
                    :order_code, :user_id, :status, :payment_method,
                    :subtotal, :product_discount_amount, :order_voucher_discount,
                    :shipping_fee, :shipping_voucher_discount, :total_amount,
                    :shipping_address_snapshot, :idempotency_key,
                    :carrier_code, :payment_expires_at, :paid_at
                )';

        $stmt = $pdo->prepare($sql);
        $stmt->execute($data);
        return (int)$pdo->lastInsertId();
    }

    public function findByCode(string $orderCode, ?PDO $pdo = null): ?array
    {
        $conn = $pdo ?? Database::connection();
        $stmt = $conn->prepare('SELECT * FROM orders WHERE order_code = :code LIMIT 1');
        $stmt->execute([':code' => $orderCode]);
        $row = $stmt->fetch();
        return $row ?: null;
    }

    public function findByCodeForUpdate(PDO $pdo, string $orderCode): ?array
    {
        $stmt = $pdo->prepare('SELECT * FROM orders WHERE order_code = :code LIMIT 1 FOR UPDATE');
        $stmt->execute([':code' => $orderCode]);
        $row = $stmt->fetch();
        return $row ?: null;
    }

    public function findById(int $orderId, ?PDO $pdo = null): ?array
    {
        $conn = $pdo ?? Database::connection();
        $stmt = $conn->prepare('SELECT * FROM orders WHERE order_id = :id LIMIT 1');
        $stmt->execute([':id' => $orderId]);
        $row = $stmt->fetch();
        return $row ?: null;
    }

    public function findByIdempotencyKey(int $userId, string $idempotencyKey): ?array
    {
        $stmt = Database::connection()->prepare(
            'SELECT * FROM orders WHERE user_id = :uid AND idempotency_key = :key LIMIT 1'
        );
        $stmt->execute([':uid' => $userId, ':key' => $idempotencyKey]);
        $row = $stmt->fetch();
        return $row ?: null;
    }

    public function updateFields(PDO $pdo, int $orderId, array $fields): void
    {
        if ($fields === []) {
            return;
        }
        $sets = [];
        $params = [':order_id' => $orderId];
        foreach ($fields as $col => $val) {
            $sets[] = "`{$col}` = :f_{$col}";
            $params[":f_{$col}"] = $val;
        }
        $sql = 'UPDATE orders SET ' . implode(', ', $sets) . ' WHERE order_id = :order_id';
        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
    }

    /**
     * @return array{items: array<int, array>, total: int}
     */
    public function listWithFilters(array $filters, int $page, int $pageSize): array
    {
        $pdo = Database::connection();
        $where = ['1 = 1'];
        $params = [];

        if (isset($filters['user_id'])) {
            $where[] = 'o.user_id = :uid';
            $params[':uid'] = (int)$filters['user_id'];
        }
        if (!empty($filters['statuses']) && is_array($filters['statuses'])) {
            $phs = [];
            foreach (array_values($filters['statuses']) as $i => $st) {
                $ph = ":st_{$i}";
                $phs[] = $ph;
                $params[$ph] = $st;
            }
            $where[] = 'o.status IN (' . implode(',', $phs) . ')';
        }
        if (!empty($filters['payment_method'])) {
            $where[] = 'o.payment_method = :pm';
            $params[':pm'] = strtoupper((string)$filters['payment_method']);
        }
        if (!empty($filters['cancel_request_status'])) {
            $where[] = 'o.cancel_request_status = :crs';
            $params[':crs'] = strtoupper((string)$filters['cancel_request_status']);
        }
        if (isset($filters['has_payment_conflict'])) {
            $where[] = 'o.has_payment_conflict = :hpc';
            $params[':hpc'] = (int)$filters['has_payment_conflict'];
        }
        if (!empty($filters['keyword'])) {
            $where[] = '(o.order_code LIKE :kw1 OR o.tracking_code LIKE :kw2)';
            $params[':kw1'] = '%' . $filters['keyword'] . '%';
            $params[':kw2'] = '%' . $filters['keyword'] . '%';
        }
        if (!empty($filters['from_date'])) {
            $where[] = 'o.created_at >= :from_date';
            $params[':from_date'] = $filters['from_date'] . ' 00:00:00';
        }
        if (!empty($filters['to_date'])) {
            $where[] = 'o.created_at <= :to_date';
            $params[':to_date'] = $filters['to_date'] . ' 23:59:59';
        }

        $whereSql = implode(' AND ', $where);
        $countStmt = $pdo->prepare("SELECT COUNT(*) FROM orders o WHERE {$whereSql}");
        $countStmt->execute($params);
        $total = (int)$countStmt->fetchColumn();

        $offset = ($page - 1) * $pageSize;
        $sql = "SELECT
                    o.*,
                    (SELECT COUNT(*) FROM order_items oi WHERE oi.order_id = o.order_id) AS item_count,
                    (SELECT oi2.image_snapshot FROM order_items oi2 WHERE oi2.order_id = o.order_id ORDER BY oi2.item_id ASC LIMIT 1) AS first_thumbnail
                FROM orders o
                WHERE {$whereSql}
                ORDER BY o.created_at DESC, o.order_id DESC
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
     * Lấy tối đa $limit đơn PENDING_PAYMENT đã quá hạn (SKIP LOCKED an toàn đa instance).
     */
    public function lockExpiredPendingPayments(PDO $pdo, int $limit = 100): array
    {
        $stmt = $pdo->prepare(
            "SELECT * FROM orders
             WHERE status = 'PENDING_PAYMENT'
               AND payment_expires_at IS NOT NULL
               AND payment_expires_at < NOW()
             ORDER BY payment_expires_at ASC
             LIMIT :lim
             FOR UPDATE SKIP LOCKED"
        );
        $stmt->bindValue(':lim', $limit, PDO::PARAM_INT);
        $stmt->execute();
        return $stmt->fetchAll();
    }

    public function lockDeliveredForAutoComplete(PDO $pdo, int $days, int $limit = 100): array
    {
        $stmt = $pdo->prepare(
            "SELECT * FROM orders
             WHERE status = 'DELIVERED'
               AND delivered_at IS NOT NULL
               AND delivered_at <= NOW() - INTERVAL :days DAY
             ORDER BY delivered_at ASC
             LIMIT :lim
             FOR UPDATE SKIP LOCKED"
        );
        $stmt->bindValue(':days', $days, PDO::PARAM_INT);
        $stmt->bindValue(':lim', $limit, PDO::PARAM_INT);
        $stmt->execute();
        return $stmt->fetchAll();
    }
}
