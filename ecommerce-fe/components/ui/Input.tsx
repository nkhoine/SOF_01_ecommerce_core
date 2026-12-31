import React from 'react';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  invalid?: boolean;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ invalid = false, className = '', ...props }, ref) => {
    return (
      <input
        ref={ref}
        className={`bp-input h-10 w-full px-3 text-sm ${
          invalid ? 'border-danger focus-visible:border-danger focus-visible:outline-danger/20' : ''
        } ${className}`}
        {...props}
      />
    );
  }
);

Input.displayName = 'Input';
