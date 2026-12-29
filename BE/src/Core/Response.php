<?php
declare(strict_types=1);

namespace App\Core;

use DateTimeImmutable;
use DateTimeZone;

final class Response
{
    public static function success(
        mixed $data,
        int $status = 200,
        string $correlationId = '',
        array $extraMeta = [],
        array $headers = []
    ): JsonResponse {
        return new JsonResponse(
            $status,
            [
                'success' => true,
                'data'    => $data,
                'meta'    => array_merge([
                    'correlation_id'       => $correlationId,
                    'timestamp'            => self::nowIso(),
                    'idempotency_replayed' => false,
                ], $extraMeta),
            ],
            $headers
        );
    }

    public static function raw(array $payload, int $status = 200, array $headers = []): JsonResponse
    {
        return new JsonResponse($status, $payload, $headers);
    }

    public static function error(ApiException $e, string $correlationId = ''): JsonResponse
    {
        $error = [
            'code'      => $e->errorCode,
            'message'   => $e->getMessage(),
            'ui_action' => $e->uiAction,
        ];
        if ($e->exceptionRef !== null) {
            $error['exception_ref'] = $e->exceptionRef;
        }
        if ($e->details !== []) {
            $error['details'] = $e->details;
        }

        return new JsonResponse($e->httpStatus, [
            'success' => false,
            'error'   => $error,
            'meta'    => [
                'correlation_id' => $correlationId,
                'timestamp'      => self::nowIso(),
            ],
        ]);
    }

    public static function emit(JsonResponse $response): void
    {
        http_response_code($response->status);
        header('Content-Type: application/json; charset=utf-8');
        foreach ($response->headers as $name => $value) {
            header($name . ': ' . $value);
        }
        echo json_encode($response->payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    }

    public static function nowIso(): string
    {
        $tz = Config::get('APP_TZ', 'Asia/Ho_Chi_Minh');
        return (new DateTimeImmutable('now', new DateTimeZone($tz)))
            ->format(DateTimeImmutable::ATOM);
    }
}
