import { Suspense } from 'react';
import { CheckoutForm } from '@/features/checkout/components/CheckoutForm';
import { LoadingSpinner } from '@/components/Feedback';

export default function CheckoutPage() {
  return (
    <Suspense fallback={<LoadingSpinner label="Đang tải trang checkout..." />}>
      <CheckoutForm />
    </Suspense>
  );
}
