<?php
declare(strict_types=1);

namespace App\Support;

final class Money
{
    /**
     * Chuyển chuỗi DECIMAL(15,2) từ MySQL sang integer VND (dùng bcmath, không dùng float).
     */
    public static function toInt(string|int $amount): int
    {
        if (is_int($amount)) {
            return $amount;
        }
        $trimmed = trim($amount);
        if ($trimmed === '') {
            return 0;
        }
        return (int)bcadd($trimmed, '0', 0);
    }

    /**
     * Chuyển integer VND sang chuỗi DECIMAL(15,2) để ghi vào MySQL.
     */
    public static function toDecimal(int $amount): string
    {
        return $amount . '.00';
    }

    /**
     * Tính phần trăm giảm giá an toàn bằng bcmath (làm tròn xuống đơn vị đồng).
     */
    public static function percentOf(int $baseAmount, string|int $percentValue): int
    {
        if ($baseAmount <= 0) {
            return 0;
        }
        $product = bcmul((string)$baseAmount, (string)$percentValue, 6);
        $result = bcdiv($product, '100', 0);
        return max(0, (int)$result);
    }
}
