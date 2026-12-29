import { Suspense } from 'react';
import { PaymentReturnView } from '@/features/payment/components/PaymentReturnView';
import { LoadingSpinner } from '@/components/Feedback';

export default function PaymentReturnPage() {
  return (
    <Suspense fallback={<LoadingSpinner label="Đang xác thực giao dịch..." />}>
      <PaymentReturnView />
    </Suspense>
  );
}
