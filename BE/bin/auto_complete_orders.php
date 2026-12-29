<?php
declare(strict_types=1);

/**
 * Job nền BR-10: Tự động hoàn tất đơn DELIVERED sau AUTO_COMPLETE_DAYS (mặc định 7 ngày).
 * Cron khuyến nghị: 0 * * * * php /path/to/BE/bin/auto_complete_orders.php
 */

require_once __DIR__ . '/../vendor/autoload.php';

use App\Core\Config;
use App\Core\Database;
use App\Core\Request;
use App\Repositories\OrderRepository;
use App\Services\OrderStateMachine;
use Dotenv\Dotenv;

Dotenv::createImmutable(dirname(__DIR__))->safeLoad();
date_default_timezone_set(Config::get('APP_TZ', 'Asia/Ho_Chi_Minh'));

$correlationId = 'job-cmp-' . Request::uuidV4();
$days = Config::int('AUTO_COMPLETE_DAYS', 7);
$ordersRepo = new OrderRepository();
$stateMachine = new OrderStateMachine();
$completedTotal = 0;

while (true) {
    $count = Database::transaction(function (PDO $pdo) use ($ordersRepo, $stateMachine, $days, $correlationId): int {
        $locked = $ordersRepo->lockDeliveredForAutoComplete($pdo, $days, 100);
        if ($locked === []) {
            return 0;
        }
        $now = date('Y-m-d H:i:s');
        foreach ($locked as $order) {
            $stateMachine->transition(
                $pdo,
                $order,
                'COMPLETED',
                'SYSTEM',
                'AUTO_COMPLETE_JOB',
                "BR-10 Tự động hoàn tất sau {$days} ngày kể từ DELIVERED",
                $correlationId,
                ['completed_at' => $now]
            );
        }
        return count($locked);
    });

    $completedTotal += $count;
    if ($count < 100) {
        break;
    }
}

echo json_encode([
    'job'            => 'auto_complete_orders',
    'correlation_id' => $correlationId,
    'completed'      => $completedTotal,
], JSON_UNESCAPED_UNICODE) . PHP_EOL;
