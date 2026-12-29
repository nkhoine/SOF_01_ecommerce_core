<?php
declare(strict_types=1);

namespace App\Services;

use App\Core\Config;
use App\Repositories\CartRepository;
use App\Repositories\ProductRepository;
use App\Repositories\UserRepository;
use App\Support\ErrorCatalog;
use App\Support\Money;
use App\Support\OrderCode;

final class CartService
{
    public function __construct(
        private readonly CartRepository $carts = new CartRepository(),
        private readonly ProductRepository $products = new ProductRepository(),
        private readonly UserRepository $users = new UserRepository(),
    ) {}

    public function getCart(int $userId): array
    {
        $rows = $this->carts->getItemsByUser($userId);
        $items = [];
        $totalQty = 0;

        foreach ($rows as $row) {
            $qty = (int)$row['quantity'];
            $avail = max(0, (int)$row['available_stock']);
            $basePrice = Money::toInt((string)$row['base_price']);
            $salePrice = Money::toInt((string)$row['sale_price']);
            $isActive = ($row['sku_status'] === 'ACTIVE' && $row['product_status'] === 'ACTIVE');

            $warningCode = null;
            $isPurchasable = true;
            if (!$isActive) {
                $warningCode = 'SKU_UNAVAILABLE';
                $isPurchasable = false;
            } elseif ($avail === 0) {
                $warningCode = 'OUT_OF_STOCK';
                $isPurchasable = false;
            } elseif ($qty > $avail) {
                $warningCode = 'INSUFFICIENT_STOCK';
                $isPurchasable = false;
            }

            $totalQty += $qty;
            $items[] = [
                'cart_item_id'       => (int)$row['cart_item_id'],
                'product_id'         => (int)$row['product_id'],
                'sku_id'             => (int)$row['sku_id'],
                'sku_code'           => (string)$row['sku_code'],
                'product_name'       => (string)$row['product_name'],
                'variant_attributes' => json_decode((string)$row['variant_attributes'], true) ?: new \stdClass(),
                'thumbnail_url'      => $row['thumbnail_url'],
                'quantity'           => $qty,
                'base_price'         => $basePrice,
                'sale_price'         => $salePrice,
                'line_total'         => $salePrice * $qty,
                'available_stock'    => $avail,
                'sku_status'         => (string)$row['sku_status'],
                'is_purchasable'     => $isPurchasable,
                'warning_code'       => $warningCode,
            ];
        }

        return [
            'items'             => $items,
            'total_items_count' => count($items),
            'total_quantity'    => $totalQty,
        ];
    }

    public function addItem(int $userId, int $skuId, int $quantity): array
    {
        $map = $this->products->findSkusWithInventory([$skuId]);
        $sku = $map[$skuId] ?? null;
        if ($sku === null || $sku['sku_status'] !== 'ACTIVE' || $sku['product_status'] !== 'ACTIVE') {
            throw ErrorCatalog::skuUnavailable([
                ['sku_id' => $skuId, 'sku_status' => $sku['sku_status'] ?? 'NOT_FOUND', 'reason' => 'SKU_UNAVAILABLE'],
            ]);
        }

        $existing = $this->carts->findItemByUserAndSku($userId, $skuId);
        $newQty = ($existing ? (int)$existing['quantity'] : 0) + $quantity;
        $avail = max(0, (int)$sku['available_stock']);

        if ($newQty > $avail) {
            $variant = json_decode((string)$sku['variant_attributes'], true) ?: [];
            throw ErrorCatalog::outOfStock([[
                'sku_id'        => $skuId,
                'sku_code'      => (string)$sku['sku_code'],
                'product_name'  => (string)$sku['product_name'],
                'variant_text'  => OrderCode::variantText($variant),
                'image_url'     => $sku['thumbnail_url'],
                'requested_qty' => $newQty,
                'available_qty' => $avail,
                'sku_status'    => (string)$sku['sku_status'],
                'reason'        => $avail <= 0 ? 'OUT_OF_STOCK' : 'INSUFFICIENT_STOCK',
            ]]);
        }

        $cartItemId = $this->carts->upsertAdd($userId, $skuId, $quantity);
        return [
            'cart_item_id'    => $cartItemId,
            'sku_id'          => $skuId,
            'quantity'        => $newQty,
            'available_stock' => $avail,
        ];
    }

    public function updateItem(int $userId, int $cartItemId, int $quantity): array
    {
        $existing = $this->carts->findItemByIdAndUser($cartItemId, $userId);
        if ($existing === null) {
            throw ErrorCatalog::notFound('Không tìm thấy sản phẩm trong giỏ hàng.');
        }

        $skuId = (int)$existing['sku_id'];
        $map = $this->products->findSkusWithInventory([$skuId]);
        $sku = $map[$skuId] ?? null;
        if ($sku === null || $sku['sku_status'] !== 'ACTIVE' || $sku['product_status'] !== 'ACTIVE') {
            throw ErrorCatalog::skuUnavailable([
                ['sku_id' => $skuId, 'sku_status' => $sku['sku_status'] ?? 'NOT_FOUND', 'reason' => 'SKU_UNAVAILABLE'],
            ]);
        }

        $avail = max(0, (int)$sku['available_stock']);
        if ($quantity > $avail) {
            $variant = json_decode((string)$sku['variant_attributes'], true) ?: [];
            throw ErrorCatalog::outOfStock([[
                'sku_id'        => $skuId,
                'sku_code'      => (string)$sku['sku_code'],
                'product_name'  => (string)$sku['product_name'],
                'variant_text'  => OrderCode::variantText($variant),
                'image_url'     => $sku['thumbnail_url'],
                'requested_qty' => $quantity,
                'available_qty' => $avail,
                'sku_status'    => (string)$sku['sku_status'],
                'reason'        => $avail <= 0 ? 'OUT_OF_STOCK' : 'INSUFFICIENT_STOCK',
            ]]);
        }

        $this->carts->updateQuantity($cartItemId, $userId, $quantity);
        return [
            'cart_item_id'    => $cartItemId,
            'sku_id'          => $skuId,
            'quantity'        => $quantity,
            'available_stock' => $avail,
        ];
    }

    public function deleteItem(int $userId, int $cartItemId): array
    {
        $deleted = $this->carts->deleteItem($cartItemId, $userId);
        if (!$deleted) {
            throw ErrorCatalog::notFound('Không tìm thấy sản phẩm trong giỏ hàng.');
        }
        return ['deleted' => true, 'cart_item_id' => $cartItemId];
    }

    /**
     * @param array<int, array> $rawItems
     */
    public function validateCheckout(int $userId, array $rawItems): array
    {
        $normalized = PricingService::normalizeItems($rawItems);
        $skuMap = $this->products->findSkusWithInventory(array_column($normalized, 'sku_id'));

        $unavailable = [];
        $outOfStock = [];
        $validatedItems = [];
        $warnings = [];

        foreach ($normalized as $reqItem) {
            $skuId = $reqItem['sku_id'];
            $qty = $reqItem['quantity'];
            $clientPrice = $reqItem['client_unit_price'];
            $sku = $skuMap[$skuId] ?? null;

            if ($sku === null || $sku['sku_status'] !== 'ACTIVE' || $sku['product_status'] !== 'ACTIVE') {
                $unavailable[] = [
                    'sku_id'       => $skuId,
                    'sku_code'     => $sku['sku_code'] ?? null,
                    'product_name' => $sku['product_name'] ?? null,
                    'sku_status'   => $sku['sku_status'] ?? 'NOT_FOUND',
                    'reason'       => $sku === null ? 'SKU_NOT_FOUND' : 'SKU_UNAVAILABLE',
                ];
                continue;
            }

            $avail = max(0, (int)$sku['available_stock']);
            $variant = json_decode((string)$sku['variant_attributes'], true) ?: [];
            if ($avail < $qty) {
                $outOfStock[] = [
                    'sku_id'        => $skuId,
                    'sku_code'      => (string)$sku['sku_code'],
                    'product_name'  => (string)$sku['product_name'],
                    'variant_text'  => OrderCode::variantText($variant),
                    'image_url'     => $sku['thumbnail_url'],
                    'requested_qty' => $qty,
                    'available_qty' => $avail,
                    'sku_status'    => (string)$sku['sku_status'],
                    'reason'        => $avail <= 0 ? 'OUT_OF_STOCK' : 'INSUFFICIENT_STOCK',
                ];
                continue;
            }

            $basePrice = Money::toInt((string)$sku['base_price']);
            $salePrice = Money::toInt((string)$sku['sale_price']);
            $priceChanged = ($clientPrice !== null && $clientPrice !== $salePrice);
            if ($priceChanged) {
                $warnings[] = [
                    'code'      => 'PRICE_CHANGED_FROM_CART',
                    'sku_id'    => $skuId,
                    'old_price' => $clientPrice,
                    'new_price' => $salePrice,
                ];
            }

            $validatedItems[] = [
                'product_id'              => (int)$sku['product_id'],
                'sku_id'                  => $skuId,
                'sku_code'                => (string)$sku['sku_code'],
                'product_name'            => (string)$sku['product_name'],
                'variant_attributes'      => $variant ?: new \stdClass(),
                'thumbnail_url'           => $sku['thumbnail_url'],
                'quantity'                => $qty,
                'base_price'              => $basePrice,
                'sale_price'              => $salePrice,
                'price_changed_from_cart' => $priceChanged,
                'available_stock'         => $avail,
                'weight_grams'            => (int)$sku['weight_grams'],
                'dimensions_cm'           => $sku['dimensions_cm'] ? json_decode((string)$sku['dimensions_cm'], true) : null,
            ];
        }

        if ($unavailable !== []) {
            throw ErrorCatalog::skuUnavailable($unavailable);
        }
        if ($outOfStock !== []) {
            throw ErrorCatalog::outOfStock($outOfStock);
        }

        $user = $this->users->findById($userId);
        $isCodBlocked = (int)($user['is_cod_blocked'] ?? 0) === 1;

        return [
            'is_valid'        => true,
            'validated_items' => $validatedItems,
            'cod_eligibility' => [
                'allowed'        => !$isCodBlocked,
                'max_cod_amount' => Config::int('COD_MAX_AMOUNT', 5000000),
                'blocked_reason' => $isCodBlocked ? 'Tài khoản bị khóa COD do tỷ lệ giao hàng thất bại vượt ngưỡng.' : null,
            ],
            'warnings' => $warnings,
        ];
    }
}
