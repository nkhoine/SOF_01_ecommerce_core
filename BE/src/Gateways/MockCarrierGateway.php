<?php
declare(strict_types=1);

namespace App\Gateways;

use App\Core\Config;
use DateTimeImmutable;
use DateTimeZone;

final class MockCarrierGateway implements CarrierGatewayInterface
{
    public const SUPPORTED_CARRIERS = ['GHN', 'GHTK', 'VIETTEL_POST', 'JT'];

    public function quoteFee(string $carrierCode, string $provinceCode, int $totalWeightGrams): array
    {
        $carrierCode = strtoupper($carrierCode);
        $weight = max(100, $totalWeightGrams);

        // Phí cơ bản theo vùng (giả định kho xuất từ TP.HCM - province 79)
        $baseFee = match ($provinceCode) {
            '79'             => 22000, // Nội thành HCM
            '01', '48', '92' => 30000, // Hà Nội, Đà Nẵng, Cần Thơ
            default          => 35000, // Tỉnh khác
        };

        // Cộng thêm 5.000đ cho mỗi 500g vượt quá 500g đầu
        $extraSteps = $weight > 500 ? (int)ceil(($weight - 500) / 500) : 0;
        $weightFee = $extraSteps * 5000;

        $carrierDelta = match ($carrierCode) {
            'GHN'          => 3000,
            'GHTK'         => 0,
            'VIETTEL_POST' => 5000,
            'JT'           => 2000,
            default        => 0,
        };

        $etaDays = match ($provinceCode) {
            '79'             => 2,
            '01', '48', '92' => 3,
            default          => 4,
        };

        $serviceName = match ($carrierCode) {
            'GHN'          => 'Giao hàng tiêu chuẩn',
            'GHTK'         => 'Tiết kiệm GHTK',
            'VIETTEL_POST' => 'Chuyển phát nhanh VTP',
            'JT'           => 'Giao nhanh J&T Express',
            default        => 'Giao hàng tiêu chuẩn',
        };

        $tz = new DateTimeZone(Config::get('APP_TZ', 'Asia/Ho_Chi_Minh'));
        $eta = (new DateTimeImmutable('now', $tz))->modify("+{$etaDays} days")->format('Y-m-d');

        return [
            'carrier_code'            => $carrierCode,
            'service_name'            => $serviceName,
            'shipping_fee'            => $baseFee + $weightFee + $carrierDelta,
            'estimated_delivery_date' => $eta,
            'total_weight_grams'      => $weight,
        ];
    }

    public function createWaybill(string $carrierCode, string $orderCode, array $shippingAddress, int $weightGrams): array
    {
        $prefix = match (strtoupper($carrierCode)) {
            'GHN'          => 'GHN',
            'GHTK'         => 'GHTK',
            'VIETTEL_POST' => 'VTP',
            'JT'           => 'JT',
            default        => 'CAR',
        };

        $trackingCode = $prefix . str_pad((string)random_int(100000000, 999999999), 9, '0', STR_PAD_LEFT);
        $baseUrl = rtrim(Config::get('APP_BASE_URL', 'http://127.0.0.1:8080'), '/');

        return [
            'tracking_code'     => $trackingCode,
            'waybill_print_url' => "{$baseUrl}/waybills/{$trackingCode}.pdf",
        ];
    }

    public function cancelWaybill(string $carrierCode, string $trackingCode): bool
    {
        return true;
    }
}
