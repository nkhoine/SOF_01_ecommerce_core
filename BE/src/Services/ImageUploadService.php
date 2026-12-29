<?php
declare(strict_types=1);

namespace App\Services;

use App\Core\Config;
use App\Repositories\ProductRepository;
use App\Support\ErrorCatalog;
use finfo;

final class ImageUploadService
{
    private const MIME_TO_EXT = [
        'image/jpeg' => 'jpg',
        'image/png'  => 'png',
        'image/webp' => 'webp',
    ];

    public function __construct(
        private readonly ProductRepository $products = new ProductRepository(),
    ) {}

    /**
     * Lưu ảnh mới cho SKU, cập nhật thumbnail_url và xóa file cũ nếu nằm trong thư mục nội bộ.
     */
    public function uploadSkuImage(int $skuId, ?array $file): array
    {
        $sku = $this->products->findSkuById($skuId);
        if ($sku === null) {
            throw ErrorCatalog::notFound("Không tìm thấy SKU #{$skuId}.");
        }

        if ($file === null || !isset($file['error']) || !is_int($file['error'])) {
            throw ErrorCatalog::validation('Thiếu file ảnh tải lên (field: image).', [
                'image' => 'Vui lòng gửi multipart/form-data với field tên là image.',
            ]);
        }

        $maxBytes = Config::int('UPLOAD_MAX_BYTES', 2097152);
        if ($file['error'] !== UPLOAD_ERR_OK) {
            $msg = match ($file['error']) {
                UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE => 'Kích thước ảnh vượt quá giới hạn cho phép (' . round($maxBytes / 1048576, 1) . 'MB).',
                UPLOAD_ERR_PARTIAL                        => 'File ảnh tải lên chưa hoàn tất. Vui lòng thử lại.',
                UPLOAD_ERR_NO_FILE                        => 'Chưa chọn file ảnh để tải lên.',
                default                                   => 'Lỗi tải file ảnh (mã ' . $file['error'] . ').',
            };
            throw ErrorCatalog::validation($msg, ['image' => $msg]);
        }

        $tmpPath = (string)($file['tmp_name'] ?? '');
        if ($tmpPath === '' || !is_uploaded_file($tmpPath)) {
            throw ErrorCatalog::validation('File tải lên không hợp lệ.', [
                'image' => 'File tạm không phải file upload hợp lệ.',
            ]);
        }

        $sizeBytes = (int)($file['size'] ?? 0);
        if ($sizeBytes <= 0 || $sizeBytes > $maxBytes) {
            $maxMb = round($maxBytes / 1048576, 1);
            throw ErrorCatalog::validation("Dung lượng ảnh phải lớn hơn 0 và tối đa {$maxMb}MB.", [
                'image' => "Dung lượng hiện tại: {$sizeBytes} bytes (tối đa {$maxBytes} bytes).",
            ]);
        }

        // Kiểm tra MIME thật từ nội dung nhị phân của file (không tin extension hay $_FILES['type'])
        $finfo = new finfo(FILEINFO_MIME_TYPE);
        $detectedMime = (string)$finfo->file($tmpPath);
        if (!array_key_exists($detectedMime, self::MIME_TO_EXT)) {
            throw ErrorCatalog::validation('Định dạng ảnh không được hỗ trợ. Chỉ chấp nhận JPG, PNG hoặc WebP.', [
                'image' => "MIME thực tế không hợp lệ: {$detectedMime}.",
            ]);
        }

        $imgInfo = @getimagesize($tmpPath);
        if ($imgInfo === false || $imgInfo[0] <= 0 || $imgInfo[1] <= 0) {
            throw ErrorCatalog::validation('File tải lên không phải hình ảnh hợp lệ.', [
                'image' => 'Không đọc được kích thước ảnh.',
            ]);
        }

        $ext = self::MIME_TO_EXT[$detectedMime];
        $filename = $skuId . '-' . bin2hex(random_bytes(6)) . '.' . $ext;

        $relativeDir = trim(Config::get('UPLOAD_DIR', 'public/uploads/skus'), "/\\");
        $beRoot = dirname(__DIR__, 2);
        $targetDir = $beRoot . DIRECTORY_SEPARATOR . str_replace(['/', '\\'], DIRECTORY_SEPARATOR, $relativeDir);

        if (!is_dir($targetDir) && !mkdir($targetDir, 0755, true) && !is_dir($targetDir)) {
            throw new \RuntimeException("Không thể tạo thư mục lưu ảnh: {$targetDir}");
        }

        $destPath = $targetDir . DIRECTORY_SEPARATOR . $filename;
        if (!move_uploaded_file($tmpPath, $destPath)) {
            throw new \RuntimeException('Không thể lưu file ảnh vào ổ đĩa.');
        }

        // Sinh URL public dựa trên APP_BASE_URL và phần đường dẫn bên trong public/
        $baseUrl = rtrim(Config::get('APP_BASE_URL', 'http://localhost:8000'), '/');
        $publicPrefix = preg_replace('#^public/#', '', str_replace('\\', '/', $relativeDir));
        $newUrl = "{$baseUrl}/{$publicPrefix}/{$filename}";

        $oldUrl = $sku['thumbnail_url'] !== null ? (string)$sku['thumbnail_url'] : null;

        try {
            $this->products->updateSkuThumbnail($skuId, $newUrl);
        } catch (\Throwable $e) {
            @unlink($destPath);
            throw $e;
        }

        // Xóa file cũ an toàn nếu URL cũ thuộc chính thư mục uploads nội bộ
        $this->deleteOldLocalFile($oldUrl, $publicPrefix, $targetDir, $filename);

        return [
            'sku_id'            => $skuId,
            'sku_code'          => (string)$sku['sku_code'],
            'thumbnail_url'     => $newUrl,
            'old_thumbnail_url' => $oldUrl,
            'size_bytes'        => $sizeBytes,
            'mime_type'         => $detectedMime,
        ];
    }

    private function deleteOldLocalFile(?string $oldUrl, string $publicPrefix, string $targetDir, string $currentFilename): void
    {
        if ($oldUrl === null || $oldUrl === '') {
            return;
        }

        $path = parse_url($oldUrl, PHP_URL_PATH);
        if (!is_string($path) || !str_starts_with($path, "/{$publicPrefix}/")) {
            return;
        }

        $oldBase = basename($path);
        if ($oldBase === '' || $oldBase === $currentFilename || $oldBase === '.gitkeep') {
            return;
        }

        $oldFullPath = $targetDir . DIRECTORY_SEPARATOR . $oldBase;
        $realTargetDir = realpath($targetDir);
        $realOldFile = realpath($oldFullPath);

        if (
            $realTargetDir !== false
            && $realOldFile !== false
            && str_starts_with($realOldFile, $realTargetDir . DIRECTORY_SEPARATOR)
            && is_file($realOldFile)
        ) {
            @unlink($realOldFile);
        }
    }
}
