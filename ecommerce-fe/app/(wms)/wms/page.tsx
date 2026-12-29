import { Suspense } from 'react';
import { WmsDashboard } from '@/features/wms/components/WmsDashboard';
import { LoadingSpinner } from '@/components/Feedback';

export default function WmsPage() {
  return (
    <Suspense fallback={<LoadingSpinner label="Đang tải cổng quản lý kho..." />}>
      <WmsDashboard />
    </Suspense>
  );
}
