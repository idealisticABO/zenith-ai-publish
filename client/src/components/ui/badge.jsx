const Badge = ({
  variant = 'default',
  children,
  className = '',
}) => {
  const colors = {
    default: 'bg-white/5 text-text-secondary border-white/10',
    primary: 'bg-brand/15 text-brand-light border-brand/20',
    success: 'bg-success/15 text-success border-success/20',
    danger: 'bg-danger/15 text-danger border-danger/20',
    warning: 'bg-warning/15 text-warning border-warning/20',
  };

  return (
    <span className={`
      inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium
      border ${colors[variant] || colors.default}
      ${className}
    `.trim()}>
      {children}
    </span>
  );
};

export default Badge;
