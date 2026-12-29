<?php
declare(strict_types=1);

namespace App\Services;

final class PaymentStatusResolver
{
    /**
     * Suy diễn payment_status (UNPAID | PENDING_VERIFICATION | PAID | REFUND_PENDING | REFUNDED | REFUND_FAILED | CONFLICT)
     * từ trạng thái đơn và danh sách payment_transactions.
     *
     * @param array<int, array> $transactions (đã sắp mới nhất trước hoặc bất kỳ)
     */
    public static function resolve(array $order, array $transactions): string
    {
        $orderStatus = (string)$order['status'];
        $hasConflict = (int)($order['has_payment_conflict'] ?? 0) === 1;

        if ($orderStatus === 'REFUNDED') {
            return 'REFUNDED';
        }

        $hasRefundSuccess = false;
        $hasRefundPending = false;
        $hasRefundFailed = false;
        $hasChargeSuccess = false;
        $hasChargePending = false;
        $hasChargeConflict = false;

        foreach ($transactions as $txn) {
            $type = (string)$txn['txn_type'];
            $status = (string)$txn['status'];

            if ($type === 'REFUND') {
                if ($status === 'SUCCESS') {
                    $hasRefundSuccess = true;
                } elseif ($status === 'PENDING') {
                    $hasRefundPending = true;
                } elseif ($status === 'FAILED') {
                    $hasRefundFailed = true;
                }
            } elseif ($type === 'CHARGE') {
                if ($status === 'SUCCESS') {
                    $hasChargeSuccess = true;
                } elseif ($status === 'PENDING') {
                    $hasChargePending = true;
                } elseif ($status === 'CONFLICT') {
                    $hasChargeConflict = true;
                }
            }
        }

        if ($hasRefundPending) {
            return 'REFUND_PENDING';
        }
        if ($hasRefundSuccess && in_array($orderStatus, ['CANCELLED', 'FAILED_DELIVERY', 'REFUNDED'], true)) {
            return 'REFUNDED';
        }
        if ($hasRefundFailed && !$hasRefundSuccess) {
            return 'REFUND_FAILED';
        }
        if (($hasConflict || $hasChargeConflict) && $orderStatus === 'CANCELLED') {
            return 'CONFLICT';
        }
        if ($hasChargeSuccess || $order['paid_at'] !== null || in_array($orderStatus, ['PAID'], true)) {
            return 'PAID';
        }
        if ($hasChargePending && $orderStatus === 'PENDING_PAYMENT') {
            return 'PENDING_VERIFICATION';
        }

        return 'UNPAID';
    }
}
