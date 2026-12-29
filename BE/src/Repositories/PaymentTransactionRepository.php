<?php
declare(strict_types=1);

namespace App\Repositories;

use App\Core\Database;
use App\Support\Money;
use PDO;

final class PaymentTransactionRepository
{
    public function create(PDO $pdo, array $data): int
    {
        $sql = 'INSERT INTO payment_transactions (
                    order_id, provider, merchant_txn_ref, provider_txn_ref,
                    amount, txn_type, status, raw_webhook_payload,
                    signature_verified, verified_at
                ) VALUES (
                    :order_id, :provider, :merchant_txn_ref, :provider_txn_ref,
                    :amount, :txn_type, :status, :raw_webhook_payload,
                    :signature_verified, :verified_at
                )';
        $stmt = $pdo->prepare($sql);
        $stmt->execute([
            ':order_id'            => $data['order_id'],
            ':provider'            => $data['provider'],
            ':merchant_txn_ref'    => $data['merchant_txn_ref'],
            ':provider_txn_ref'    => $data['provider_txn_ref'] ?? null,
            ':amount'              => $data['amount'],
            ':txn_type'            => $data['txn_type'],
            ':status'              => $data['status'] ?? 'PENDING',
            ':raw_webhook_payload' => $data['raw_webhook_payload'] ?? null,
            ':signature_verified'  => (int)($data['signature_verified'] ?? 0),
            ':verified_at'         => $data['verified_at'] ?? null,
        ]);
        return (int)$pdo->lastInsertId();
    }

    public function findByOrderId(int $orderId, ?PDO $pdo = null): array
    {
        $conn = $pdo ?? Database::connection();
        $stmt = $conn->prepare(
            'SELECT * FROM payment_transactions WHERE order_id = :oid ORDER BY created_at DESC, transaction_id DESC'
        );
        $stmt->execute([':oid' => $orderId]);
        return $stmt->fetchAll();
    }

    /**
     * @param int[] $orderIds
     * @return array<int, array<int, array>>
     */
    public function findByOrderIds(array $orderIds): array
    {
        if ($orderIds === []) {
            return [];
        }
        $placeholders = implode(',', array_fill(0, count($orderIds), '?'));
        $stmt = Database::connection()->prepare(
            "SELECT * FROM payment_transactions WHERE order_id IN ({$placeholders}) ORDER BY transaction_id DESC"
        );
        $stmt->execute(array_values($orderIds));
        $grouped = [];
        foreach ($stmt->fetchAll() as $row) {
            $grouped[(int)$row['order_id']][] = $row;
        }
        return $grouped;
    }

    public function findByMerchantRef(string $merchantTxnRef, ?PDO $pdo = null): ?array
    {
        $conn = $pdo ?? Database::connection();
        $stmt = $conn->prepare(
            'SELECT * FROM payment_transactions WHERE merchant_txn_ref = :ref LIMIT 1'
        );
        $stmt->execute([':ref' => $merchantTxnRef]);
        $row = $stmt->fetch();
        return $row ?: null;
    }

    public function findByProviderRef(PDO $pdo, string $provider, string $providerTxnRef, string $txnType): ?array
    {
        $stmt = $pdo->prepare(
            'SELECT * FROM payment_transactions
             WHERE provider = :provider AND provider_txn_ref = :pref AND txn_type = :type
             LIMIT 1'
        );
        $stmt->execute([
            ':provider' => $provider,
            ':pref'     => $providerTxnRef,
            ':type'     => $txnType,
        ]);
        $row = $stmt->fetch();
        return $row ?: null;
    }

    public function findSuccessfulCharge(PDO $pdo, int $orderId): ?array
    {
        $stmt = $pdo->prepare(
            "SELECT * FROM payment_transactions
             WHERE order_id = :oid AND txn_type = 'CHARGE' AND status IN ('SUCCESS', 'CONFLICT')
             ORDER BY transaction_id DESC LIMIT 1"
        );
        $stmt->execute([':oid' => $orderId]);
        $row = $stmt->fetch();
        return $row ?: null;
    }

    public function findLatestPendingCharge(PDO $pdo, int $orderId): ?array
    {
        $stmt = $pdo->prepare(
            "SELECT * FROM payment_transactions
             WHERE order_id = :oid AND txn_type = 'CHARGE' AND status = 'PENDING'
             ORDER BY transaction_id DESC LIMIT 1"
        );
        $stmt->execute([':oid' => $orderId]);
        $row = $stmt->fetch();
        return $row ?: null;
    }

    public function countChargesByOrder(PDO $pdo, int $orderId): int
    {
        $stmt = $pdo->prepare(
            "SELECT COUNT(*) FROM payment_transactions WHERE order_id = :oid AND txn_type = 'CHARGE'"
        );
        $stmt->execute([':oid' => $orderId]);
        return (int)$stmt->fetchColumn();
    }

    public function sumRefundedOrPending(PDO $pdo, int $orderId): int
    {
        $stmt = $pdo->prepare(
            "SELECT COALESCE(SUM(amount), 0) FROM payment_transactions
             WHERE order_id = :oid AND txn_type = 'REFUND' AND status IN ('PENDING', 'SUCCESS')"
        );
        $stmt->execute([':oid' => $orderId]);
        return Money::toInt((string)$stmt->fetchColumn());
    }

    public function markPendingChargesFailed(PDO $pdo, int $orderId): void
    {
        $stmt = $pdo->prepare(
            "UPDATE payment_transactions
             SET status = 'FAILED'
             WHERE order_id = :oid AND txn_type = 'CHARGE' AND status = 'PENDING'"
        );
        $stmt->execute([':oid' => $orderId]);
    }

    public function updateStatus(PDO $pdo, int $transactionId, array $fields): void
    {
        $sets = [];
        $params = [':tid' => $transactionId];
        foreach ($fields as $col => $val) {
            $sets[] = "`{$col}` = :f_{$col}";
            $params[":f_{$col}"] = $val;
        }
        $sql = 'UPDATE payment_transactions SET ' . implode(', ', $sets) . ' WHERE transaction_id = :tid';
        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
    }

    public function findPendingChargesOlderThanMinutes(int $minutes, int $limit = 100): array
    {
        $stmt = Database::connection()->prepare(
            "SELECT pt.*, o.order_code, o.status AS order_status
             FROM payment_transactions pt
             INNER JOIN orders o ON o.order_id = pt.order_id
             WHERE pt.txn_type = 'CHARGE'
               AND pt.status = 'PENDING'
               AND pt.provider <> 'COD'
               AND pt.created_at <= NOW() - INTERVAL :mins MINUTE
             ORDER BY pt.created_at ASC
             LIMIT :lim"
        );
        $stmt->bindValue(':mins', $minutes, PDO::PARAM_INT);
        $stmt->bindValue(':lim', $limit, PDO::PARAM_INT);
        $stmt->execute();
        return $stmt->fetchAll();
    }
}
