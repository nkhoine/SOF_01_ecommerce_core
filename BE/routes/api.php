<?php
declare(strict_types=1);

use App\Controllers\AdminCategoryController;
use App\Controllers\AdminProductController;
use App\Controllers\AdminRefundController;
use App\Controllers\AdminUserController;
use App\Controllers\AdminVoucherController;
use App\Controllers\AuthController;
use App\Controllers\CartController;
use App\Controllers\CheckoutController;
use App\Controllers\DevMockGatewayController;
use App\Controllers\OrderController;
use App\Controllers\PaymentController;
use App\Controllers\ProductController;
use App\Controllers\SkuImageController;
use App\Controllers\VoucherController;
use App\Controllers\WebhookController;
use App\Controllers\WmsController;
use App\Core\Config;
use App\Core\Database;
use App\Core\JsonResponse;
use App\Core\RedisClient;
use App\Core\Request;
use App\Core\Response;
use App\Core\Router;
use App\Middleware\AuthMiddleware;
use App\Middleware\IdempotencyMiddleware;
use App\Middleware\RateLimitMiddleware;
use App\Middleware\RoleMiddleware;
use App\Middleware\WebhookSignatureMiddleware;

/** @var Router $router */

$authMw      = [AuthMiddleware::class, 'handle'];
$idemMw      = [IdempotencyMiddleware::class, 'handle'];
$buyerOnly   = RoleMiddleware::allow('BUYER');
$wmsRoles    = RoleMiddleware::allow('WAREHOUSE', 'SELLER', 'ADMIN');
$whAdmin     = RoleMiddleware::allow('WAREHOUSE', 'ADMIN');
$sellerAdmin = RoleMiddleware::allow('ADMIN', 'SELLER');
$adminOnly   = RoleMiddleware::allow('ADMIN');

$authCtrl    = new AuthController();
$prodCtrl    = new ProductController();
$skuImgCtrl  = new SkuImageController();
$cartCtrl    = new CartController();
$chkCtrl     = new CheckoutController();
$voucherCtrl = new VoucherController();
$orderCtrl   = new OrderController();
$payCtrl     = new PaymentController();
$webhookCtrl = new WebhookController();
$wmsCtrl     = new WmsController();
$refundCtrl    = new AdminRefundController();
$adminCatCtrl  = new AdminCategoryController();
$adminProdCtrl = new AdminProductController();
$adminVouchCtrl = new AdminVoucherController();
$adminUserCtrl = new AdminUserController();

$router->group('/api/v1', function (Router $r) use (
    $authMw, $idemMw, $buyerOnly, $wmsRoles, $whAdmin, $sellerAdmin, $adminOnly,
    $authCtrl, $prodCtrl, $skuImgCtrl, $cartCtrl, $chkCtrl, $voucherCtrl,
    $orderCtrl, $payCtrl, $webhookCtrl, $wmsCtrl, $refundCtrl, $adminCatCtrl, $adminProdCtrl,
    $adminVouchCtrl, $adminUserCtrl
): void {
    // Health check
    $r->add('GET', '/health', function (Request $req): JsonResponse {
        Database::connection()->query('SELECT 1');
        return Response::success([
            'status' => 'ok',
            'db'     => 'connected',
            'redis'  => RedisClient::isAvailable() ? 'connected' : 'unavailable',
        ], 200, $req->correlationId);
    });

    // Auth
    $r->add('POST', '/auth/login', [$authCtrl, 'login'], [RateLimitMiddleware::limit('auth_login', 30, 60)]);
    $r->add('POST', '/auth/register', [$authCtrl, 'register'], [RateLimitMiddleware::limit('auth_register', 20, 60)]);
    $r->add('GET', '/auth/me', [$authCtrl, 'me'], [$authMw]);
    $r->add('PATCH', '/auth/me', [$authCtrl, 'updateMe'], [$authMw]);
    $r->add('POST', '/auth/change-password', [$authCtrl, 'changePassword'], [$authMw]);
    $r->add('PUT', '/auth/addresses', [$authCtrl, 'updateAddresses'], [$authMw]);

    // Catalog (public)
    $r->add('GET', '/products', [$prodCtrl, 'index']);
    $r->add('GET', '/products/categories', [$prodCtrl, 'categories']);
    $r->add('GET', '/products/{id}/related', [$prodCtrl, 'related']);
    $r->add('GET', '/products/{id}', [$prodCtrl, 'show']);

    // Cart & Checkout (BUYER)
    $r->add('GET', '/cart', [$cartCtrl, 'index'], [$authMw, $buyerOnly]);
    $r->add('POST', '/cart/items', [$cartCtrl, 'store'], [$authMw, $buyerOnly]);
    $r->add('PATCH', '/cart/items/{cart_item_id}', [$cartCtrl, 'update'], [$authMw, $buyerOnly]);
    $r->add('DELETE', '/cart/items/{cart_item_id}', [$cartCtrl, 'destroy'], [$authMw, $buyerOnly]);

    $r->add('POST', '/checkout/validate', [$chkCtrl, 'validate'], [$authMw, $buyerOnly]);
    $r->add('POST', '/checkout/preview', [$chkCtrl, 'preview'], [$authMw, $buyerOnly]);
    $r->add('GET', '/vouchers/available', [$voucherCtrl, 'available'], [$authMw, $buyerOnly]);

    // Orders
    $r->add('POST', '/orders', [$orderCtrl, 'store'], [$authMw, $buyerOnly, RateLimitMiddleware::limit('order_create', 60, 60), $idemMw]);
    $r->add('GET', '/orders', [$orderCtrl, 'index'], [$authMw]);
    $r->add('GET', '/orders/{order_code}', [$orderCtrl, 'show'], [$authMw]);
    $r->add('POST', '/orders/{order_code}/cancel', [$orderCtrl, 'cancel'], [$authMw, $buyerOnly, $idemMw]);
    $r->add('POST', '/orders/{order_code}/confirm-received', [$orderCtrl, 'confirmReceived'], [$authMw, $buyerOnly]);

    // Payments
    $r->add('POST', '/orders/{order_code}/payments/retry', [$payCtrl, 'retry'], [$authMw, $buyerOnly]);
    $r->add('GET', '/orders/{order_code}/payment-status', [$payCtrl, 'status'], [$authMw, $buyerOnly]);

    // Webhooks (Server-to-Server)
    $r->add('POST', '/webhooks/payments/sepay', [$webhookCtrl, 'sepay']);
    $r->add('POST', '/webhooks/payments/{provider}', [$webhookCtrl, 'payment'], [WebhookSignatureMiddleware::verify('provider')]);
    $r->add('POST', '/webhooks/shipping/{carrier}', [$webhookCtrl, 'shipping'], [WebhookSignatureMiddleware::verify('carrier')]);

    // Admin / Seller
    $r->add('POST', '/admin/orders/{order_code}/refunds', [$refundCtrl, 'store'], [$authMw, $adminOnly, $idemMw]);
    $r->add('GET', '/admin/categories', [$adminCatCtrl, 'index'], [$authMw, $sellerAdmin]);
    $r->add('POST', '/admin/categories', [$adminCatCtrl, 'store'], [$authMw, $sellerAdmin]);
    $r->add('PATCH', '/admin/categories/{category_id}', [$adminCatCtrl, 'update'], [$authMw, $sellerAdmin]);
    $r->add('DELETE', '/admin/categories/{category_id}', [$adminCatCtrl, 'destroy'], [$authMw, $sellerAdmin]);
    $r->add('GET', '/admin/products', [$adminProdCtrl, 'index'], [$authMw, $sellerAdmin]);
    $r->add('GET', '/admin/products/{product_id}', [$adminProdCtrl, 'show'], [$authMw, $sellerAdmin]);
    $r->add('POST', '/admin/products', [$adminProdCtrl, 'store'], [$authMw, $sellerAdmin]);
    $r->add('PATCH', '/admin/products/{product_id}', [$adminProdCtrl, 'update'], [$authMw, $sellerAdmin]);
    $r->add('DELETE', '/admin/products/{product_id}', [$adminProdCtrl, 'destroy'], [$authMw, $sellerAdmin]);
    $r->add('POST', '/admin/products/{product_id}/skus', [$adminProdCtrl, 'storeSku'], [$authMw, $sellerAdmin]);
    $r->add('PATCH', '/admin/skus/{sku_id}', [$adminProdCtrl, 'updateSku'], [$authMw, $sellerAdmin]);
    $r->add('DELETE', '/admin/skus/{sku_id}', [$adminProdCtrl, 'destroySku'], [$authMw, $sellerAdmin]);
    $r->add('POST', '/admin/skus/{sku_id}/image', [$skuImgCtrl, 'upload'], [$authMw, $sellerAdmin]);
    $r->add('GET', '/admin/vouchers', [$adminVouchCtrl, 'index'], [$authMw, $sellerAdmin]);
    $r->add('POST', '/admin/vouchers', [$adminVouchCtrl, 'store'], [$authMw, $sellerAdmin]);
    $r->add('PATCH', '/admin/vouchers/{voucher_id}', [$adminVouchCtrl, 'update'], [$authMw, $sellerAdmin]);
    $r->add('GET', '/admin/users', [$adminUserCtrl, 'index'], [$authMw, $adminOnly]);
    $r->add('PATCH', '/admin/users/{user_id}', [$adminUserCtrl, 'update'], [$authMw, $adminOnly]);

    // WMS
    $r->add('GET', '/wms/orders', [$wmsCtrl, 'orders'], [$authMw, $wmsRoles]);
    $r->add('POST', '/wms/orders/{order_code}/confirm', [$wmsCtrl, 'confirm'], [$authMw, $wmsRoles, $idemMw]);
    $r->add('POST', '/wms/orders/{order_code}/cancel-requests/decision', [$wmsCtrl, 'cancelDecision'], [$authMw, $wmsRoles]);
    $r->add('POST', '/wms/orders/{order_code}/confirm-return-stock', [$wmsCtrl, 'confirmReturnStock'], [$authMw, $whAdmin, $idemMw]);

    // Dev Mock Gateway (chỉ bật ở local)
    if (Config::isLocal()) {
        $devCtrl = new DevMockGatewayController();
        $r->add('POST', '/dev/mock-gateway/pay/{merchant_txn_ref}', [$devCtrl, 'pay']);
    }
});
