<?php
declare(strict_types=1);

namespace App\Middleware;

use App\Core\JsonResponse;
use App\Core\Request;
use App\Support\ErrorCatalog;

final class RoleMiddleware
{
    public static function allow(string ...$roles): callable
    {
        $allowed = array_map('strtoupper', $roles);

        return static function (Request $request, array $params, callable $next) use ($allowed): JsonResponse {
            $role = strtoupper($request->userRole());
            if ($role === '' || !in_array($role, $allowed, true)) {
                throw ErrorCatalog::forbidden('Vai trò của bạn không được phép truy cập tài nguyên này.');
            }
            return $next($request, $params);
        };
    }
}
