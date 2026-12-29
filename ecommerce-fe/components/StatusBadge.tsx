import { ORDER_STATUS_META, PAYMENT_STATUS_META } from '@/lib/constants';
import type { OrderStatus, PaymentStatus } from '@/lib/api-types';

export function OrderStatusBadge({ status }: { status: OrderStatus | string }) {
  const meta = ORDER_STATUS_META[status as OrderStatus] ?? {
    label: status,
    className: 'bg-slate-100 text-slate-700 ring-slate-500/20',
  };
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${meta.className}`}
    >
      {meta.label}
    </span>
  );
}

export function PaymentStatusBadge({ status }: { status: PaymentStatus | string }) {
  const meta = PAYMENT_STATUS_META[status as PaymentStatus] ?? {
    label: status,
    className: 'bg-slate-100 text-slate-700 ring-slate-500/20',
  };
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${meta.className}`}
    >
      {meta.label}
    </span>
  );
}
