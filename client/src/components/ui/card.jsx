const Card = ({
  children,
  glass = false,
  padded = true,
  className = '',
  ...props
}) => {
  return (
    <div
      className={`
        rounded-2xl border border-white/[0.06]
        ${glass
          ? 'bg-white/[0.03] backdrop-blur-2xl shadow-[0_8px_32px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.06)]'
          : 'bg-bg-card shadow-lg shadow-black/20'
        }
        ${padded ? 'p-6' : ''}
        ${className}
      `.trim()}
      {...props}
    >
      {children}
    </div>
  );
};

export default Card;
