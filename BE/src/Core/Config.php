<?php
declare(strict_types=1);

namespace App\Core;

final class Config
{
    public static function get(string $key, ?string $default = null): string
    {
        $val = $_ENV[$key] ?? $_SERVER[$key] ?? getenv($key);
        if ($val === false || $val === null || $val === '') {
            if ($default !== null) {
                return $default;
            }
            throw new \RuntimeException("Missing required environment variable: {$key}");
        }
        return (string)$val;
    }

    public static function int(string $key, int $default = 0): int
    {
        $raw = self::get($key, (string)$default);
        return (int)$raw;
    }

    public static function bool(string $key, bool $default = false): bool
    {
        $raw = strtolower(self::get($key, $default ? 'true' : 'false'));
        return in_array($raw, ['1', 'true', 'yes', 'on'], true);
    }

    public static function webhookSecret(string $provider): string
    {
        $normalized = strtoupper(preg_replace('/[^a-zA-Z0-9_]/', '_', $provider) ?? $provider);
        $key = 'WEBHOOK_SECRET_' . $normalized;
        return self::get($key, '');
    }

    public static function isLocal(): bool
    {
        return strtolower(self::get('APP_ENV', 'production')) === 'local';
    }
}
