<?php
declare(strict_types=1);

namespace App\Services;

use App\Core\ApiException;
use App\Core\Config;
use App\Core\Validator;
use App\Repositories\UserRepository;
use App\Support\ErrorCatalog;
use Firebase\JWT\JWT;
use PDOException;

final class AuthService
{
    public function __construct(
        private readonly UserRepository $users = new UserRepository(),
    ) {}

    public function login(string $email, string $password): array
    {
        $user = $this->users->findByEmail(strtolower(trim($email)));

        if ($user === null || !password_verify($password, (string)$user['password_hash'])) {
            throw ErrorCatalog::unauthorized('Email hoặc mật khẩu không chính xác.');
        }

        if ((int)$user['is_active'] !== 1) {
            throw ErrorCatalog::unauthorized('Tài khoản đang tạm khóa.');
        }

        return $this->buildTokenResponse($user);
    }

    public function register(string $email, string $phone, string $fullName, string $password): array
    {
        $email = strtolower(trim($email));
        $phone = trim($phone);
        $fullName = trim($fullName);

        if ($this->users->findByEmail($email) !== null) {
            throw new ApiException(409, 'ERR_DUPLICATE_EMAIL', 'Email này đã được đăng ký. Vui lòng dùng email khác.');
        }

        $hash = password_hash($password, PASSWORD_DEFAULT);
        try {
            $userId = $this->users->create([
                'email'         => $email,
                'phone'         => $phone,
                'full_name'     => $fullName,
                'password_hash' => $hash,
                'role'          => 'BUYER',
            ]);
        } catch (PDOException $e) {
            if ((int)($e->errorInfo[1] ?? 0) === 1062) {
                throw new ApiException(409, 'ERR_DUPLICATE_EMAIL', 'Email này đã được đăng ký.');
            }
            throw $e;
        }

        $user = $this->users->findById($userId);
        return $this->buildTokenResponse($user ?? [
            'user_id'   => $userId,
            'email'     => $email,
            'full_name' => $fullName,
            'role'      => 'BUYER',
        ]);
    }

    public function me(int $userId): array
    {
        $user = $this->users->findById($userId);
        if ($user === null) {
            throw ErrorCatalog::unauthorized('Không tìm thấy tài khoản.');
        }

        $addresses = [];
        if (!empty($user['saved_addresses'])) {
            $decoded = json_decode((string)$user['saved_addresses'], true);
            if (is_array($decoded)) {
                $addresses = $decoded;
            }
        }

        return [
            'user_id'               => (int)$user['user_id'],
            'email'                 => (string)$user['email'],
            'phone'                 => (string)$user['phone'],
            'full_name'             => (string)$user['full_name'],
            'role'                  => (string)$user['role'],
            'is_cod_blocked'        => (int)$user['is_cod_blocked'] === 1,
            'failed_delivery_count' => (int)$user['failed_delivery_count'],
            'saved_addresses'       => $addresses,
        ];
    }

    public function updateProfile(int $userId, array $payload): array
    {
        $fields = [];
        if (array_key_exists('full_name', $payload)) {
            $name = trim((string)$payload['full_name']);
            if ($name === '') {
                throw ErrorCatalog::validation('Họ tên không được để trống.', ['full_name' => 'Bắt buộc nhập họ tên.']);
            }
            $fields['full_name'] = $name;
        }
        if (array_key_exists('phone', $payload)) {
            $fields['phone'] = trim((string)$payload['phone']);
        }
        if ($fields !== []) {
            $this->users->updateProfile($userId, $fields);
        }
        return $this->me($userId);
    }

    public function changePassword(int $userId, string $currentPassword, string $newPassword): array
    {
        $user = $this->users->findById($userId);
        if ($user === null) {
            throw ErrorCatalog::unauthorized('Không tìm thấy tài khoản.');
        }
        if (!password_verify($currentPassword, (string)$user['password_hash'])) {
            throw ErrorCatalog::validation('Mật khẩu hiện tại không chính xác.', [
                'current_password' => 'Mật khẩu hiện tại không đúng.',
            ]);
        }
        if (strlen($newPassword) < 6) {
            throw ErrorCatalog::validation('Mật khẩu mới phải có ít nhất 6 ký tự.', [
                'new_password' => 'Tối thiểu 6 ký tự.',
            ]);
        }
        $this->users->updatePassword($userId, password_hash($newPassword, PASSWORD_DEFAULT));
        return ['changed' => true];
    }

    public function updateAddresses(int $userId, array $rawAddresses): array
    {
        $cleaned = [];
        $defaultFound = false;

        foreach ($rawAddresses as $idx => $addr) {
            if (!is_array($addr)) {
                throw ErrorCatalog::validation("Địa chỉ thứ {$idx} không hợp lệ.");
            }
            $validated = Validator::validateShippingAddress($addr);
            $isDefault = !empty($addr['is_default']) && !$defaultFound;
            if ($isDefault) {
                $defaultFound = true;
            }
            $label = isset($addr['label']) && is_string($addr['label']) ? trim($addr['label']) : 'Địa chỉ';
            $cleaned[] = array_merge($validated, [
                'label'      => mb_substr($label !== '' ? $label : 'Địa chỉ', 0, 60),
                'is_default' => $isDefault,
            ]);
        }

        if ($cleaned !== [] && !$defaultFound) {
            $cleaned[0]['is_default'] = true;
        }

        $this->users->updateSavedAddresses($userId, $cleaned);
        return ['saved_addresses' => $cleaned];
    }

    private function buildTokenResponse(array $user): array
    {
        $now = time();
        $ttl = Config::int('JWT_TTL_SECONDS', 3600);
        $secret = Config::get('JWT_SECRET');
        $issuer = Config::get('JWT_ISSUER', 'ecommerce-core');

        $payload = [
            'iss'  => $issuer,
            'sub'  => (string)$user['user_id'],
            'role' => (string)$user['role'],
            'iat'  => $now,
            'exp'  => $now + $ttl,
            'jti'  => bin2hex(random_bytes(8)),
        ];

        $token = JWT::encode($payload, $secret, 'HS256');

        return [
            'access_token' => $token,
            'token_type'   => 'Bearer',
            'expires_in'   => $ttl,
            'user'         => [
                'user_id'   => (int)$user['user_id'],
                'email'     => (string)$user['email'],
                'full_name' => (string)$user['full_name'],
                'role'      => (string)$user['role'],
            ],
        ];
    }
}
