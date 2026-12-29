<?php
declare(strict_types=1);

namespace App\Repositories;

use App\Core\Database;
use App\Support\Money;
use PDO;

final class VoucherRepository
{
    public function findAllActive(): array
    {
        $stmt = Database::connection()->query(
            'SELECT * FROM vouchers
             WHERE is_active = 1 AND NOW() BETWEEN start_at AND end_at
             ORDER BY voucher_scope ASC, min_order_value ASC, voucher_id ASC'
        );
        return $stmt->fetchAll();
    }

    public function findByCode(string $code, ?PDO $pdo = null): ?array
    {
        $conn = $pdo ?? Database::connection();
        $stmt = $conn->prepare('SELECT * FROM vouchers WHERE code = :code LIMIT 1');
        $stmt->execute([':code' => $code]);
        $row = $stmt->fetch();
        return $row ?: null;
    }

    public function countUserActiveUsages(int $voucherId, int $userId, ?PDO $pdo = null, bool $forUpdate = false): int
    {
        $conn = $pdo ?? Database::connection();
        $lock = $forUpdate ? ' FOR UPDATE' : '';
        $stmt = $conn->prepare(
            "SELECT COUNT(*) FROM voucher_usages
             WHERE voucher_id = :vid AND user_id = :uid AND status IN ('RESERVED', 'USED'){$lock}"
        );
        $stmt->execute([':vid' => $voucherId, ':uid' => $userId]);
        return (int)$stmt->fetchColumn();
    }

    public function incrementUsedAtomic(PDO $pdo, int $voucherId): bool
    {
        $stmt = $pdo->prepare(
            'UPDATE vouchers
             SET used_count = used_count + 1
             WHERE voucher_id = :vid
               AND used_count < usage_limit
               AND is_active = 1
               AND NOW() BETWEEN start_at AND end_at'
        );
        $stmt->execute([':vid' => $voucherId]);
        return $stmt->rowCount() === 1;
    }

    public function decrementUsedAtomic(PDO $pdo, int $voucherId): void
    {
        $stmt = $pdo->prepare(
            'UPDATE vouchers
             SET used_count = GREATEST(0, CAST(used_count AS SIGNED) - 1)
             WHERE voucher_id = :vid'
        );
        $stmt->execute([':vid' => $voucherId]);
    }

    public function insertUsage(
        PDO $pdo,
        int $voucherId,
        int $userId,
        int $orderId,
        string $scope,
        int $discountApplied,
        string $status
    ): void {
        $stmt = $pdo->prepare(
            'INSERT INTO voucher_usages (voucher_id, user_id, order_id, voucher_scope, discount_applied, status)
             VALUES (:vid, :uid, :oid, :scope, :disc, :status)'
        );
        $stmt->execute([
            ':vid'    => $voucherId,
            ':uid'    => $userId,
            ':oid'    => $orderId,
            ':scope'  => $scope,
            ':disc'   => Money::toDecimal($discountApplied),
            ':status' => $status,
        ]);
    }

    public function findUsagesByOrder(PDO $pdo, int $orderId): array
    {
        $stmt = $pdo->prepare('SELECT * FROM voucher_usages WHERE order_id = :oid');
        $stmt->execute([':oid' => $orderId]);
        return $stmt->fetchAll();
    }

    public function markUsagesUsedByOrder(PDO $pdo, int $orderId): void
    {
        $stmt = $pdo->prepare(
            "UPDATE voucher_usages SET status = 'USED' WHERE order_id = :oid AND status = 'RESERVED'"
        );
        $stmt->execute([':oid' => $orderId]);
    }

    /**
     * Trả về danh sách voucher_code đã release.
     * @return string[]
     */
    public function releaseUsagesByOrder(PDO $pdo, int $orderId): array
    {
        $stmt = $pdo->prepare(
            "SELECT vu.usage_id, vu.voucher_id, v.code
             FROM voucher_usages vu
             INNER JOIN vouchers v ON v.voucher_id = vu.voucher_id
             WHERE vu.order_id = :oid AND vu.status IN ('RESERVED', 'USED')
             FOR UPDATE"
        );
        $stmt->execute([':oid' => $orderId]);
        $usages = $stmt->fetchAll();

        $codes = [];
        $upd = $pdo->prepare("UPDATE voucher_usages SET status = 'RELEASED' WHERE usage_id = :id");
        foreach ($usages as $u) {
            $upd->execute([':id' => (int)$u['usage_id']]);
            $this->decrementUsedAtomic($pdo, (int)$u['voucher_id']);
            $codes[] = (string)$u['code'];
        }
        return $codes;
    }

    public function findById(int $voucherId): ?array
    {
        $stmt = Database::connection()->prepare('SELECT * FROM vouchers WHERE voucher_id = :id LIMIT 1');
        $stmt->execute([':id' => $voucherId]);
        $row = $stmt->fetch();
        return $row ?: null;
    }

    public function codeExists(string $code, ?int $excludeId = null): bool
    {
        if ($excludeId !== null) {
            $stmt = Database::connection()->prepare('SELECT 1 FROM vouchers WHERE code = :code AND voucher_id <> :id LIMIT 1');
            $stmt->execute([':code' => $code, ':id' => $excludeId]);
        } else {
            $stmt = Database::connection()->prepare('SELECT 1 FROM vouchers WHERE code = :code LIMIT 1');
            $stmt->execute([':code' => $code]);
        }
        return $stmt->fetchColumn() !== false;
    }

    /**
     * @return array{items: array<int, array>, total: int}
     */
    public function listForAdmin(string $scope, ?int $isActive, string $keyword, int $page, int $pageSize): array
    {
        $pdo = Database::connection();
        $where = ['1 = 1'];
        $params = [];

        if ($scope !== '') {
            $where[] = 'voucher_scope = :scope';
            $params[':scope'] = strtoupper($scope);
        }
        if ($isActive !== null) {
            $where[] = 'is_active = :active';
            $params[':active'] = $isActive;
        }
        if ($keyword !== '') {
            $where[] = 'code LIKE :kw';
            $params[':kw'] = '%' . $keyword . '%';
        }

        $whereSql = implode(' AND ', $where);
        $countStmt = $pdo->prepare("SELECT COUNT(*) FROM vouchers WHERE {$whereSql}");
        $countStmt->execute($params);
        $total = (int)$countStmt->fetchColumn();

        $offset = ($page - 1) * $pageSize;
        $stmt = $pdo->prepare(
            "SELECT * FROM vouchers WHERE {$whereSql} ORDER BY voucher_id DESC LIMIT :limit OFFSET :offset"
        );
        foreach ($params as $k => $v) {
            $stmt->bindValue($k, $v);
        }
        $stmt->bindValue(':limit', $pageSize, PDO::PARAM_INT);
        $stmt->bindValue(':offset', $offset, PDO::PARAM_INT);
        $stmt->execute();

        return ['items' => $stmt->fetchAll(), 'total' => $total];
    }

    public function create(array $data): int
    {
        $stmt = Database::connection()->prepare(
            'INSERT INTO vouchers (
                code, voucher_scope, discount_type, discount_value, min_order_value,
                max_discount, usage_limit, used_count, per_user_limit, applicable_rules,
                start_at, end_at, is_active
            ) VALUES (
                :code, :voucher_scope, :discount_type, :discount_value, :min_order_value,
                :max_discount, :usage_limit, 0, :per_user_limit, :applicable_rules,
                :start_at, :end_at, :is_active
            )'
        );
        $stmt->execute($data);
        return (int)Database::connection()->lastInsertId();
    }

    public function update(int $voucherId, array $fields): void
    {
        if ($fields === []) {
            return;
        }
        $sets = [];
        $params = [':id' => $voucherId];
        foreach ($fields as $col => $val) {
            $sets[] = "`{$col}` = :f_{$col}";
            $params[":f_{$col}"] = $val;
        }
        $sql = 'UPDATE vouchers SET ' . implode(', ', $sets) . ' WHERE voucher_id = :id';
        Database::connection()->prepare($sql)->execute($params);
    }
}
