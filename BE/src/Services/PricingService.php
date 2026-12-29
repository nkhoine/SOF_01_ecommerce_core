<?php
declare(strict_types=1);

namespace App\Services;

use App\Core\Config;
use App\Gateways\CarrierGatewayInterface;
use App\Gateways\MockCarrierGateway;
use App\Repositories\ProductRepository;
use App\Repositories\UserRepository;
use App\Support\ErrorCatalog;
use App\Support\Money;
use App\Support\OrderCode;
use PDO;

final class PricingService
{
    public function __construct(
        private readonly ProductRepository $products = new ProductRepository(),
        private readonly UserRepository $users = new UserRepository(),
        private readonly VoucherService $vouchers = new VoucherService(),
        private readonly CarrierGatewayInterface $carrier = new MockCarrierGateway(),
        private readonly PricingTokenService $pricingTokens = new PricingTokenService(),
    ) {}

    /**
     * Gộp các dòng trùng sku_id và sắp xếp sku_id ASC (chống Deadlock khi khóa DB).
     *
     * @param array<int, array> $rawItems
     * @return array<int, array{sku_id: int, quantity: int, client_unit_price: ?int}>
     */
    public static function normalizeItems(array $rawItems): array
    {
        $merged = [];
        foreach ($rawItems as $item) {
            $skuId = (int)($item['sku_id'] ?? 0);
            $qty = (int)($item['quantity'] ?? 0);
            $clientPrice = array_key_exists('client_unit_price', $item) && $item['client_unit_price'] !== null
                ? Money::toInt(is_numeric($item['client_unit_price']) ? (string)(int)round((float)$item['client_unit_price']) : 0)
                : null;

            if (!isset($merged[$skuId])) {
                $merged[$skuId] = [
                    'sku_id'            => $skuId,
                    'quantity'          => $qty,
                    'client_unit_price' => $clientPrice,
                ];
            } else {
                $merged[$skuId]['quantity'] += $qty;
                if ($clientPrice !== null) {
                    $merged[$skuId]['client_unit_price'] = $clientPrice;
                }
            }
        }
        ksort($merged);
        return array_values($merged);
    }

    /**
     * Tính toán đầy đủ cho POST /checkout/preview và POST /orders (nguồn tính duy nhất).
     *
     * @param array<int, array{sku_id:int, quantity:int, client_unit_price?:?int}> $normalizedItems
     */
    public function calculate(
        int $userId,
        array $normalizedItems,
        array $shippingAddress,
        string $carrierCode,
        ?string $orderVoucherCode,
        ?string $shippingVoucherCode,
        string $paymentMethod,
        ?PDO $pdo = null,
        bool $lockVoucherUserCheck = false,
        bool $checkStock = false
    ): array {
        $skuIds = array_column($normalizedItems, 'sku_id');
        $skuMap = $this->products->findSkusWithInventory($skuIds, $pdo);

        $unavailable = [];
        $outOfStock = [];
        $skuRowsUsed = [];
        $subtotal = 0;
        $productDiscount = 0;
        $totalWeight = 0;
        $tokenItems = [];

        foreach ($normalizedItems as $reqItem) {
            $skuId = $reqItem['sku_id'];
            $qty = $reqItem['quantity'];
            $row = $skuMap[$skuId] ?? null;

            if ($row === null || $row['sku_status'] !== 'ACTIVE' || $row['product_status'] !== 'ACTIVE') {
                $unavailable[] = [
                    'sku_id'       => $skuId,
                    'sku_code'     => $row['sku_code'] ?? null,
                    'product_name' => $row['product_name'] ?? null,
                    'sku_status'   => $row['sku_status'] ?? 'NOT_FOUND',
                    'reason'       => $row === null ? 'SKU_NOT_FOUND' : 'SKU_UNAVAILABLE',
                ];
                continue;
            }

            $avail = (int)$row['available_stock'];
            if ($checkStock && $avail < $qty) {
                $variant = json_decode((string)$row['variant_attributes'], true) ?: [];
                $outOfStock[] = [
                    'sku_id'        => $skuId,
                    'sku_code'      => (string)$row['sku_code'],
                    'product_name'  => (string)$row['product_name'],
                    'variant_text'  => OrderCode::variantText($variant),
                    'image_url'     => $row['thumbnail_url'],
                    'requested_qty' => $qty,
                    'available_qty' => max(0, $avail),
                    'sku_status'    => (string)$row['sku_status'],
                    'reason'        => $avail <= 0 ? 'OUT_OF_STOCK' : 'INSUFFICIENT_STOCK',
                ];
            }

            $basePrice = Money::toInt((string)$row['base_price']);
            $salePrice = Money::toInt((string)$row['sale_price']);

            $subtotal += $basePrice * $qty;
            $productDiscount += ($basePrice - $salePrice) * $qty;
            $totalWeight += ((int)$row['weight_grams']) * $qty;
            $skuRowsUsed[] = $row;

            $tokenItems[] = [
                'sku_id'     => $skuId,
                'quantity'   => $qty,
                'unit_price' => $salePrice,
            ];
        }

        if ($unavailable !== []) {
            throw ErrorCatalog::skuUnavailable($unavailable);
        }
        if ($checkStock && $outOfStock !== []) {
            throw ErrorCatalog::outOfStock($outOfStock);
        }

        $merchandiseAfterPromo = max(0, $subtotal - $productDiscount);
        $quote = $this->carrier->quoteFee(
            strtoupper($carrierCode),
            (string)$shippingAddress['province_code'],
            $totalWeight
        );
        $shippingFee = (int)$quote['shipping_fee'];

        $appliedVouchers = [];
        $orderVoucherDiscount = 0;
        if ($orderVoucherCode !== null && trim($orderVoucherCode) !== '') {
            $applied = $this->vouchers->validateAndCalculate(
                $userId,
                $orderVoucherCode,
                'ORDER',
                $merchandiseAfterPromo,
                $shippingFee,
                $skuRowsUsed,
                $pdo,
                $lockVoucherUserCheck
            );
            $orderVoucherDiscount = $applied['discount_applied'];
            $appliedVouchers[] = $applied;
        }

        $shippingVoucherDiscount = 0;
        if ($shippingVoucherCode !== null && trim($shippingVoucherCode) !== '') {
            $applied = $this->vouchers->validateAndCalculate(
                $userId,
                $shippingVoucherCode,
                'SHIPPING',
                $merchandiseAfterPromo,
                $shippingFee,
                $skuRowsUsed,
                $pdo,
                $lockVoucherUserCheck
            );
            $shippingVoucherDiscount = $applied['discount_applied'];
            $appliedVouchers[] = $applied;
        }

        // Khớp CHECK chk_order_total_formula & chk_shipping_voucher_cap
        $shippingVoucherDiscount = min($shippingVoucherDiscount, $shippingFee);
        $totalAmount = max(0, $subtotal - $productDiscount - $orderVoucherDiscount)
                     + max(0, $shippingFee - $shippingVoucherDiscount);
        $totalDiscount = $productDiscount + $orderVoucherDiscount + $shippingVoucherDiscount;

        $user = $this->users->findById($userId, $pdo);
        $isCodBlocked = (int)($user['is_cod_blocked'] ?? 0) === 1;
        $maxCod = Config::int('COD_MAX_AMOUNT', 5000000);

        $codAllowed = true;
        $codDisabledReason = null;
        if ($isCodBlocked) {
            $codAllowed = false;
            $codDisabledReason = 'ACCOUNT_COD_BLOCKED';
        } elseif ($totalAmount > $maxCod) {
            $codAllowed = false;
            $codDisabledReason = 'COD_LIMIT_EXCEEDED';
        }

        $issued = $this->pricingTokens->issue([
            'user_id'                   => $userId,
            'items'                     => $tokenItems,
            'shipping_fee'              => $shippingFee,
            'order_voucher_discount'    => $orderVoucherDiscount,
            'shipping_voucher_discount' => $shippingVoucherDiscount,
            'total_amount'              => $totalAmount,
        ]);

        return [
            'pricing' => [
                'subtotal'                  => $subtotal,
                'product_discount_amount'   => $productDiscount,
                'merchandise_after_promo'   => $merchandiseAfterPromo,
                'order_voucher_discount'    => $orderVoucherDiscount,
                'shipping_fee'              => $shippingFee,
                'shipping_voucher_discount' => $shippingVoucherDiscount,
                'total_discount_amount'     => $totalDiscount,
                'total_amount'              => $totalAmount,
            ],
            'shipping_quote' => [
                'carrier_code'            => $quote['carrier_code'],
                'service_name'            => $quote['service_name'],
                'estimated_delivery_date' => $quote['estimated_delivery_date'],
                'total_weight_grams'      => $quote['total_weight_grams'],
            ],
            'applied_vouchers' => $appliedVouchers,
            'payment_method_status' => [
                'selected'             => strtoupper($paymentMethod),
                'is_zero_amount_order' => $totalAmount === 0,
                'cod_allowed'          => $codAllowed,
                'cod_disabled_reason'  => $codDisabledReason,
                'max_cod_amount'       => $maxCod,
            ],
            'pricing_token'            => $issued['token'],
            'pricing_token_expires_at' => $issued['expires_at'],
            '_sku_map'                 => $skuMap,
            '_is_cod_blocked'          => $isCodBlocked,
            '_max_cod_amount'          => $maxCod,
        ];
    }

    /**
     * Xây dựng dữ liệu price_diffs chuẩn EX-05 khi có chênh lệch giá.
     */
    public function buildPriceDiffDetails(
        array $normalizedItems,
        array $calcResult,
        int $clientExpectedTotal,
        ?array $decodedToken
    ): array {
        $skuMap = $calcResult['_sku_map'];
        $tokenPriceBySku = [];
        if (is_array($decodedToken['items'] ?? null)) {
            foreach ($decodedToken['items'] as $ti) {
                $tokenPriceBySku[(int)$ti['sku_id']] = (int)$ti['unit_price'];
            }
        }

        $priceDiffs = [];
        foreach ($normalizedItems as $item) {
            $skuId = $item['sku_id'];
            $row = $skuMap[$skuId] ?? null;
            if ($row === null) {
                continue;
            }
            $newPrice = Money::toInt((string)$row['sale_price']);
            $oldPrice = $item['client_unit_price'] ?? ($tokenPriceBySku[$skuId] ?? $newPrice);
            if ($oldPrice !== $newPrice) {
                $variant = json_decode((string)$row['variant_attributes'], true) ?: [];
                $priceDiffs[] = [
                    'sku_id'       => $skuId,
                    'sku_code'     => (string)$row['sku_code'],
                    'product_name' => (string)$row['product_name'],
                    'variant_text' => OrderCode::variantText($variant),
                    'quantity'     => $item['quantity'],
                    'old_price'    => $oldPrice,
                    'new_price'    => $newPrice,
                    'diff_amount'  => $newPrice - $oldPrice,
                ];
            }
        }

        $oldShippingFee = is_array($decodedToken) && isset($decodedToken['shipping_fee'])
            ? (int)$decodedToken['shipping_fee']
            : (int)$calcResult['pricing']['shipping_fee'];

        return [
            'price_diffs'       => $priceDiffs,
            'shipping_fee_diff' => [
                'old_shipping_fee' => $oldShippingFee,
                'new_shipping_fee' => (int)$calcResult['pricing']['shipping_fee'],
            ],
            'voucher_impact' => [
                'still_valid'               => true,
                'order_voucher_discount'    => (int)$calcResult['pricing']['order_voucher_discount'],
                'shipping_voucher_discount' => (int)$calcResult['pricing']['shipping_voucher_discount'],
            ],
            'client_expected_total' => $clientExpectedTotal,
            'recalculated_total'    => (int)$calcResult['pricing']['total_amount'],
            'new_pricing_token'     => $calcResult['pricing_token'],
        ];
    }
}
