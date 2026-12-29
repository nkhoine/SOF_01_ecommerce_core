<?php
declare(strict_types=1);

namespace App\Core;

use RuntimeException;

final class ApiException extends RuntimeException
{
    public function __construct(
        public readonly int $httpStatus,
        public readonly string $errorCode,
        string $message,
        public readonly string $uiAction = 'NONE',
        public readonly ?string $exceptionRef = null,
        public readonly array $details = [],
    ) {
        parent::__construct($message, $httpStatus);
    }
}
