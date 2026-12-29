import { Suspense } from 'react';
import { OrderDetailView } from '@/features/order/components/OrderDetail';
import { LoadingSpinner } from '@/components/Feedback';

async function OrderDetailLoader({ params }: { params: Promise<{ orderCode: string }> }) {
  const { orderCode } = await params;
  return <OrderDetailView orderCode={orderCode} />;
}

export default function OrderDetailPage({
  params,
}: {
  params: Promise<{ orderCode: string }>;
}) {
  return (
    <Suspense fallback={<LoadingSpinner label="Đang tải chi tiết đơn..." />}>
      <OrderDetailLoader params={params} />
    </Suspense>
  );
}
