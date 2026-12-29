<?php
declare(strict_types=1);

namespace App\Services;

use App\Core\Config;
use App\Core\RedisClient;
use DateTimeImmutable;
use DateTimeZone;

final class PricingTokenService
{
    /**
     * Tạo pricing_token lưu payload trong Redis (kèm fallback HMAC stateless).
     * @return array{token: string, expires_at: string}
     */
    public function issue(array $payload): array
    {
        $ttl = Config::int('PRICING_TOKEN_TTL_SECONDS', 480);
        $now = time();
        $payload['exp'] = $now + $ttl;

        $json = json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) ?: '{}';
        $id = bin2hex(random_bytes(8));

        if (RedisClient::set("prc:{$id}", $json, $ttl)) {
            $token = "prc_tok_{$id}";
        } else {
            // Fallback stateless HMAC khi Redis không khả dụng
            $b64 = $this->base64UrlEncode($json);
            $sig = hash_hmac('sha256', $b64, Config::get('PRICING_TOKEN_SECRET', 'pricing_secret_key'));
            $token = "prc_tok_s.{$b64}.{$sig}";
        }

        $tz = new DateTimeZone(Config::get('APP_TZ', 'Asia/Ho_Chi_Minh'));
        $expiresAt = (new DateTimeImmutable('@' . ($now + $ttl)))
            ->setTimezone($tz)
            ->format(DateTimeImmutable::ATOM);

        return ['token' => $token, 'expires_at' => $expiresAt];
    }

    public function decode(?string $token): ?array
    {
        if ($token === null || $token === '' || !str_starts_with($token, 'prc_tok_')) {
            return null;
        }

        if (str_starts_with($token, 'prc_tok_s.')) {
            $parts = explode('.', substr($token, 10));
            if (count($parts) !== 2) {
                return null;
            }
            [$b64, $sig] = $parts;
            $expected = hash_hmac('sha256', $b64, Config::get('PRICING_TOKEN_SECRET', 'pricing_secret_key'));
            if (!hash_equals($expected, $sig)) {
                return null;
            }
            $decoded = json_decode($this->base64UrlDecode($b64), true);
            if (!is_array($decoded) || (int)($decoded['exp'] ?? 0) < time()) {
                return null;
            }
            return $decoded;
        }

        $id = substr($token, 8);
        $raw = RedisClient::get("prc:{$id}");
        if ($raw === null) {
            return null;
        }
        $decoded = json_decode($raw, true);
        if (!is_array($decoded) || (int)($decoded['exp'] ?? 0) < time()) {
            return null;
        }
        return $decoded;
    }

    private function base64UrlEncode(string $data): string
    {
        return rtrim(strtr(base64_encode($data), '+/', '-_'), '=');
    }

    private function base64UrlDecode(string $data): string
    {
        $pad = strlen($data) % 4;
        if ($pad > 0) {
            $data .= str_repeat('=', 4 - $pad);
        }
        return base64_decode(strtr($data, '-_', '+/')) ?: '';
    }
}
