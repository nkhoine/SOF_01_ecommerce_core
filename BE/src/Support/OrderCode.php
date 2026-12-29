<?php
declare(strict_types=1);

namespace App\Support;

final class OrderCode
{
    public static function generateOrderCode(): string
    {
        $date = date('Ymd');
        $hex = strtoupper(bin2hex(random_bytes(3)));
        return "ORD-{$date}-{$hex}";
    }

    public static function generateTxnRef(string $orderCode, int $seq = 1): string
    {
        $suffix = substr($orderCode, 4); // YYYYMMDD-XXXXXX
        return sprintf('TXN-%s-%02d', $suffix, $seq);
    }

    public static function generateRefundRef(): string
    {
        $date = date('Ymd');
        $rand = strtoupper(bin2hex(random_bytes(2)));
        return "RF-{$date}-{$rand}";
    }

    public static function variantText(array $variantAttributes): string
    {
        $parts = [];
        foreach ($variantAttributes as $key => $val) {
            if ($key === 'size' && is_scalar($val)) {
                $parts[] = 'Size ' . $val;
            } elseif (is_scalar($val)) {
                $parts[] = (string)$val;
            }
        }
        return implode(' / ', $parts);
    }
}
