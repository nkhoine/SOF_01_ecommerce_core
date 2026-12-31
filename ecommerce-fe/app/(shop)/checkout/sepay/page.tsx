import React, { Suspense } from 'react';
import { SePayQrView } from '@/features/payment/components/SePayQrView';
import { LoadingSpinner } from '@/components/Feedback';

export default function SePayCheckoutPage() {
  return (
    <Suspense fallback={<LoadingSpinner label="Đang tải mã VietQR..." />}>
      <SePayQrView />
    </Suspense>
  );
}
