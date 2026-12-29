<?php
declare(strict_types=1);

namespace App\Core;

final class Request
{
    public readonly string $method;
    public readonly string $path;
    public readonly array $query;
    public readonly array $headers;
    public readonly string $rawBody;
    public readonly array $body;
    public readonly string $correlationId;
    public ?array $authUser = null; // ['user_id' => int, 'role' => string]

    public function __construct()
    {
        $this->method  = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
        $rawPath       = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
        $this->path    = $rawPath !== '/' ? rtrim($rawPath, '/') : '/';
        $this->query   = $_GET;
        $this->headers = self::readHeaders();

        $raw = file_get_contents('php://input');
        $this->rawBody = $raw === false ? '' : $raw;

        $contentType = strtolower((string)($this->header('content-type') ?? ''));
        $isFormUpload = str_starts_with($contentType, 'multipart/form-data')
            || str_starts_with($contentType, 'application/x-www-form-urlencoded');

        if ($isFormUpload) {
            $this->body = is_array($_POST) ? $_POST : [];
        } elseif ($this->rawBody !== '') {
            $decoded = json_decode($this->rawBody, true);
            if (json_last_error() !== JSON_ERROR_NONE) {
                throw new ApiException(400, 'ERR_INVALID_JSON', 'Payload JSON không hợp lệ.');
            }
            $this->body = is_array($decoded) ? $decoded : [];
        } else {
            $this->body = [];
        }

        $incomingCorr = $this->header('x-correlation-id');
        $this->correlationId = ($incomingCorr !== null && $incomingCorr !== '')
            ? substr($incomingCorr, 0, 100)
            : self::uuidV4();
    }

    private static function readHeaders(): array
    {
        if (function_exists('getallheaders')) {
            $headers = getallheaders();
            if (is_array($headers)) {
                return array_change_key_case($headers, CASE_LOWER);
            }
        }

        $headers = [];
        foreach ($_SERVER as $key => $value) {
            if (str_starts_with($key, 'HTTP_')) {
                $name = strtolower(str_replace('_', '-', substr($key, 5)));
                $headers[$name] = (string)$value;
            } elseif (in_array($key, ['CONTENT_TYPE', 'CONTENT_LENGTH'], true)) {
                $headers[strtolower(str_replace('_', '-', $key))] = (string)$value;
            }
        }
        return $headers;
    }

    public function header(string $name): ?string
    {
        $val = $this->headers[strtolower($name)] ?? null;
        return $val === null ? null : trim((string)$val);
    }

    public function input(string $key, mixed $default = null): mixed
    {
        return array_key_exists($key, $this->body) ? $this->body[$key] : $default;
    }

    public function file(string $field): ?array
    {
        $f = $_FILES[$field] ?? null;
        return is_array($f) ? $f : null;
    }

    public function queryParam(string $key, ?string $default = null): ?string
    {
        if (!array_key_exists($key, $this->query)) {
            return $default;
        }
        $val = $this->query[$key];
        return is_scalar($val) ? trim((string)$val) : $default;
    }

    public function queryInt(string $key, int $default, int $min = 1, int $max = 100): int
    {
        $raw = $this->queryParam($key);
        if ($raw === null || $raw === '' || !is_numeric($raw)) {
            return $default;
        }
        $val = (int)$raw;
        if ($val < $min) {
            return $min;
        }
        if ($val > $max) {
            return $max;
        }
        return $val;
    }

    public function userId(): int
    {
        return (int)($this->authUser['user_id'] ?? 0);
    }

    public function userRole(): string
    {
        return (string)($this->authUser['role'] ?? '');
    }

    public function clientIp(): string
    {
        $fwd = $this->header('x-forwarded-for');
        if ($fwd !== null && $fwd !== '') {
            return trim(explode(',', $fwd)[0]);
        }
        return (string)($_SERVER['REMOTE_ADDR'] ?? '127.0.0.1');
    }

    public static function uuidV4(): string
    {
        $data = random_bytes(16);
        $data[6] = chr((ord($data[6]) & 0x0f) | 0x40);
        $data[8] = chr((ord($data[8]) & 0x3f) | 0x80);
        return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($data), 4));
    }
}
