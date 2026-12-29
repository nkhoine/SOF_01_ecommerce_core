'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { formatCountdown } from '@/lib/format';

export function useServerCountdown(
  expiresAtIso: string | null | undefined,
  serverTimestampIso?: string | null,
  onExpire?: () => void
) {
  const onExpireRef = useRef(onExpire);
  useEffect(() => {
    onExpireRef.current = onExpire;
  }, [onExpire]);

  const targetMs = useMemo(() => {
    if (!expiresAtIso) return null;
    const t = new Date(expiresAtIso).getTime();
    return Number.isNaN(t) ? null : t;
  }, [expiresAtIso]);

  const serverMs = useMemo(() => {
    if (!serverTimestampIso) return null;
    const s = new Date(serverTimestampIso).getTime();
    return Number.isNaN(s) ? null : s;
  }, [serverTimestampIso]);

  const [remainingMs, setRemainingMs] = useState<number>(0);
  const expiredFiredRef = useRef<string | null>(null);

  useEffect(() => {
    if (targetMs === null) {
      const id = window.setTimeout(() => setRemainingMs(0), 0);
      return () => window.clearTimeout(id);
    }

    // Tính độ lệch đồng hồ server bên trong effect (không gọi Date.now() khi render)
    const offsetMs = serverMs !== null ? serverMs - Date.now() : 0;

    const tick = () => {
      const next = Math.max(0, targetMs - (Date.now() + offsetMs));
      setRemainingMs(next);
      if (next === 0 && expiredFiredRef.current !== expiresAtIso) {
        expiredFiredRef.current = expiresAtIso ?? null;
        onExpireRef.current?.();
      }
    };

    const initId = window.setTimeout(tick, 0);
    const timer = window.setInterval(tick, 1000);
    return () => {
      window.clearTimeout(initId);
      window.clearInterval(timer);
    };
  }, [targetMs, serverMs, expiresAtIso]);

  return {
    remainingMs,
    formatted: formatCountdown(remainingMs),
    isExpired: targetMs !== null && remainingMs === 0,
    hasCountdown: targetMs !== null,
  };
}
