import { Suspense } from 'react';
import { CatalogView } from '@/features/catalog/components/CatalogView';
import { LoadingSpinner } from '@/components/Feedback';

export default function HomePage() {
  return (
    <Suspense fallback={<LoadingSpinner label="Đang tải cửa hàng..." />}>
      <CatalogView />
    </Suspense>
  );
}
