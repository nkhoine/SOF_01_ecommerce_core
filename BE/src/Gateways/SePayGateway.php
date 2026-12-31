<?php
declare(strict_types=1);

namespace App\Gateways;

use App\Core\Config;

final class SePayGateway implements PaymentGatewayInterface
{
    public function createPaymentUrl(
        string $provider,
        string $merchantTxnRef,
        string $orderCode,
        int $amount,
        string $returnUrl
    ): string {
        $acc  = Config::get('SEPAY_ACCOUNT_NUMBER', '');
        $bank = Config::get('SEPAY_BANK_CODE', '');

        $query = http_build_query([
            'acc'    => $acc,
            'bank'   => $bank,
            'amount' => $amount,
            'des'    => $orderCode,
        ]);

        return 'https://qr.sepay.vn/img?' . $query;
    }

    public function queryTransaction(string $provider, string $merchantTxnRef, int $expectedAmount): array
    {
        return [
            'status'           => 'PENDING',
            'provider_txn_ref' => null,
            'amount'           => $expectedAmount,
            'paid_at'          => null,
        ];
    }

    public function refund(
        string $provider,
        string $originalProviderTxnRef,
        string $refundTxnRef,
        int $amount,
        string $reason
    ): array {
        return [
            'status'           => 'MANUAL_REQUIRED',
            'provider_txn_ref' => $refundTxnRef,
        ];
    }
}
