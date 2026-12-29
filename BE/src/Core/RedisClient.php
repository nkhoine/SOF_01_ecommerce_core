<?php
declare(strict_types=1);

namespace App\Core;

use Predis\Client;
use Throwable;

final class RedisClient
{
    private static ?Client $client = null;
    private static ?bool $available = null;

    public static function client(): ?Client
    {
        if (self::$available === false) {
            return null;
        }

        if (self::$client === null) {
            try {
                $options = [
                    'scheme'             => 'tcp',
                    'host'               => Config::get('REDIS_HOST', '127.0.0.1'),
                    'port'               => Config::int('REDIS_PORT', 6379),
                    'timeout'            => 1.5,
                    'read_write_timeout' => 1.5,
                ];
                $password = Config::get('REDIS_PASSWORD', '');
                if ($password !== '') {
                    $options['password'] = $password;
                }
                self::$client = new Client($options);
                self::$client->ping();
                self::$available = true;
            } catch (Throwable $e) {
                error_log('[redis] Unavailable: ' . $e->getMessage());
                self::$available = false;
                self::$client = null;
            }
        }

        return self::$client;
    }

    public static function isAvailable(): bool
    {
        return self::client() !== null;
    }

    public static function resetAvailability(): void
    {
        self::$available = null;
        self::$client = null;
    }

    public static function get(string $key): ?string
    {
        $c = self::client();
        if ($c === null) {
            return null;
        }
        try {
            $val = $c->get($key);
            return $val === null ? null : (string)$val;
        } catch (Throwable $e) {
            error_log('[redis] GET failed: ' . $e->getMessage());
            return null;
        }
    }

    public static function set(string $key, string $value, int $ttlSeconds = 0): bool
    {
        $c = self::client();
        if ($c === null) {
            return false;
        }
        try {
            if ($ttlSeconds > 0) {
                $c->setex($key, $ttlSeconds, $value);
            } else {
                $c->set($key, $value);
            }
            return true;
        } catch (Throwable $e) {
            error_log('[redis] SET failed: ' . $e->getMessage());
            return false;
        }
    }

    /**
     * Trả về:
     * - true  nếu giữ khóa thành công (NX)
     * - false nếu khóa đã tồn tại
     * - null  nếu Redis không khả dụng
     */
    public static function setNx(string $key, string $value, int $ttlSeconds): ?bool
    {
        $c = self::client();
        if ($c === null) {
            return null;
        }
        try {
            $res = $c->set($key, $value, 'EX', $ttlSeconds, 'NX');
            return $res !== null && (string)$res === 'OK';
        } catch (Throwable $e) {
            error_log('[redis] SET NX failed: ' . $e->getMessage());
            return null;
        }
    }

    public static function del(string $key): bool
    {
        $c = self::client();
        if ($c === null) {
            return false;
        }
        try {
            $c->del([$key]);
            return true;
        } catch (Throwable $e) {
            error_log('[redis] DEL failed: ' . $e->getMessage());
            return false;
        }
    }

    public static function incrWithTtl(string $key, int $windowSeconds): ?int
    {
        $c = self::client();
        if ($c === null) {
            return null;
        }
        try {
            $count = (int)$c->incr($key);
            if ($count === 1) {
                $c->expire($key, $windowSeconds);
            }
            return $count;
        } catch (Throwable $e) {
            error_log('[redis] INCR failed: ' . $e->getMessage());
            return null;
        }
    }
}
