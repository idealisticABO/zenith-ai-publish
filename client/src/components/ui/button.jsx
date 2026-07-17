import { forwardRef } from 'react';

const variants = {
  primary: 'bg-brand hover:bg-brand-light text-white shadow-lg shadow-brand/25',
  secondary: 'bg-white/5 hover:bg-white/10 text-white border border-white/10',
  ghost: 'bg-transparent hover:bg-white/5 text-text-secondary hover:text-white',
  danger: 'bg-danger/15 hover:bg-danger/25 text-danger border border-danger/20',
  success: 'bg-success/15 hover:bg-success/25 text-success border border-success/20',
  glass: [
    'relative overflow-hidden',
    'glass-effect',
    'text-white group',
    'hover:glass-effect-hover',
    'transition-all duration-300',
  ].join(' '),
};

const sizes = {
  sm: 'px-3 py-1.5 text-xs rounded-lg',
  md: 'px-4 py-2 text-sm rounded-xl',
  lg: 'px-6 py-3 text-base rounded-2xl',
  xl: 'px-8 py-4 text-lg rounded-2xl',
  icon: 'w-9 h-9 p-0 rounded-xl flex items-center justify-center',
};

const Button = forwardRef(({
  variant = 'primary',
  size = 'md',
  disabled = false,
  loading = false,
  className = '',
  style = {},
  children,
  ...props
}, ref) => {
  const isGlass = variant === 'glass';

  // Glass inner gradient overlay mask
  const glassOverlay = isGlass ? (
    <span
      aria-hidden
      className="absolute inset-0 pointer-events-none rounded-[inherit]"
      style={{
        background: 'linear-gradient(180deg, rgba(255,255,255,0.04) 0%, rgba(255,255,255,0.01) 40%, transparent 100%)',
      }}
    />
  ) : null;

  // Content wrapper for glass mode (enables mix-blend-lighten)
  const content = (
    <>
      {loading && (
        <span className="inline-block w-4 h-4 border-2 border-current/30 border-t-current rounded-full animate-spin" />
      )}
      {children}
    </>
  );

  const wrappedContent = isGlass ? (
    <span className="relative z-10 flex items-center gap-2" style={{ mixBlendMode: 'lighten' }}>
      {content}
    </span>
  ) : content;

  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={`
        inline-flex items-center justify-center gap-2 font-medium
        transition-all duration-200 cursor-pointer
        disabled:opacity-50 disabled:cursor-not-allowed
        ${variants[variant] || variants.primary}
        ${sizes[size] || sizes.md}
        ${isGlass ? '' : ''}
        ${className}
      `.trim()}
      style={style}
      {...props}
    >
      {glassOverlay}
      {wrappedContent}
    </button>
  );
});

Button.displayName = 'Button';
export default Button;
