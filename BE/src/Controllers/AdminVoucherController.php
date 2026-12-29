<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Core\ApiException;
use App\Core\JsonResponse;
use App\Core\Request;
use App\Core\Response;
use App\Core\Validator;
use App\Repositories\VoucherRepository;
use App\Support\ErrorCatalog;
use App\Support\Money;
use PDOException;

final class AdminVoucherController
{
    public function __construct(
        private readonly VoucherRepository $vouchers = new VoucherRepository(),
    ) {}

    public function index(Request $request): JsonResponse
    {
        $scope = strtoupper((string)($request->queryParam('scope', '') ?? ''));
        $activeParam = $request->queryParam('is_active');
        $isActive = ($activeParam === '0' || $activeParam === '1') ? (int)$activeParam : null;
        $keyword = (string)($request->queryParam('keyword', '') ?? '');
        $page = $request->queryInt('page', 1, 1, 1000);
        $pageSize = $request->queryInt('page_size', 20, 1, 100);

        $res = $this->vouchers->listForAdmin($scope, $isActive, $keyword, $page, $pageSize);
        return Response::success(
            ['items' => array_map([$this, 'formatVoucher'], $res['items'])],
            200,
            $request->correlationId,
            [
                'pagination' => [
                    'page'        => $page,
                    'page_size'   => $pageSize,
                    'total_items' => $res['total'],
                    'total_pages' => (int)ceil($res['total'] / max(1, $pageSize)),
                ],
            ]
        );
    }

    public function store(Request $request): JsonResponse
    {
        $b = $request->body;
        (new Validator())
            ->stringMax($b, 'code', 50, true)
            ->enum($b, 'voucher_scope', ['ORDER', 'SHIPPING'], true)
            ->enum($b, 'discount_type', ['FIXED_AMOUNT', 'PERCENTAGE'], true)
            ->positiveInt($b, 'usage_limit', true)
            ->positiveInt($b, 'per_user_limit', true)
            ->nonNegativeNumber($b, 'min_order_value', false)
            ->nonNegativeNumber($b, 'max_discount', false)
            ->required($b, 'start_at', 'Thời gian bắt đầu')
            ->required($b, 'end_at', 'Thời gian kết thúc')
            ->throwIfInvalid('Thông tin voucher không hợp lệ.');

        $code = strtoupper(trim((string)$b['code']));
        if ($this->vouchers->codeExists($code)) {
            throw new ApiException(409, 'ERR_DUPLICATE_VOUCHER_CODE', "Mã voucher '{$code}' đã tồn tại.");
        }

        $discountVal = (float)($b['discount_value'] ?? 0);
        if ($discountVal <= 0) {
            throw ErrorCatalog::validation('discount_value phải lớn hơn 0.', ['discount_value' => 'Phải > 0.']);
        }
        $startAt = date('Y-m-d H:i:s', strtotime((string)$b['start_at']) ?: 0);
        $endAt = date('Y-m-d H:i:s', strtotime((string)$b['end_at']) ?: 0);
        if (strtotime($endAt) <= strtotime($startAt)) {
            throw ErrorCatalog::validation('end_at phải lớn hơn start_at.', ['end_at' => 'Ngày kết thúc phải sau ngày bắt đầu.']);
        }

        $rulesJson = null;
        if (array_key_exists('applicable_rules', $b) && $b['applicable_rules'] !== null && $b['applicable_rules'] !== '') {
            $rulesJson = is_string($b['applicable_rules'])
                ? $b['applicable_rules']
                : json_encode($b['applicable_rules'], JSON_UNESCAPED_UNICODE);
        }

        try {
            $id = $this->vouchers->create([
                ':code'             => $code,
                ':voucher_scope'    => strtoupper((string)$b['voucher_scope']),
                ':discount_type'    => strtoupper((string)$b['discount_type']),
                ':discount_value'   => Money::toDecimal((int)round($discountVal)),
                ':min_order_value'  => Money::toDecimal((int)round((float)($b['min_order_value'] ?? 0))),
                ':max_discount'     => isset($b['max_discount']) && $b['max_discount'] !== '' && $b['max_discount'] !== null
                    ? Money::toDecimal((int)round((float)$b['max_discount']))
                    : null,
                ':usage_limit'      => (int)$b['usage_limit'],
                ':per_user_limit'   => (int)$b['per_user_limit'],
                ':applicable_rules' => $rulesJson,
                ':start_at'         => $startAt,
                ':end_at'           => $endAt,
                ':is_active'        => isset($b['is_active']) ? ((int)(bool)$b['is_active']) : 1,
            ]);
        } catch (PDOException $e) {
            if ((int)($e->errorInfo[1] ?? 0) === 1062) {
                throw new ApiException(409, 'ERR_DUPLICATE_VOUCHER_CODE', "Mã voucher '{$code}' đã tồn tại.");
            }
            throw $e;
        }

        $created = $this->vouchers->findById($id);
        return Response::success($this->formatVoucher($created ?? []), 201, $request->correlationId);
    }

    public function update(Request $request, array $params): JsonResponse
    {
        $rawId = (string)($params['voucher_id'] ?? '');
        if (!ctype_digit($rawId) || (int)$rawId <= 0) {
            throw ErrorCatalog::validation('voucher_id không hợp lệ.');
        }
        $voucherId = (int)$rawId;
        $existing = $this->vouchers->findById($voucherId);
        if ($existing === null) {
            throw ErrorCatalog::notFound("Không tìm thấy voucher #{$voucherId}.");
        }

        $b = $request->body;
        $fields = [];
        if (array_key_exists('is_active', $b)) {
            $fields['is_active'] = (int)(bool)$b['is_active'];
        }
        if (array_key_exists('usage_limit', $b)) {
            $limit = (int)$b['usage_limit'];
            if ($limit < (int)$existing['used_count'] || $limit <= 0) {
                throw ErrorCatalog::validation('usage_limit phải > 0 và >= số lượt đã dùng (' . $existing['used_count'] . ').');
            }
            $fields['usage_limit'] = $limit;
        }
        if (array_key_exists('per_user_limit', $b) && (int)$b['per_user_limit'] > 0) {
            $fields['per_user_limit'] = (int)$b['per_user_limit'];
        }
        if (array_key_exists('min_order_value', $b)) {
            $fields['min_order_value'] = Money::toDecimal(max(0, (int)round((float)$b['min_order_value'])));
        }
        if (array_key_exists('discount_value', $b) && (float)$b['discount_value'] > 0) {
            $fields['discount_value'] = Money::toDecimal((int)round((float)$b['discount_value']));
        }
        if (array_key_exists('max_discount', $b)) {
            $fields['max_discount'] = ($b['max_discount'] !== null && $b['max_discount'] !== '')
                ? Money::toDecimal(max(0, (int)round((float)$b['max_discount'])))
                : null;
        }
        $newStart = isset($b['start_at']) ? date('Y-m-d H:i:s', strtotime((string)$b['start_at'])) : (string)$existing['start_at'];
        $newEnd = isset($b['end_at']) ? date('Y-m-d H:i:s', strtotime((string)$b['end_at'])) : (string)$existing['end_at'];
        if (strtotime($newEnd) <= strtotime($newStart)) {
            throw ErrorCatalog::validation('end_at phải lớn hơn start_at.');
        }
        if (array_key_exists('start_at', $b)) {
            $fields['start_at'] = $newStart;
        }
        if (array_key_exists('end_at', $b)) {
            $fields['end_at'] = $newEnd;
        }

        $this->vouchers->update($voucherId, $fields);
        $updated = $this->vouchers->findById($voucherId);
        return Response::success($this->formatVoucher($updated ?? []), 200, $request->correlationId);
    }

    private function formatVoucher(array $v): array
    {
        return [
            'voucher_id'       => (int)$v['voucher_id'],
            'code'             => (string)$v['code'],
            'voucher_scope'    => (string)$v['voucher_scope'],
            'discount_type'    => (string)$v['discount_type'],
            'discount_value'   => Money::toInt((string)$v['discount_value']),
            'min_order_value'  => Money::toInt((string)$v['min_order_value']),
            'max_discount'     => $v['max_discount'] !== null ? Money::toInt((string)$v['max_discount']) : null,
            'usage_limit'      => (int)$v['usage_limit'],
            'used_count'       => (int)$v['used_count'],
            'per_user_limit'   => (int)$v['per_user_limit'],
            'applicable_rules' => !empty($v['applicable_rules']) ? json_decode((string)$v['applicable_rules'], true) : null,
            'start_at'         => (string)$v['start_at'],
            'end_at'           => (string)$v['end_at'],
            'is_active'        => (int)$v['is_active'] === 1,
        ];
    }
}
