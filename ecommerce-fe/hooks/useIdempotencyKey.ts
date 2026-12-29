'use client';

import { useCallback, useRef, useState } from 'react';

function generateUuidV4(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function useIdempotencyKey() {
  const [key, setKey] = useState<string>(() => generateUuidV4());
  const keyRef = useRef<string>(key);

  const getKey = useCallback((): string => keyRef.current, []);

  const regenerate = useCallback((): string => {
    const next = generateUuidV4();
    keyRef.current = next;
    setKey(next);
    return next;
  }, []);

  return { idempotencyKey: key, getKey, regenerate };
}
