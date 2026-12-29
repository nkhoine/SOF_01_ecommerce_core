<?php
declare(strict_types=1);

namespace App\Gateways;

interface CarrierGatewayInterface
{
    /**
     * @return array{carrier_code: string, service_name: string, shipping_fee: int, estimated_delivery_date: string, total_weight_grams: int}
     */
    public function quoteFee(string $carrierCode, string $provinceCode, int $totalWeightGrams): array;

    /**
     * @return array{tracking_code: string, waybill_print_url: string}
     */
    public function createWaybill(string $carrierCode, string $orderCode, array $shippingAddress, int $weightGrams): array;

    public function cancelWaybill(string $carrierCode, string $trackingCode): bool;
}
