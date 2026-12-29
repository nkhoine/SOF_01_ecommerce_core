<?php
declare(strict_types=1);

namespace App\Middleware;

use App\Core\Config;
use App\Core\JsonResponse;
use App\Core\Request;
use App\Support\ErrorCatalog;
use Firebase\JWT\ExpiredException;
use Firebase\JWT\JWT;
use Firebase\JWT\Key;
use Throwable;

final class AuthMiddleware
{
    public static function handle(Request $request, array $params, callable $next): JsonResponse
    {
        $authHeader = $request->header('authorization') ?? '';
        if (!preg_match('/^Bearer\s+(\S+)$/i', $authHeader, $matches)) {
            throw ErrorCatalog::unauthorized('Thiếu hoặc sai định dạng header Authorization: Bearer <token>.');
        }

        $token = $matches[1];
        $secret = Config::get('JWT_SECRET');

        try {
            $decoded = JWT::decode($token, new Key($secret, 'HS256'));
        } catch (ExpiredException) {
            throw ErrorCatalog::tokenExpired();
        } catch (Throwable) {
            throw ErrorCatalog::unauthorized('Token xác thực không hợp lệ.');
        }

        $sub = isset($decoded->sub) ? (int)$decoded->sub : 0;
        $role = isset($decoded->role) ? (string)$decoded->role : '';
        if ($sub <= 0 || $role === '') {
            throw ErrorCatalog::unauthorized('Nội dung token không hợp lệ.');
        }

        $request->authUser = [
            'user_id' => $sub,
            'role'    => $role,
        ];

        return $next($request, $params);
    }
}
