<?php
declare(strict_types=1);

namespace App\Gateways;

interface PaymentGatewayInterface
{
    public function createPaymentUrl(
        string $provider,
        string $merchantTxnRef,
        string $orderCode,
        int $amount,
        string $returnUrl
    ): string;

    /**
     * @return array{status: string, provider_txn_ref: ?string, amount: int, paid_at: ?string}
     */
    public function queryTransaction(string $provider, string $merchantTxnRef, int $expectedAmount): array;

    /**
     * @return array{status: string, provider_txn_ref: string}
     */
    public function refund(
        string $provider,
        string $originalProviderTxnRef,
        string $refundTxnRef,
        int $amount,
        string $reason
    ): array;
}
