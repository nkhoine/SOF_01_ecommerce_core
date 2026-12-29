import { Suspense } from 'react';
import { MockGatewayView } from '@/features/payment/components/MockGatewayView';
import { LoadingSpinner } from '@/components/Feedback';

export default function MockGatewayPage() {
  return (
    <Suspense fallback={<LoadingSpinner label="Đang tải cổng thanh toán mô phỏng..." />}>
      <MockGatewayView />
    </Suspense>
  );
}
