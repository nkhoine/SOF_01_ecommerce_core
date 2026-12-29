import { Suspense } from 'react';
import { ProductDetailView } from '@/features/catalog/components/ProductDetailView';
import { LoadingSpinner } from '@/components/Feedback';

async function ProductDetailLoader({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <ProductDetailView slug={slug} />;
}

export default function ProductDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense fallback={<LoadingSpinner label="Đang tải sản phẩm..." />}>
      <ProductDetailLoader params={params} />
    </Suspense>
  );
}
