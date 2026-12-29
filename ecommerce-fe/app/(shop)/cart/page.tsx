import { Suspense } from 'react';
import { CartView } from '@/features/cart/components/CartView';
import { LoadingSpinner } from '@/components/Feedback';

export default function CartPage() {
  return (
    <Suspense fallback={<LoadingSpinner label="Đang tải giỏ hàng..." />}>
      <CartView />
    </Suspense>
  );
}
