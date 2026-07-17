const EmptyState = ({ icon = '📭', title = '暂无数据', description = '', className = '' }) => {
  return (
    <div className={`flex flex-col items-center justify-center py-16 px-4 text-center ${className}`}>
      <div className="text-5xl mb-4 opacity-40">{icon}</div>
      <h4 className="text-lg font-semibold text-white mb-2">{title}</h4>
      {description && <p className="text-sm text-text-secondary max-w-md">{description}</p>}
    </div>
  );
};

export default EmptyState;
