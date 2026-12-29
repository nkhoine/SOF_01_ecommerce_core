<?php
declare(strict_types=1);

namespace App\Core;

final class JsonResponse
{
    public function __construct(
        public readonly int $status,
        public readonly array $payload,
        public readonly array $headers = [],
    ) {}
}
