import { forwardRef } from 'react';

const Input = forwardRef(({
  label,
  error,
  className = '',
  ...props
}, ref) => {
  return (
    <div className="flex flex-col gap-1.5">
      {label && <label className="text-sm font-medium text-text-secondary">{label}</label>}
      <input
        ref={ref}
        className={`
          w-full px-4 py-2.5 rounded-xl bg-bg-input border border-white/10
          text-white placeholder:text-text-secondary/50 text-sm
          focus:outline-none focus:border-brand/50 focus:ring-1 focus:ring-brand/20
          transition-all duration-200
          ${error ? 'border-danger/50 focus:border-danger/50 focus:ring-danger/20' : ''}
          ${className}
        `.trim()}
        {...props}
      />
      {error && <span className="text-xs text-danger">{error}</span>}
    </div>
  );
});

Input.displayName = 'Input';
export default Input;
