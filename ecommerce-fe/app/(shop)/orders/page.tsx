import { Suspense } from 'react';
import { OrdersListView } from '@/features/order/components/OrdersListView';
import { LoadingSpinner } from '@/components/Feedback';

export default function OrdersPage() {
  return (
    <Suspense fallback={<LoadingSpinner label="Đang tải danh sách đơn..." />}>
      <OrdersListView />
    </Suspense>
  );
}
