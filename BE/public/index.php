<?php
declare(strict_types=1);

require_once __DIR__ . '/../vendor/autoload.php';

use App\Core\ApiException;
use App\Core\Config;
use App\Core\Request;
use App\Core\Response;
use App\Core\Router;
use Dotenv\Dotenv;

Dotenv::createImmutable(dirname(__DIR__))->safeLoad();
date_default_timezone_set(Config::get('APP_TZ', 'Asia/Ho_Chi_Minh'));

$correlationId = Request::uuidV4();

try {
    $request = new Request();
    $correlationId = $request->correlationId;
    header('X-Correlation-ID: ' . $correlationId);

    $router = new Router();
    require __DIR__ . '/../routes/api.php';

    $response = $router->dispatch($request);
    Response::emit($response);
} catch (ApiException $e) {
    Response::emit(Response::error($e, $correlationId));
} catch (PDOException $e) {
    if (($e->errorInfo[0] ?? '') === '45000') {
        Response::emit(Response::error(new ApiException(
            409,
            'ERR_ORD_INVALID_STATE_TRANSITION',
            $e->errorInfo[2] ?? 'Chuyển trạng thái đơn hàng không hợp lệ.',
            'REFRESH_ORDER_DETAIL'
        ), $correlationId));
    }

    error_log("[{$correlationId}] DB Error: " . $e->getMessage());
    Response::emit(Response::error(new ApiException(
        500,
        'ERR_INTERNAL_SERVER',
        'Lỗi hệ thống cơ sở dữ liệu.'
    ), $correlationId));
} catch (Throwable $e) {
    error_log("[{$correlationId}] Unhandled: " . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine());
    Response::emit(Response::error(new ApiException(
        500,
        'ERR_INTERNAL_SERVER',
        'Đã xảy ra lỗi hệ thống.'
    ), $correlationId));
}
