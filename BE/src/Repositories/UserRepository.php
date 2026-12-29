<?php
declare(strict_types=1);

namespace App\Repositories;

use App\Core\Database;
use PDO;

final class UserRepository
{
    public function findByEmail(string $email): ?array
    {
        $stmt = Database::connection()->prepare('SELECT * FROM users WHERE email = :email LIMIT 1');
        $stmt->execute([':email' => $email]);
        $row = $stmt->fetch();
        return $row ?: null;
    }

    public function findById(int $userId, ?PDO $pdo = null): ?array
    {
        $conn = $pdo ?? Database::connection();
        $stmt = $conn->prepare('SELECT * FROM users WHERE user_id = :id LIMIT 1');
        $stmt->execute([':id' => $userId]);
        $row = $stmt->fetch();
        return $row ?: null;
    }

    public function incrementFailedDelivery(PDO $pdo, int $userId, int $blockThreshold): array
    {
        $stmt = $pdo->prepare(
            'UPDATE users
             SET failed_delivery_count = failed_delivery_count + 1,
                 is_cod_blocked = CASE WHEN failed_delivery_count + 1 >= :threshold THEN 1 ELSE is_cod_blocked END
             WHERE user_id = :id'
        );
        $stmt->execute([
            ':threshold' => $blockThreshold,
            ':id'        => $userId,
        ]);

        return $this->findById($userId, $pdo) ?? [];
    }

    public function create(array $data): int
    {
        $stmt = Database::connection()->prepare(
            'INSERT INTO users (email, phone, password_hash, full_name, role, saved_addresses, is_cod_blocked, failed_delivery_count, is_active)
             VALUES (:email, :phone, :password_hash, :full_name, :role, :saved_addresses, 0, 0, 1)'
        );
        $stmt->execute([
            ':email'           => $data['email'],
            ':phone'           => $data['phone'],
            ':password_hash'   => $data['password_hash'],
            ':full_name'       => $data['full_name'],
            ':role'            => $data['role'] ?? 'BUYER',
            ':saved_addresses' => $data['saved_addresses'] ?? null,
        ]);
        return (int)Database::connection()->lastInsertId();
    }

    public function updateProfile(int $userId, array $fields): void
    {
        if ($fields === []) {
            return;
        }
        $sets = [];
        $params = [':id' => $userId];
        foreach ($fields as $col => $val) {
            $sets[] = "`{$col}` = :f_{$col}";
            $params[":f_{$col}"] = $val;
        }
        $sql = 'UPDATE users SET ' . implode(', ', $sets) . ' WHERE user_id = :id';
        Database::connection()->prepare($sql)->execute($params);
    }

    public function updatePassword(int $userId, string $passwordHash): void
    {
        $stmt = Database::connection()->prepare(
            'UPDATE users SET password_hash = :hash WHERE user_id = :id'
        );
        $stmt->execute([':hash' => $passwordHash, ':id' => $userId]);
    }

    public function updateSavedAddresses(int $userId, array $addresses): void
    {
        $stmt = Database::connection()->prepare(
            'UPDATE users SET saved_addresses = :addr WHERE user_id = :id'
        );
        $stmt->execute([
            ':addr' => json_encode(array_values($addresses), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
            ':id'   => $userId,
        ]);
    }

    /**
     * @return array{items: array<int, array>, total: int}
     */
    public function listForAdmin(string $role, ?int $isCodBlocked, string $keyword, int $page, int $pageSize): array
    {
        $pdo = Database::connection();
        $where = ['1 = 1'];
        $params = [];

        if ($role !== '') {
            $where[] = 'role = :role';
            $params[':role'] = strtoupper($role);
        }
        if ($isCodBlocked !== null) {
            $where[] = 'is_cod_blocked = :blocked';
            $params[':blocked'] = $isCodBlocked;
        }
        if ($keyword !== '') {
            $where[] = '(email LIKE :kw1 OR full_name LIKE :kw2 OR phone LIKE :kw3)';
            $like = '%' . $keyword . '%';
            $params[':kw1'] = $like;
            $params[':kw2'] = $like;
            $params[':kw3'] = $like;
        }

        $whereSql = implode(' AND ', $where);
        $countStmt = $pdo->prepare("SELECT COUNT(*) FROM users WHERE {$whereSql}");
        $countStmt->execute($params);
        $total = (int)$countStmt->fetchColumn();

        $offset = ($page - 1) * $pageSize;
        $stmt = $pdo->prepare(
            "SELECT user_id, email, phone, full_name, role, is_cod_blocked, failed_delivery_count, is_active, created_at, updated_at
             FROM users
             WHERE {$whereSql}
             ORDER BY user_id ASC
             LIMIT :limit OFFSET :offset"
        );
        foreach ($params as $k => $v) {
            $stmt->bindValue($k, $v);
        }
        $stmt->bindValue(':limit', $pageSize, PDO::PARAM_INT);
        $stmt->bindValue(':offset', $offset, PDO::PARAM_INT);
        $stmt->execute();

        return ['items' => $stmt->fetchAll(), 'total' => $total];
    }
}
