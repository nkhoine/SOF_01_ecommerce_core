<?php
declare(strict_types=1);

namespace App\Middleware;

use App\Core\JsonResponse;
use App\Core\RedisClient;
use App\Core\Request;
use App\Support\ErrorCatalog;

final class RateLimitMiddleware
{
    public static function limit(string $bucket, int $maxHits, int $windowSeconds): callable
    {
        return static function (Request $request, array $params, callable $next) use ($bucket, $maxHits, $windowSeconds): JsonResponse {
            $subject = $request->userId() > 0
                ? 'u:' . $request->userId()
                : 'ip:' . $request->clientIp();

            if ($bucket === 'auth_login') {
                $email = strtolower(trim((string)($request->input('email', ''))));
                if ($email !== '') {
                    $subject .= ':' . sha1($email);
                }
            }

            $key = "rl:{$bucket}:{$subject}";
            $count = RedisClient::incrWithTtl($key, $windowSeconds);
            if ($count !== null && $count > $maxHits) {
                throw ErrorCatalog::rateLimited($windowSeconds);
            }

            return $next($request, $params);
        };
    }
}
