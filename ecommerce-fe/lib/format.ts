const vndFormatter = new Intl.NumberFormat('vi-VN');

export function formatVnd(amount: number | null | undefined): string {
  const value = typeof amount === 'number' && Number.isFinite(amount) ? Math.round(amount) : 0;
  return `${vndFormatter.format(value)} ₫`;
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(d);
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(d);
}

const VARIANT_KEY_ORDER = ['color', 'size', 'spec', 'cap', 'switch'];

export function formatVariantAttributes(attrs: Record<string, string> | undefined | null): string {
  if (!attrs || typeof attrs !== 'object') return '';
  return Object.entries(attrs)
    .sort(([a], [b]) => {
      const ia = VARIANT_KEY_ORDER.indexOf(a.toLowerCase());
      const ib = VARIANT_KEY_ORDER.indexOf(b.toLowerCase());
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.localeCompare(b);
    })
    .map(([key, val]) => (key.toLowerCase() === 'size' ? `Size ${val}` : val))
    .filter(Boolean)
    .join(' / ');
}

export function safeImageUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  // Các URL mẫu trong seed.sql trỏ về cdn.domain.vn không tồn tại thật → trả null để dùng placeholder đẹp
  if (url.includes('cdn.domain.vn')) return null;
  return url;
}

export function formatCountdown(remainingMs: number): string {
  const totalSec = Math.max(0, Math.floor(remainingMs / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
