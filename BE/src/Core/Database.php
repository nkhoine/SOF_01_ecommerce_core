<?php
declare(strict_types=1);

namespace App\Core;

use PDO;
use PDOException;
use Throwable;

final class Database
{
    private static ?PDO $pdo = null;

    public static function connection(): PDO
    {
        if (self::$pdo === null) {
            $dsn = sprintf(
                'mysql:host=%s;port=%s;dbname=%s;charset=utf8mb4',
                Config::get('DB_HOST', '127.0.0.1'),
                Config::get('DB_PORT', '3307'),
                Config::get('DB_NAME', 'ecommerce_core')
            );

            self::$pdo = new PDO(
                $dsn,
                Config::get('DB_USER', 'devuser'),
                Config::get('DB_PASS', 'devpassword'),
                [
                    PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
                    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                    PDO::ATTR_EMULATE_PREPARES   => false,
                    PDO::ATTR_STRINGIFY_FETCHES  => false,
                ]
            );

            self::$pdo->exec("SET time_zone = '+07:00'");
        }

        return self::$pdo;
    }

    /**
     * Chạy callback bên trong DB transaction với retry deadlock (1213) / lock wait timeout (1205).
     */
    public static function transaction(callable $fn, bool $readCommitted = false, int $maxRetries = 3): mixed
    {
        $pdo = self::connection();
        $attempt = 0;

        while (true) {
            $attempt++;
            try {
                if ($readCommitted) {
                    $pdo->exec('SET TRANSACTION ISOLATION LEVEL READ COMMITTED');
                }
                $pdo->beginTransaction();
                $result = $fn($pdo);
                $pdo->commit();
                return $result;
            } catch (PDOException $e) {
                if ($pdo->inTransaction()) {
                    $pdo->rollBack();
                }
                $driverCode = (int)($e->errorInfo[1] ?? 0);
                if (in_array($driverCode, [1213, 1205], true) && $attempt < $maxRetries) {
                    usleep(random_int(15000, 60000) * $attempt);
                    continue;
                }
                throw $e;
            } catch (Throwable $e) {
                if ($pdo->inTransaction()) {
                    $pdo->rollBack();
                }
                throw $e;
            }
        }
    }
}
