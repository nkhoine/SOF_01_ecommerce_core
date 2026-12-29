<?php
declare(strict_types=1);

namespace App\Services;

use App\Repositories\ProductRepository;
use App\Repositories\VoucherRepository;
use App\Support\ErrorCatalog;
use App\Support\Money;
use PDO;

final class VoucherService
{
    public function __construct(
        private readonly VoucherRepository $vouchers = new VoucherRepository(),
        private readonly ProductRepository $products = new ProductRepository(),
    ) {}

    /**
     * @param int[] $skuIds
     */
    public function listAvailable(int $userId, int $merchandiseAmount, array $skuIds): array
    {
        $skuMap = $this->products->findSkusWithInventory($skuIds);
        $activeVouchers = $this->vouchers->findAllActive();

        $orderVouchers = [];
        $shippingVouchers = [];

        foreach ($activeVouchers as $v) {
            $voucherId = (int)$v['voucher_id'];
            $usageLimit = (int)$v['usage_limit'];
            $usedCount = (int)$v['used_count'];
            $remainingUses = max(0, $usageLimit - $usedCount);
            $minOrder = Money::toInt((string)$v['min_order_value']);
            $perUserLimit = (int)$v['per_user_limit'];

            $isEligible = true;
            $reason = null;
            $shortfall = 0;

            if ($remainingUses <= 0) {
                $isEligible = false;
                $reason = 'QUOTA_EXCEEDED';
            } elseif ($this->vouchers->countUserActiveUsages($voucherId, $userId) >= $perUserLimit) {
                $isEligible = false;
                $reason = 'USER_LIMIT_REACHED';
            } elseif (!$this->matchesApplicableRules($v['applicable_rules'] ?? null, array_values($skuMap))) {
                $isEligible = false;
                $reason = 'NOT_APPLICABLE';
            } elseif ($merchandiseAmount < $minOrder) {
                $isEligible = false;
                $reason = 'MIN_ORDER_NOT_MET';
                $shortfall = $minOrder - $merchandiseAmount;
            }

            $item = [
                'voucher_id'        => $voucherId,
                'code'              => (string)$v['code'],
                'voucher_scope'     => (string)$v['voucher_scope'],
                'discount_type'     => (string)$v['discount_type'],
                'discount_value'    => Money::toInt((string)$v['discount_value']),
                'max_discount'      => $v['max_discount'] !== null ? Money::toInt((string)$v['max_discount']) : null,
                'min_order_value'   => $minOrder,
                'remaining_uses'    => $remainingUses,
                'end_at'            => (string)$v['end_at'],
                'is_eligible'       => $isEligible,
                'ineligible_reason' => $reason,
                'shortfall_amount'  => $shortfall,
            ];

            if ($v['voucher_scope'] === 'SHIPPING') {
                $shippingVouchers[] = $item;
            } else {
                $orderVouchers[] = $item;
            }
        }

        return [
            'order_vouchers'    => $orderVouchers,
            'shipping_vouchers' => $shippingVouchers,
        ];
    }

    /**
     * Validate và tính giảm giá cho 1 voucher theo đúng scope.
     *
     * @param array<int, array> $skuRows danh sách SKU info từ ProductRepository::findSkusWithInventory
     * @return array{voucher_id: int, code: string, scope: string, discount_applied: int}
     */
    public function validateAndCalculate(
        int $userId,
        string $code,
        string $expectedScope,
        int $merchandiseAfterPromo,
        int $shippingFee,
        array $skuRows,
        ?PDO $pdo = null,
        bool $lockUserCheck = false
    ): array {
        $code = strtoupper(trim($code));
        $voucher = $this->vouchers->findByCode($code, $pdo);

        if ($voucher === null || (int)$voucher['is_active'] !== 1) {
            throw ErrorCatalog::voucherInvalid($code);
        }

        $now = time();
        $startAt = strtotime((string)$voucher['start_at']);
        $endAt = strtotime((string)$voucher['end_at']);
        if ($now < $startAt || $now > $endAt) {
            throw ErrorCatalog::voucherInvalid($code, "Mã giảm giá {$code} nằm ngoài thời gian hiệu lực.");
        }

        if ((string)$voucher['voucher_scope'] !== $expectedScope) {
            throw ErrorCatalog::voucherStackingViolation(
                "Mã {$code} thuộc nhóm {$voucher['voucher_scope']}, không thể áp dụng vào ô {$expectedScope}."
            );
        }

        if ((int)$voucher['used_count'] >= (int)$voucher['usage_limit']) {
            throw ErrorCatalog::voucherQuotaExceeded($code, "Mã giảm giá {$code} đã hết tổng lượt sử dụng.");
        }

        $voucherId = (int)$voucher['voucher_id'];
        $userUsed = $this->vouchers->countUserActiveUsages($voucherId, $userId, $pdo, $lockUserCheck);
        if ($userUsed >= (int)$voucher['per_user_limit']) {
            throw ErrorCatalog::voucherQuotaExceeded($code, "Bạn đã dùng hết lượt sử dụng của mã {$code}.");
        }

        if (!$this->matchesApplicableRules($voucher['applicable_rules'] ?? null, $skuRows)) {
            throw ErrorCatalog::voucherInvalid($code, "Mã giảm giá {$code} không áp dụng cho các sản phẩm trong đơn hàng.");
        }

        $minOrder = Money::toInt((string)$voucher['min_order_value']);
        if ($merchandiseAfterPromo < $minOrder) {
            throw ErrorCatalog::voucherMinOrderNotMet($code, $minOrder, $merchandiseAfterPromo);
        }

        $baseAmount = $expectedScope === 'SHIPPING' ? $shippingFee : $merchandiseAfterPromo;
        $discount = $this->computeDiscountAmount($voucher, $baseAmount);

        if ($expectedScope === 'SHIPPING') {
            $discount = min($discount, $shippingFee); // Khóa cứng trần voucher vận chuyển
        } else {
            $discount = min($discount, $merchandiseAfterPromo);
        }

        return [
            'voucher_id'       => $voucherId,
            'code'             => (string)$voucher['code'],
            'scope'            => $expectedScope,
            'discount_applied' => $discount,
        ];
    }

    private function computeDiscountAmount(array $voucher, int $baseAmount): int
    {
        if ($baseAmount <= 0) {
            return 0;
        }

        $type = (string)$voucher['discount_type'];
        if ($type === 'FIXED_AMOUNT') {
            $calc = Money::toInt((string)$voucher['discount_value']);
        } else {
            $calc = Money::percentOf($baseAmount, (string)$voucher['discount_value']);
        }

        if ($voucher['max_discount'] !== null) {
            $maxDiscount = Money::toInt((string)$voucher['max_discount']);
            $calc = min($calc, $maxDiscount);
        }

        return max(0, $calc);
    }

    /**
     * @param array<int, array> $skuRows
     */
    private function matchesApplicableRules(mixed $rulesRaw, array $skuRows): bool
    {
        if ($rulesRaw === null || $rulesRaw === '') {
            return true;
        }

        $rules = is_string($rulesRaw) ? json_decode($rulesRaw, true) : $rulesRaw;
        if (!is_array($rules) || $rules === []) {
            return true;
        }

        if ($skuRows === []) {
            return false;
        }

        if (!empty($rules['categories']) && is_array($rules['categories'])) {
            $allowedCats = array_map('strval', $rules['categories']);
            $matched = false;
            foreach ($skuRows as $row) {
                if (in_array((string)($row['category_name'] ?? ''), $allowedCats, true)) {
                    $matched = true;
                    break;
                }
            }
            if (!$matched) {
                return false;
            }
        }

        if (!empty($rules['sku_ids']) && is_array($rules['sku_ids'])) {
            $allowedSkus = array_map('intval', $rules['sku_ids']);
            $matched = false;
            foreach ($skuRows as $row) {
                if (in_array((int)($row['sku_id'] ?? 0), $allowedSkus, true)) {
                    $matched = true;
                    break;
                }
            }
            if (!$matched) {
                return false;
            }
        }

        return true;
    }
}
