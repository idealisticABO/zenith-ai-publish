const Skeleton = ({ width, height, rounded = 'lg', className = '' }) => {
  return (
    <div
      className={`animate-pulse bg-white/5 ${className}`}
      style={{ width: width || '100%', height: height || '1rem', borderRadius: rounded === 'full' ? '9999px' : rounded === 'lg' ? '12px' : '8px' }}
    />
  );
};

export default Skeleton;
