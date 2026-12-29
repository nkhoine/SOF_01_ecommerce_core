import { formatVnd } from '@/lib/format';

interface MoneyTextProps {
  amount: number;
  originalAmount?: number | null;
  className?: string;
  originalClassName?: string;
}

export function MoneyText({
  amount,
  originalAmount,
  className = 'font-semibold text-slate-900',
  originalClassName = 'text-xs text-slate-400 line-through',
}: MoneyTextProps) {
  const showOriginal = typeof originalAmount === 'number' && originalAmount > amount;
  return (
    <span className="inline-flex flex-wrap items-baseline gap-1.5">
      <span className={className}>{formatVnd(amount)}</span>
      {showOriginal ? <span className={originalClassName}>{formatVnd(originalAmount)}</span> : null}
    </span>
  );
}
