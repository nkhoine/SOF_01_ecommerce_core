'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { getPaymentStatus } from '@/features/payment/api';
import type { PaymentStatusResponse } from '@/features/payment/types';
import { ApiClientError } from '@/lib/http';

export function usePaymentPolling(orderCode: string | null) {
  const [data, setData] = useState<PaymentStatusResponse | null>(null);
  const [error, setError] = useState<ApiClientError | null>(null);
  const [attempt, setAttempt] = useState<number>(0);
  const [maxAttempts, setMaxAttempts] = useState<number>(10);
  const [isPolling, setIsPolling] = useState<boolean>(false);
  const [exhausted, setExhausted] = useState<boolean>(false);
  const [pollTrigger, setPollTrigger] = useState<number>(0);

  const timerRef = useRef<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const stop = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    abortRef.current?.abort();
    abortRef.current = null;
    setIsPolling(false);
  }, []);

  const restart = useCallback(() => {
    stop();
    setAttempt(0);
    setExhausted(false);
    setError(null);
    setPollTrigger((n) => n + 1);
  }, [stop]);

  useEffect(() => {
    if (!orderCode) return;

    let cancelled = false;
    let currentAttempt = 0;
    let limit = 10;

    const runPoll = async () => {
      if (cancelled) return;
      setIsPolling(true);
      currentAttempt += 1;
      setAttempt(currentAttempt);

      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const res = await getPaymentStatus(orderCode, controller.signal);
        if (cancelled) return;

        const payload = res.data;
        setData(payload);

        if (payload.max_poll_attempts && payload.max_poll_attempts > 0) {
          limit = payload.max_poll_attempts;
          setMaxAttempts(limit);
        }

        if (payload.payment_status !== 'PENDING_VERIFICATION') {
          setIsPolling(false);
          return;
        }

        if (currentAttempt >= limit) {
          setExhausted(true);
          setIsPolling(false);
          return;
        }

        const delayMs = payload.next_poll_after_ms ?? 3000;
        timerRef.current = window.setTimeout(runPoll, delayMs);
      } catch (err) {
        if (cancelled) return;
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (err instanceof ApiClientError) {
          setError(err);
        } else {
          setError(
            new ApiClientError(0, {
              code: 'ERR_NETWORK',
              message: 'Không thể kiểm tra trạng thái thanh toán. Vui lòng thử lại.',
            })
          );
        }
        setIsPolling(false);
      }
    };

    void runPoll();

    return () => {
      cancelled = true;
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      abortRef.current?.abort();
      abortRef.current = null;
    };
  }, [orderCode, pollTrigger]);

  return { data, error, attempt, maxAttempts, isPolling, exhausted, stop, restart };
}
