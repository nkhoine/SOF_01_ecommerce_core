<?php
declare(strict_types=1);

namespace App\Repositories;

use App\Core\Database;
use PDO;

final class CategoryRepository
{
    /**
     * @return array<int, array>
     */
    public function listAll(): array
    {
        $sql = 'SELECT c.*,
                       (SELECT COUNT(*) FROM products p WHERE p.category_id = c.category_id) AS product_count
                FROM categories c
                ORDER BY c.category_id DESC';
        return Database::connection()->query($sql)->fetchAll();
    }

    /**
     * @return array<int, array>
     */
    public function listActive(): array
    {
        $sql = 'SELECT category_id, name, slug, description, is_active, created_at, updated_at
                FROM categories
                WHERE is_active = 1
                ORDER BY name ASC';
        return Database::connection()->query($sql)->fetchAll();
    }

    public function findById(int $id, ?PDO $pdo = null): ?array
    {
        $conn = $pdo ?? Database::connection();
        $stmt = $conn->prepare('SELECT * FROM categories WHERE category_id = :id LIMIT 1');
        $stmt->execute([':id' => $id]);
        $row = $stmt->fetch();
        return $row ?: null;
    }

    public function nameExists(string $name, ?int $excludeId = null, ?PDO $pdo = null): bool
    {
        $conn = $pdo ?? Database::connection();
        if ($excludeId !== null) {
            $stmt = $conn->prepare('SELECT 1 FROM categories WHERE name = :name AND category_id != :id LIMIT 1');
            $stmt->execute([':name' => $name, ':id' => $excludeId]);
        } else {
            $stmt = $conn->prepare('SELECT 1 FROM categories WHERE name = :name LIMIT 1');
            $stmt->execute([':name' => $name]);
        }
        return (bool)$stmt->fetchColumn();
    }

    public function slugExists(string $slug, ?int $excludeId = null, ?PDO $pdo = null): bool
    {
        $conn = $pdo ?? Database::connection();
        if ($excludeId !== null) {
            $stmt = $conn->prepare('SELECT 1 FROM categories WHERE slug = :slug AND category_id != :id LIMIT 1');
            $stmt->execute([':slug' => $slug, ':id' => $excludeId]);
        } else {
            $stmt = $conn->prepare('SELECT 1 FROM categories WHERE slug = :slug LIMIT 1');
            $stmt->execute([':slug' => $slug]);
        }
        return (bool)$stmt->fetchColumn();
    }

    public function create(array $data): int
    {
        $pdo = Database::connection();
        $stmt = $pdo->prepare(
            'INSERT INTO categories (name, slug, description, is_active)
             VALUES (:name, :slug, :description, :is_active)'
        );
        $stmt->execute([
            ':name'        => $data['name'],
            ':slug'        => $data['slug'],
            ':description' => $data['description'],
            ':is_active'   => $data['is_active'],
        ]);
        return (int)$pdo->lastInsertId();
    }

    public function update(int $id, array $fields): void
    {
        if ($fields === []) {
            return;
        }
        $sets = [];
        $params = [':id' => $id];
        foreach ($fields as $col => $val) {
            $sets[] = "`{$col}` = :f_{$col}";
            $params[":f_{$col}"] = $val;
        }
        $sql = 'UPDATE categories SET ' . implode(', ', $sets) . ' WHERE category_id = :id';
        $stmt = Database::connection()->prepare($sql);
        $stmt->execute($params);
    }

    public function delete(int $id): void
    {
        $stmt = Database::connection()->prepare('DELETE FROM categories WHERE category_id = :id');
        $stmt->execute([':id' => $id]);
    }

    public function countProducts(int $id): int
    {
        $stmt = Database::connection()->prepare('SELECT COUNT(*) FROM products WHERE category_id = :id');
        $stmt->execute([':id' => $id]);
        return (int)$stmt->fetchColumn();
    }
}
