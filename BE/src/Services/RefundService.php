<?php
declare(strict_types=1);

namespace App\Services;

use App\Gateways\MockPaymentGateway;
use App\Gateways\PaymentGatewayInterface;
use App\Repositories\OrderRepository;
use App\Repositories\PaymentTransactionRepository;
use App\Support\ErrorCatalog;
use App\Support\Money;
use App\Support\OrderCode;
use PDO;

final class RefundService
{
    public const ESTIMATED_DAYS_NOTE = '1-3 ngày làm việc (Ví điện tử) hoặc 5-14 ngày làm việc (Thẻ ngân hàng)';

    public function __construct(
        private readonly PaymentTransactionRepository $txns = new PaymentTransactionRepository(),
        private readonly OrderRepository $orders = new OrderRepository(),
        private readonly OrderStateMachine $stateMachine = new OrderStateMachine(),
        private readonly PaymentGatewayInterface $gateway = new MockPaymentGateway(),
    ) {}

    /**
     * Khởi tạo hoàn tiền về đúng provider của giao dịch CHARGE gốc.
     * Phải được gọi bên trong hoặc ngoài DB transaction (hàm tự nhận $pdo).
     *
     * @return array{initiated: bool, refund_txn_ref: string, provider: string, amount: int, status: string, estimated_days: string}
     */
    public function initiateRefund(
        PDO $pdo,
        array $order,
        ?int $requestedAmount,
        string $reason,
        string $actorType,
        ?string $actorId,
        ?string $correlationId
    ): array {
        $orderId = (int)$order['order_id'];
        $charge = $this->txns->findSuccessfulCharge($pdo, $orderId);
        if ($charge === null || strtoupper((string)$charge['provider']) === 'COD') {
            throw ErrorCatalog::validation('Đơn hàng này không có giao dịch thanh toán trực tuyến để hoàn tiền.');
        }

        $chargedAmount = Money::toInt((string)$charge['amount']);
        $alreadyRefunded = $this->txns->sumRefundedOrPending($pdo, $orderId);
        $maxRefundable = max(0, $chargedAmount - $alreadyRefunded);

        $amount = $requestedAmount ?? $maxRefundable;
        if ($amount <= 0 || $amount > $maxRefundable) {
            throw ErrorCatalog::validation(
                'Số tiền hoàn không hợp lệ hoặc vượt quá số tiền có thể hoàn.',
                ['amount' => "Số tiền hoàn tối đa còn lại là {$maxRefundable}đ."]
            );
        }

        $provider = strtoupper((string)$charge['provider']);
        $refundRef = OrderCode::generateRefundRef();
        $origProviderRef = (string)($charge['provider_txn_ref'] ?? $charge['merchant_txn_ref']);

        $gwRes = $this->gateway->refund($provider, $origProviderRef, $refundRef, $amount, $reason);
        $txnStatus = ($gwRes['status'] === 'SUCCESS') ? 'SUCCESS' : 'PENDING';

        $this->txns->create($pdo, [
            'order_id'            => $orderId,
            'provider'            => $provider,
            'merchant_txn_ref'    => $refundRef,
            'provider_txn_ref'    => $gwRes['provider_txn_ref'] ?? null,
            'amount'              => Money::toDecimal($amount),
            'txn_type'            => 'REFUND',
            'status'              => $txnStatus,
            'raw_webhook_payload' => json_encode(['reason' => $reason, 'source_charge' => $charge['merchant_txn_ref']], JSON_UNESCAPED_UNICODE),
            'signature_verified'  => 1,
            'verified_at'         => $txnStatus === 'SUCCESS' ? date('Y-m-d H:i:s') : null,
        ]);

        if ($txnStatus === 'SUCCESS' && in_array($order['status'], ['CANCELLED', 'FAILED_DELIVERY', 'DELIVERED'], true)) {
            $this->stateMachine->transition(
                $pdo,
                $order,
                'REFUNDED',
                $actorType,
                $actorId,
                $reason,
                $correlationId
            );
        }

        return [
            'initiated'      => true,
            'refund_txn_ref' => $refundRef,
            'provider'       => $provider,
            'amount'         => $amount,
            'status'         => $txnStatus === 'SUCCESS' ? 'REFUNDED' : 'REFUND_PENDING',
            'estimated_days' => self::ESTIMATED_DAYS_NOTE,
        ];
    }
}
