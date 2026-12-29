<?php
declare(strict_types=1);

namespace App\Middleware;

use App\Core\ApiException;
use App\Core\Config;
use App\Core\JsonResponse;
use App\Core\RedisClient;
use App\Core\Request;
use App\Core\Validator;
use App\Support\ErrorCatalog;
use Throwable;

final class IdempotencyMiddleware
{
    public static function handle(Request $request, array $params, callable $next): JsonResponse
    {
        $key = $request->header('idempotency-key');
        if ($key === null || $key === '') {
            throw ErrorCatalog::validation('Thiếu header Idempotency-Key bắt buộc.', [
                'Idempotency-Key' => 'Header Idempotency-Key (UUID v4) là bắt buộc.',
            ]);
        }
        if (!Validator::isUuidV4($key)) {
            throw ErrorCatalog::validation('Header Idempotency-Key không đúng định dạng UUID v4.', [
                'Idempotency-Key' => 'Phải là UUID v4 hợp lệ.',
            ]);
        }

        $userId = $request->userId();
        $routeSig = $request->method . ':' . $request->path;
        $redisKey = "idem:{$userId}:{$routeSig}:{$key}";
        $fingerprint = hash('sha256', $request->method . '|' . $request->path . '|' . self::canonicalJson($request->body));

        $inProgressTtl = Config::int('IDEMPOTENCY_TTL_SECONDS', 60);
        $resultTtl = Config::int('IDEMPOTENCY_RESULT_TTL_SECONDS', 86400);

        $lockPayload = json_encode(['state' => 'IN_PROGRESS', 'fp' => $fingerprint], JSON_UNESCAPED_UNICODE);
        $acquired = RedisClient::setNx($redisKey, $lockPayload, $inProgressTtl);

        if ($acquired === null) {
            // Redis không khả dụng: log cảnh báo và cho qua để lớp DB UNIQUE(user_id, idempotency_key) bảo vệ.
            error_log("[{$request->correlationId}] Idempotency Redis unavailable, falling back to DB.");
            return $next($request, $params);
        }

        if ($acquired === false) {
            $existingRaw = RedisClient::get($redisKey);
            $existing = $existingRaw !== null ? json_decode($existingRaw, true) : null;

            if (!is_array($existing) || ($existing['state'] ?? '') === 'IN_PROGRESS') {
                throw ErrorCatalog::idempotencyInProgress($key, 1500);
            }

            if (($existing['fp'] ?? '') !== $fingerprint) {
                throw ErrorCatalog::idempotencyKeyReused($key);
            }

            $cachedPayload = is_array($existing['payload'] ?? null) ? $existing['payload'] : [];
            if (isset($cachedPayload['meta']) && is_array($cachedPayload['meta'])) {
                $cachedPayload['meta']['idempotency_replayed'] = true;
                $cachedPayload['meta']['correlation_id'] = $request->correlationId;
            }

            return new JsonResponse(200, $cachedPayload, [
                'X-Idempotency-Replayed' => 'true',
            ]);
        }

        try {
            /** @var JsonResponse $response */
            $response = $next($request, $params);

            if ($response->status >= 200 && $response->status < 300) {
                $donePayload = json_encode([
                    'state'   => 'DONE',
                    'fp'      => $fingerprint,
                    'status'  => $response->status,
                    'payload' => $response->payload,
                ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
                RedisClient::set($redisKey, $donePayload, $resultTtl);
            } else {
                RedisClient::del($redisKey);
            }

            return $response;
        } catch (ApiException $e) {
            // Lỗi nghiệp vụ 4xx hoặc 5xx -> giải phóng khóa để client sửa & gửi lại
            RedisClient::del($redisKey);
            throw $e;
        } catch (Throwable $e) {
            RedisClient::del($redisKey);
            throw $e;
        }
    }

    private static function canonicalJson(mixed $value): string
    {
        $normalized = self::sortRecursive($value);
        return json_encode($normalized, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) ?: '{}';
    }

    private static function sortRecursive(mixed $value): mixed
    {
        if (!is_array($value)) {
            return $value;
        }
        $isAssoc = array_keys($value) !== range(0, count($value) - 1);
        if ($isAssoc) {
            ksort($value);
        }
        foreach ($value as $k => $v) {
            $value[$k] = self::sortRecursive($v);
        }
        return $value;
    }
}
