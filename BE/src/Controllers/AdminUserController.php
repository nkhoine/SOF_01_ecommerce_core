<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Core\JsonResponse;
use App\Core\Request;
use App\Core\Response;
use App\Repositories\UserRepository;
use App\Support\ErrorCatalog;

final class AdminUserController
{
    public function __construct(
        private readonly UserRepository $users = new UserRepository(),
    ) {}

    public function index(Request $request): JsonResponse
    {
        $role = strtoupper((string)($request->queryParam('role', '') ?? ''));
        $blockedParam = $request->queryParam('is_cod_blocked');
        $isCodBlocked = ($blockedParam === '0' || $blockedParam === '1') ? (int)$blockedParam : null;
        $keyword = (string)($request->queryParam('keyword', '') ?? '');
        $page = $request->queryInt('page', 1, 1, 1000);
        $pageSize = $request->queryInt('page_size', 20, 1, 100);

        $res = $this->users->listForAdmin($role, $isCodBlocked, $keyword, $page, $pageSize);
        $items = array_map(static fn(array $u): array => [
            'user_id'               => (int)$u['user_id'],
            'email'                 => (string)$u['email'],
            'phone'                 => (string)$u['phone'],
            'full_name'             => (string)$u['full_name'],
            'role'                  => (string)$u['role'],
            'is_cod_blocked'        => (int)$u['is_cod_blocked'] === 1,
            'failed_delivery_count' => (int)$u['failed_delivery_count'],
            'is_active'             => (int)$u['is_active'] === 1,
            'created_at'            => (string)$u['created_at'],
        ], $res['items']);

        return Response::success(
            ['items' => $items],
            200,
            $request->correlationId,
            [
                'pagination' => [
                    'page'        => $page,
                    'page_size'   => $pageSize,
                    'total_items' => $res['total'],
                    'total_pages' => (int)ceil($res['total'] / max(1, $pageSize)),
                ],
            ]
        );
    }

    public function update(Request $request, array $params): JsonResponse
    {
        $rawId = (string)($params['user_id'] ?? '');
        if (!ctype_digit($rawId) || (int)$rawId <= 0) {
            throw ErrorCatalog::validation('user_id không hợp lệ.');
        }
        $userId = (int)$rawId;
        $existing = $this->users->findById($userId);
        if ($existing === null) {
            throw ErrorCatalog::notFound("Không tìm thấy user #{$userId}.");
        }

        $b = $request->body;
        $fields = [];
        if (array_key_exists('role', $b) && $b['role'] !== null && $b['role'] !== '') {
            $newRole = strtoupper(trim((string)$b['role']));
            $allowedRoles = ['BUYER', 'WAREHOUSE', 'SELLER', 'ADMIN'];
            if (!in_array($newRole, $allowedRoles, true)) {
                throw ErrorCatalog::validation('role không hợp lệ.', [
                    'role' => 'Chỉ chấp nhận: ' . implode(', ', $allowedRoles),
                ]);
            }
            $currentAdminId = (int)($request->authUser['user_id'] ?? 0);
            if ($userId === $currentAdminId && $newRole !== (string)$existing['role']) {
                throw ErrorCatalog::validation('Bạn không thể tự thay đổi vai trò của chính mình.');
            }
            $fields['role'] = $newRole;
        }
        if (array_key_exists('is_active', $b)) {
            $fields['is_active'] = (int)(bool)$b['is_active'];
        }
        if (array_key_exists('is_cod_blocked', $b)) {
            $fields['is_cod_blocked'] = (int)(bool)$b['is_cod_blocked'];
        }
        if (!empty($b['reset_failed_delivery_count'])) {
            $fields['failed_delivery_count'] = 0;
        }

        if ($fields !== []) {
            $this->users->updateProfile($userId, $fields);
        }

        $u = $this->users->findById($userId) ?? $existing;
        return Response::success([
            'user_id'               => (int)$u['user_id'],
            'email'                 => (string)$u['email'],
            'phone'                 => (string)$u['phone'],
            'full_name'             => (string)$u['full_name'],
            'role'                  => (string)$u['role'],
            'is_cod_blocked'        => (int)$u['is_cod_blocked'] === 1,
            'failed_delivery_count' => (int)$u['failed_delivery_count'],
            'is_active'             => (int)$u['is_active'] === 1,
        ], 200, $request->correlationId);
    }
}
