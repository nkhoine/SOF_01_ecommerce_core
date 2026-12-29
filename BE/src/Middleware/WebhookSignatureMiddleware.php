<?php
declare(strict_types=1);

namespace App\Middleware;

use App\Core\Config;
use App\Core\JsonResponse;
use App\Core\Request;
use App\Support\ErrorCatalog;

final class WebhookSignatureMiddleware
{
    public static function verify(string $paramName = 'provider'): callable
    {
        return static function (Request $request, array $params, callable $next) use ($paramName): JsonResponse {
            $provider = strtoupper((string)($params[$paramName] ?? ''));
            $secret = Config::webhookSecret($provider);
            if ($secret === '') {
                error_log("[{$request->correlationId}] Webhook secret missing for provider={$provider}");
                throw ErrorCatalog::webhookInvalidSignature("Nhà cung cấp webhook '{$provider}' không được hỗ trợ.");
            }

            $sigHeader = $request->header('x-signature');
            $tsHeader = $request->header('x-timestamp');

            if ($sigHeader === null || $sigHeader === '' || $tsHeader === null || $tsHeader === '') {
                error_log("[{$request->correlationId}] Webhook missing signature/timestamp provider={$provider}");
                throw ErrorCatalog::webhookInvalidSignature('Thiếu header X-Signature hoặc X-Timestamp.');
            }

            if (!ctype_digit($tsHeader)) {
                throw ErrorCatalog::webhookInvalidSignature('Header X-Timestamp không hợp lệ.');
            }

            $maxSkew = Config::int('WEBHOOK_MAX_SKEW_SECONDS', 300);
            if (abs(time() - (int)$tsHeader) > $maxSkew) {
                error_log("[{$request->correlationId}] Webhook timestamp expired provider={$provider} ts={$tsHeader}");
                throw ErrorCatalog::webhookInvalidSignature('Yêu cầu webhook đã hết hạn (timestamp lệch quá cho phép).');
            }

            $receivedHex = str_starts_with(strtolower($sigHeader), 'sha256=')
                ? substr($sigHeader, 7)
                : $sigHeader;

            $expectedHex = hash_hmac('sha256', $tsHeader . '.' . $request->rawBody, $secret);
            if (!hash_equals(strtolower($expectedHex), strtolower($receivedHex))) {
                error_log("[{$request->correlationId}] Webhook signature mismatch provider={$provider}");
                throw ErrorCatalog::webhookInvalidSignature('Chữ ký điện tử webhook không khớp.');
            }

            return $next($request, $params);
        };
    }
}
