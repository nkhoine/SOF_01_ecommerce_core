<?php
declare(strict_types=1);

namespace App\Core;

use App\Support\ErrorCatalog;

final class Validator
{
    /** @var array<string, string> */
    private array $errors = [];

    public function required(array $data, string $field, string $label = ''): self
    {
        if (!array_key_exists($field, $data) || $data[$field] === null || (is_string($data[$field]) && trim($data[$field]) === '')) {
            $this->errors[$field] = ($label ?: $field) . ' là bắt buộc.';
        }
        return $this;
    }

    public function positiveInt(array $data, string $field, bool $required = true): self
    {
        if (!array_key_exists($field, $data) || $data[$field] === null) {
            if ($required) {
                $this->errors[$field] = "{$field} là bắt buộc.";
            }
            return $this;
        }
        if (!is_int($data[$field]) && !(is_string($data[$field]) && ctype_digit($data[$field]))) {
            $this->errors[$field] = "{$field} phải là số nguyên dương.";
            return $this;
        }
        if ((int)$data[$field] <= 0) {
            $this->errors[$field] = "{$field} phải lớn hơn 0.";
        }
        return $this;
    }

    public function nonNegativeNumber(array $data, string $field, bool $required = true): self
    {
        if (!array_key_exists($field, $data) || $data[$field] === null) {
            if ($required) {
                $this->errors[$field] = "{$field} là bắt buộc.";
            }
            return $this;
        }
        if (!is_int($data[$field]) && !is_float($data[$field]) && !is_numeric($data[$field])) {
            $this->errors[$field] = "{$field} phải là số.";
            return $this;
        }
        if ((float)$data[$field] < 0) {
            $this->errors[$field] = "{$field} không được âm.";
        }
        return $this;
    }

    public function stringMax(array $data, string $field, int $max, bool $required = false): self
    {
        if (!array_key_exists($field, $data) || $data[$field] === null || $data[$field] === '') {
            if ($required) {
                $this->errors[$field] = "{$field} là bắt buộc.";
            }
            return $this;
        }
        if (!is_string($data[$field])) {
            $this->errors[$field] = "{$field} phải là chuỗi.";
            return $this;
        }
        if (mb_strlen($data[$field]) > $max) {
            $this->errors[$field] = "{$field} tối đa {$max} ký tự.";
        }
        return $this;
    }

    public function enum(array $data, string $field, array $allowed, bool $required = true): self
    {
        if (!array_key_exists($field, $data) || $data[$field] === null || $data[$field] === '') {
            if ($required) {
                $this->errors[$field] = "{$field} là bắt buộc.";
            }
            return $this;
        }
        if (!in_array($data[$field], $allowed, true)) {
            $this->errors[$field] = "{$field} phải thuộc một trong: " . implode(', ', $allowed) . '.';
        }
        return $this;
    }

    public function email(array $data, string $field, bool $required = true): self
    {
        if (!array_key_exists($field, $data) || $data[$field] === null || trim((string)$data[$field]) === '') {
            if ($required) {
                $this->errors[$field] = "{$field} là bắt buộc.";
            }
            return $this;
        }
        if (!is_string($data[$field]) || filter_var($data[$field], FILTER_VALIDATE_EMAIL) === false) {
            $this->errors[$field] = "{$field} không đúng định dạng email.";
        }
        return $this;
    }

    public function vnPhone(array $data, string $field, bool $required = true): self
    {
        if (!array_key_exists($field, $data) || $data[$field] === null || trim((string)$data[$field]) === '') {
            if ($required) {
                $this->errors[$field] = "{$field} là bắt buộc.";
            }
            return $this;
        }
        if (!is_string($data[$field]) || !preg_match('/^0\d{9}$/', trim($data[$field]))) {
            $this->errors[$field] = "{$field} phải là số điện thoại Việt Nam gồm 10 chữ số bắt đầu bằng 0.";
        }
        return $this;
    }

    public function nonEmptyArray(array $data, string $field): self
    {
        if (!array_key_exists($field, $data) || !is_array($data[$field]) || $data[$field] === []) {
            $this->errors[$field] = "{$field} phải là mảng có ít nhất 1 phần tử.";
        }
        return $this;
    }

    public function addError(string $field, string $message): self
    {
        $this->errors[$field] = $message;
        return $this;
    }

    public function throwIfInvalid(string $message = 'Dữ liệu đầu vào không hợp lệ.'): void
    {
        if ($this->errors !== []) {
            throw ErrorCatalog::validation($message, $this->errors);
        }
    }

    public static function isUuidV4(string $value): bool
    {
        return (bool)preg_match(
            '/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i',
            $value
        );
    }

    public static function validateShippingAddress(mixed $address): array
    {
        if (!is_array($address)) {
            throw ErrorCatalog::validation('Địa chỉ giao hàng không hợp lệ.', [
                'shipping_address' => 'shipping_address phải là object.',
            ]);
        }

        $v = new self();
        $v->stringMax($address, 'recipient_name', 150, true)
            ->vnPhone($address, 'phone', true)
            ->stringMax($address, 'province_code', 20, true)
            ->stringMax($address, 'district_code', 20, true)
            ->stringMax($address, 'ward_code', 20, true)
            ->stringMax($address, 'street_address', 300, true)
            ->throwIfInvalid('Thông tin địa chỉ giao hàng không hợp lệ.');

        return [
            'recipient_name' => trim((string)$address['recipient_name']),
            'phone'          => trim((string)$address['phone']),
            'province_code'  => trim((string)$address['province_code']),
            'district_code'  => trim((string)$address['district_code']),
            'ward_code'      => trim((string)$address['ward_code']),
            'street_address' => trim((string)$address['street_address']),
        ];
    }
}
