<?php
declare(strict_types=1);

namespace App\Support;

use App\Core\ApiException;

final class ErrorCatalog
{
    public const ERR_INV_OUT_OF_STOCK          = 'ERR_INV_OUT_OF_STOCK';
    public const ERR_SKU_UNAVAILABLE           = 'ERR_SKU_UNAVAILABLE';
    public const ERR_ORD_PAYMENT_TIMEOUT       = 'ERR_ORD_PAYMENT_TIMEOUT';
    public const ERR_PAY_PENDING_RECONCILE     = 'ERR_PAY_PENDING_RECONCILE';
    public const ERR_PAY_CONFLICT_LATE_WEBHOOK = 'ERR_PAY_CONFLICT_LATE_WEBHOOK';
    public const ERR_ORD_PRICE_CHANGED         = 'ERR_ORD_PRICE_CHANGED';
    public const ERR_IDEMPOTENCY_IN_PROGRESS   = 'ERR_IDEMPOTENCY_IN_PROGRESS';
    public const ERR_IDEMPOTENCY_KEY_REUSED    = 'ERR_IDEMPOTENCY_KEY_REUSED';
    public const ERR_DELIVERY_MAX_ATTEMPTS     = 'ERR_DELIVERY_MAX_ATTEMPTS';
    public const ERR_VOUCHER_INVALID_OR_EXPIRED = 'ERR_VOUCHER_INVALID_OR_EXPIRED';
    public const ERR_VOUCHER_MIN_ORDER_NOT_MET = 'ERR_VOUCHER_MIN_ORDER_NOT_MET';
    public const ERR_VOUCHER_QUOTA_EXCEEDED    = 'ERR_VOUCHER_QUOTA_EXCEEDED';
    public const ERR_VOUCHER_STACKING_VIOLATION = 'ERR_VOUCHER_STACKING_VIOLATION';
    public const ERR_COD_LIMIT_EXCEEDED        = 'ERR_COD_LIMIT_EXCEEDED';
    public const ERR_COD_ACCOUNT_BLOCKED       = 'ERR_COD_ACCOUNT_BLOCKED';
    public const ERR_ORD_INVALID_STATE_TRANSITION = 'ERR_ORD_INVALID_STATE_TRANSITION';
    public const ERR_ORD_CANCEL_NOT_ALLOWED    = 'ERR_ORD_CANCEL_NOT_ALLOWED';
    public const ERR_WEBHOOK_INVALID_SIGNATURE = 'ERR_WEBHOOK_INVALID_SIGNATURE';
    public const ERR_3PL_SERVICE_UNAVAILABLE   = 'ERR_3PL_SERVICE_UNAVAILABLE';

    public const ERR_VALIDATION         = 'ERR_VALIDATION';
    public const ERR_UNAUTHORIZED       = 'ERR_UNAUTHORIZED';
    public const ERR_TOKEN_EXPIRED      = 'ERR_TOKEN_EXPIRED';
    public const ERR_FORBIDDEN          = 'ERR_FORBIDDEN';
    public const ERR_NOT_FOUND          = 'ERR_NOT_FOUND';
    public const ERR_ROUTE_NOT_FOUND    = 'ERR_ROUTE_NOT_FOUND';
    public const ERR_METHOD_NOT_ALLOWED = 'ERR_METHOD_NOT_ALLOWED';
    public const ERR_RATE_LIMITED       = 'ERR_RATE_LIMITED';
    public const ERR_INTERNAL_SERVER    = 'ERR_INTERNAL_SERVER';

    public static function validation(string $message, array $fields = []): ApiException
    {
        return new ApiException(
            400,
            self::ERR_VALIDATION,
            $message,
            'FIX_INPUT_FIELDS',
            null,
            $fields !== [] ? ['fields' => $fields] : []
        );
    }

    public static function unauthorized(string $message = 'Bạn chưa đăng nhập hoặc thông tin xác thực không hợp lệ.'): ApiException
    {
        return new ApiException(401, self::ERR_UNAUTHORIZED, $message, 'REDIRECT_LOGIN');
    }

    public static function tokenExpired(): ApiException
    {
        return new ApiException(401, self::ERR_TOKEN_EXPIRED, 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.', 'REDIRECT_LOGIN');
    }

    public static function forbidden(string $message = 'Bạn không có quyền thực hiện thao tác này.'): ApiException
    {
        return new ApiException(403, self::ERR_FORBIDDEN, $message, 'NONE');
    }

    public static function notFound(string $message = 'Không tìm thấy tài nguyên yêu cầu.'): ApiException
    {
        return new ApiException(404, self::ERR_NOT_FOUND, $message, 'NONE');
    }

    public static function rateLimited(int $retryAfterSeconds = 60): ApiException
    {
        return new ApiException(
            429,
            self::ERR_RATE_LIMITED,
            'Bạn thao tác quá nhanh. Vui lòng thử lại sau.',
            'WAIT_AND_RETRY',
            null,
            ['retry_after_seconds' => $retryAfterSeconds]
        );
    }

    public static function outOfStock(array $items): ApiException
    {
        $count = count($items);
        return new ApiException(
            409,
            self::ERR_INV_OUT_OF_STOCK,
            "Có {$count} sản phẩm không đủ số lượng tồn kho khả dụng. Vui lòng cập nhật lại giỏ hàng.",
            'ADJUST_CART_QUANTITIES',
            'EX-01',
            ['items' => $items]
        );
    }

    public static function skuUnavailable(array $items = [], string $message = 'Một hoặc nhiều sản phẩm đã ngừng kinh doanh hoặc tạm ẩn.'): ApiException
    {
        return new ApiException(
            409,
            self::ERR_SKU_UNAVAILABLE,
            $message,
            'REMOVE_INVALID_ITEMS',
            'FR-01',
            $items !== [] ? ['items' => $items] : []
        );
    }

    public static function paymentTimeout(array $details): ApiException
    {
        return new ApiException(
            422,
            self::ERR_ORD_PAYMENT_TIMEOUT,
            'Đơn hàng đã quá thời hạn thanh toán 15 phút và tự động hủy. Tồn kho và mã giảm giá đã được hoàn lại.',
            'SHOW_TIMEOUT_REORDER',
            'EX-02',
            $details
        );
    }

    public static function priceChanged(array $details): ApiException
    {
        return new ApiException(
            409,
            self::ERR_ORD_PRICE_CHANGED,
            'Giá bán của một số sản phẩm vừa được cập nhật. Vui lòng xem lại mức giá mới trước khi đặt hàng.',
            'CONFIRM_NEW_PRICES',
            'EX-05',
            $details
        );
    }

    public static function idempotencyInProgress(string $key, int $retryAfterMs = 1500): ApiException
    {
        return new ApiException(
            409,
            self::ERR_IDEMPOTENCY_IN_PROGRESS,
            'Yêu cầu của bạn đang được hệ thống xử lý. Vui lòng đợi trong giây lát.',
            'KEEP_LOADING_AND_RETRY',
            'EX-06',
            [
                'idempotency_key' => $key,
                'retry_after_ms'  => $retryAfterMs,
            ]
        );
    }

    public static function idempotencyKeyReused(string $key): ApiException
    {
        return new ApiException(
            400,
            self::ERR_IDEMPOTENCY_KEY_REUSED,
            'Idempotency-Key đã được dùng cho một yêu cầu có nội dung khác.',
            'REGENERATE_IDEMPOTENCY_KEY',
            'BR-06',
            ['idempotency_key' => $key]
        );
    }

    public static function voucherInvalid(string $code, string $message = 'Mã giảm giá không tồn tại, đã bị tắt hoặc hết hạn.'): ApiException
    {
        return new ApiException(
            422,
            self::ERR_VOUCHER_INVALID_OR_EXPIRED,
            $message,
            'CLEAR_VOUCHER_INPUT',
            'BR-04',
            ['code' => $code]
        );
    }

    public static function voucherMinOrderNotMet(string $code, int $minOrderValue, int $currentValue): ApiException
    {
        $shortfall = max(0, $minOrderValue - $currentValue);
        return new ApiException(
            422,
            self::ERR_VOUCHER_MIN_ORDER_NOT_MET,
            "Cần mua thêm " . number_format($shortfall, 0, ',', '.') . "đ để áp dụng mã {$code}.",
            'SHOW_VOUCHER_CONDITION',
            'BR-04',
            [
                'code'                => $code,
                'min_order_value'     => $minOrderValue,
                'current_order_value' => $currentValue,
                'shortfall_amount'    => $shortfall,
            ]
        );
    }

    public static function voucherQuotaExceeded(string $code, string $message = 'Mã giảm giá đã hết lượt sử dụng.'): ApiException
    {
        return new ApiException(
            409,
            self::ERR_VOUCHER_QUOTA_EXCEEDED,
            $message,
            'REMOVE_VOUCHER_AND_REFRESH',
            'BR-04',
            ['code' => $code]
        );
    }

    public static function voucherStackingViolation(string $message): ApiException
    {
        return new ApiException(
            422,
            self::ERR_VOUCHER_STACKING_VIOLATION,
            $message,
            'SELECT_SINGLE_VOUCHER_PER_SCOPE',
            'BR-04'
        );
    }

    public static function codLimitExceeded(int $totalAmount, int $maxCodAmount): ApiException
    {
        return new ApiException(
            422,
            self::ERR_COD_LIMIT_EXCEEDED,
            'Tổng giá trị đơn hàng vượt quá hạn mức thanh toán COD tối đa (' . number_format($maxCodAmount, 0, ',', '.') . 'đ).',
            'SWITCH_PAYMENT_METHOD',
            'BR-09',
            [
                'total_amount'   => $totalAmount,
                'max_cod_amount' => $maxCodAmount,
            ]
        );
    }

    public static function codAccountBlocked(): ApiException
    {
        return new ApiException(
            403,
            self::ERR_COD_ACCOUNT_BLOCKED,
            'Tài khoản của bạn tạm thời bị khóa phương thức thanh toán COD do tỷ lệ giao hàng thất bại cao.',
            'DISABLE_COD_OPTION',
            'BR-09'
        );
    }

    public static function invalidStateTransition(string $from, string $to, string $message = ''): ApiException
    {
        return new ApiException(
            409,
            self::ERR_ORD_INVALID_STATE_TRANSITION,
            $message !== '' ? $message : "Không thể chuyển trạng thái đơn hàng từ {$from} sang {$to}.",
            'REFRESH_ORDER_DETAIL',
            null,
            ['from_status' => $from, 'to_status' => $to]
        );
    }

    public static function cancelNotAllowed(string $message): ApiException
    {
        return new ApiException(
            409,
            self::ERR_ORD_CANCEL_NOT_ALLOWED,
            $message,
            'SHOW_CANCEL_APPROVAL_MODAL',
            'BR-07'
        );
    }

    public static function webhookInvalidSignature(string $message = 'Chữ ký webhook không hợp lệ.'): ApiException
    {
        return new ApiException(
            401,
            self::ERR_WEBHOOK_INVALID_SIGNATURE,
            $message,
            'NONE',
            'BR-05'
        );
    }

    public static function carrierUnavailable(string $message = 'Dịch vụ vận chuyển tạm thời không phản hồi.'): ApiException
    {
        return new ApiException(
            502,
            self::ERR_3PL_SERVICE_UNAVAILABLE,
            $message,
            'RETRY_OR_SELECT_OTHER_CARRIER',
            'FR-05'
        );
    }

    public static function paymentConflict(array $details): ApiException
    {
        return new ApiException(
            409,
            self::ERR_PAY_CONFLICT_LATE_WEBHOOK,
            'Khoản thanh toán đến sau khi đơn hàng đã hết hạn giữ chỗ. Hệ thống đã ghi nhận và xử lý hoàn tiền.',
            'SHOW_CONFLICT_REFUND_NOTICE',
            'EX-04',
            $details
        );
    }
}
