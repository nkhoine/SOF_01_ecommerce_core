import React from 'react';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  crosshair?: boolean;
}

export function Card({ crosshair = false, className = '', children, ...props }: CardProps) {
  return (
    <div className={`bp-card ${crosshair ? 'bp-crosshair' : ''} ${className}`} {...props}>
      {children}
    </div>
  );
}
