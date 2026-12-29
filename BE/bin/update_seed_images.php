<?php
declare(strict_types=1);

/**
 * Script CLI nạp ảnh mẫu hàng loạt vào product_skus.thumbnail_url.
 * Cách dùng:
 *   php BE/bin/update_seed_images.php [duong-dan-thu-muc-anh]
 *
 * Quy tắc khớp tên file (hỗ trợ .jpg, .jpeg, .png, .webp):
 *   - {sku_id}.ext         (VD: 1042.jpg)
 *   - {sku_id}-*.ext       (VD: 1042-a1b2c3d4e5f6.jpg)
 *   - {sku_code}.ext       (VD: TSHIRT-WHT-L.jpg)
 *
 * Nếu truyền thư mục khác thư mục upload mặc định, file ảnh sẽ được copy vào UPLOAD_DIR.
 * An toàn khi chạy lại nhiều lần (idempotent).
 */

require_once __DIR__ . '/../vendor/autoload.php';

use App\Core\Config;
use App\Repositories\ProductRepository;
use Dotenv\Dotenv;

Dotenv::createImmutable(dirname(__DIR__))->safeLoad();
date_default_timezone_set(Config::get('APP_TZ', 'Asia/Ho_Chi_Minh'));

$beRoot = dirname(__DIR__);
$relativeUploadDir = trim(Config::get('UPLOAD_DIR', 'public/uploads/skus'), "/\\");
$defaultDir = $beRoot . DIRECTORY_SEPARATOR . str_replace(['/', '\\'], DIRECTORY_SEPARATOR, $relativeUploadDir);

$sourceDir = isset($argv[1]) && trim($argv[1]) !== '' ? rtrim($argv[1], "/\\") : $defaultDir;

if (!is_dir($sourceDir)) {
    fwrite(STDERR, "Thư mục không tồn tại: {$sourceDir}\n");
    exit(1);
}

if (!is_dir($defaultDir) && !mkdir($defaultDir, 0755, true) && !is_dir($defaultDir)) {
    fwrite(STDERR, "Không thể tạo thư mục đích: {$defaultDir}\n");
    exit(1);
}

$realSource = realpath($sourceDir);
$realTarget = realpath($defaultDir);
$sameDir = ($realSource !== false && $realTarget !== false && $realSource === $realTarget);

$baseUrl = rtrim(Config::get('APP_BASE_URL', 'http://localhost:8000'), '/');
$publicPrefix = preg_replace('#^public/#', '', str_replace('\\', '/', $relativeUploadDir));
$allowedExts = ['jpg', 'jpeg', 'png', 'webp'];

$products = new ProductRepository();
$scanned = 0;
$updated = [];
$skipped = [];

$entries = scandir($sourceDir) ?: [];
sort($entries);

foreach ($entries as $entry) {
    if ($entry === '.' || $entry === '..' || $entry === '.gitkeep' || $entry === '.htaccess') {
        continue;
    }

    $fullPath = $sourceDir . DIRECTORY_SEPARATOR . $entry;
    if (!is_file($fullPath)) {
        continue;
    }

    $ext = strtolower(pathinfo($entry, PATHINFO_EXTENSION));
    if (!in_array($ext, $allowedExts, true)) {
        $skipped[] = ['file' => $entry, 'reason' => 'extension_not_allowed'];
        continue;
    }

    $scanned++;
    $stem = pathinfo($entry, PATHINFO_FILENAME);

    $sku = null;
    if (ctype_digit($stem)) {
        $sku = $products->findSkuById((int)$stem);
    } elseif (preg_match('/^(\d+)-.+$/', $stem, $m)) {
        $sku = $products->findSkuById((int)$m[1]);
    }
    if ($sku === null) {
        $sku = $products->findSkuByCode($stem);
    }

    if ($sku === null) {
        $skipped[] = ['file' => $entry, 'reason' => 'sku_not_found'];
        continue;
    }

    $targetFilename = $entry;
    if (!$sameDir) {
        $destPath = $defaultDir . DIRECTORY_SEPARATOR . $targetFilename;
        if (!copy($fullPath, $destPath)) {
            $skipped[] = ['file' => $entry, 'reason' => 'copy_failed'];
            continue;
        }
    }

    $url = "{$baseUrl}/{$publicPrefix}/{$targetFilename}";
    $products->updateSkuThumbnail((int)$sku['sku_id'], $url);
    $updated[] = [
        'sku_id'        => (int)$sku['sku_id'],
        'sku_code'      => (string)$sku['sku_code'],
        'file'          => $targetFilename,
        'thumbnail_url' => $url,
    ];
}

echo json_encode([
    'script'        => 'update_seed_images',
    'source_dir'    => $sourceDir,
    'target_dir'    => $defaultDir,
    'scanned_files' => $scanned,
    'updated_count' => count($updated),
    'skipped_count' => count($skipped),
    'updated'       => $updated,
    'skipped'       => $skipped,
], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) . PHP_EOL;
