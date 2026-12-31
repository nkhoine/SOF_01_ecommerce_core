import React from 'react';

export interface CrosshairFrameProps extends React.HTMLAttributes<HTMLDivElement> {
  allCorners?: boolean;
}

export function CrosshairFrame({
  allCorners = false,
  className = '',
  children,
  ...props
}: CrosshairFrameProps) {
  return (
    <div className={`relative ${className}`} {...props}>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -top-2 -left-1.5 hidden select-none font-mono text-xs leading-none text-ink-muted md:block"
      >
        +
      </span>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -right-1.5 -bottom-2 hidden select-none font-mono text-xs leading-none text-ink-muted md:block"
      >
        +
      </span>
      {allCorners ? (
        <>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -top-2 -right-1.5 hidden select-none font-mono text-xs leading-none text-ink-muted md:block"
          >
            +
          </span>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-2 -left-1.5 hidden select-none font-mono text-xs leading-none text-ink-muted md:block"
          >
            +
          </span>
        </>
      ) : null}
      {children}
    </div>
  );
}
