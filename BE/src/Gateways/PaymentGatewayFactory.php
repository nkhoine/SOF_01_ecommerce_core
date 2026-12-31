<?php
declare(strict_types=1);

namespace App\Gateways;

use App\Core\Config;

final class PaymentGatewayFactory
{
    public static function make(string $provider = ''): PaymentGatewayInterface
    {
        $driver = strtolower(Config::get('PAYMENT_GATEWAY', 'mock'));

        return match ($driver) {
            'sepay' => new SePayGateway(),
            default => new MockPaymentGateway(),
        };
    }
}
