'use client';

import { useState } from 'react';
import { safeImageUrl } from '@/lib/format';

const DEFAULT_PRODUCT_IMAGE = '/images/default-product.svg';

interface ProductImageProps {
  src: string | null | undefined;
  alt: string;
  className?: string;
  seed?: number;
}

export function ProductImage({ src, alt, className = 'h-full w-full' }: ProductImageProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const candidate = safeImageUrl(src);
  const useFallback = !candidate || failedSrc === candidate;
  const displaySrc = useFallback ? DEFAULT_PRODUCT_IMAGE : candidate;

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={displaySrc}
      alt={alt}
      className={`${className} ${useFallback ? 'bg-slate-100 object-contain' : 'object-cover'}`}
      onError={() => {
        if (!useFallback && candidate) {
          setFailedSrc(candidate);
        }
      }}
    />
  );
}
