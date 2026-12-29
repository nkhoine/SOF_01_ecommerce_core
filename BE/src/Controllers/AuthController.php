<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Core\JsonResponse;
use App\Core\Request;
use App\Core\Response;
use App\Core\Validator;
use App\Services\AuthService;
use App\Support\ErrorCatalog;

final class AuthController
{
    public function __construct(
        private readonly AuthService $auth = new AuthService(),
    ) {}

    public function login(Request $request): JsonResponse
    {
        (new Validator())
            ->email($request->body, 'email', true)
            ->required($request->body, 'password', 'Mật khẩu')
            ->throwIfInvalid('Thông tin đăng nhập không hợp lệ.');

        $data = $this->auth->login(
            (string)$request->input('email'),
            (string)$request->input('password')
        );

        return Response::success($data, 200, $request->correlationId);
    }

    public function register(Request $request): JsonResponse
    {
        $v = new Validator();
        $v->email($request->body, 'email', true)
            ->vnPhone($request->body, 'phone', true)
            ->stringMax($request->body, 'full_name', 150, true)
            ->required($request->body, 'password', 'Mật khẩu')
            ->throwIfInvalid('Thông tin đăng ký không hợp lệ.');

        $password = (string)$request->input('password');
        if (strlen($password) < 6) {
            throw ErrorCatalog::validation('Mật khẩu phải có ít nhất 6 ký tự.', [
                'password' => 'Tối thiểu 6 ký tự.',
            ]);
        }

        $data = $this->auth->register(
            (string)$request->input('email'),
            (string)$request->input('phone'),
            (string)$request->input('full_name'),
            $password
        );

        return Response::success($data, 201, $request->correlationId);
    }

    public function me(Request $request): JsonResponse
    {
        $data = $this->auth->me($request->userId());
        return Response::success($data, 200, $request->correlationId);
    }

    public function updateMe(Request $request): JsonResponse
    {
        (new Validator())
            ->stringMax($request->body, 'full_name', 150, false)
            ->vnPhone($request->body, 'phone', false)
            ->throwIfInvalid('Thông tin cập nhật hồ sơ không hợp lệ.');

        $data = $this->auth->updateProfile($request->userId(), $request->body);
        return Response::success($data, 200, $request->correlationId);
    }

    public function changePassword(Request $request): JsonResponse
    {
        (new Validator())
            ->required($request->body, 'current_password', 'Mật khẩu hiện tại')
            ->required($request->body, 'new_password', 'Mật khẩu mới')
            ->throwIfInvalid('Thông tin đổi mật khẩu không hợp lệ.');

        $data = $this->auth->changePassword(
            $request->userId(),
            (string)$request->input('current_password'),
            (string)$request->input('new_password')
        );
        return Response::success($data, 200, $request->correlationId);
    }

    public function updateAddresses(Request $request): JsonResponse
    {
        $addresses = $request->input('saved_addresses');
        if (!is_array($addresses)) {
            throw ErrorCatalog::validation('saved_addresses phải là mảng địa chỉ.', [
                'saved_addresses' => 'Phải là danh sách địa chỉ.',
            ]);
        }

        $data = $this->auth->updateAddresses($request->userId(), $addresses);
        return Response::success($data, 200, $request->correlationId);
    }
}
