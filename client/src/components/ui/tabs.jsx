const Tabs = ({ tabs, active, onChange, className = '' }) => {
  return (
    <div className={`flex gap-1 p-1 bg-white/[0.03] rounded-xl border border-white/[0.05] ${className}`}>
      {tabs.map(tab => (
        <button
          key={tab.key}
          onClick={() => onChange(tab.key)}
          className={`
            px-4 py-2 rounded-[10px] text-sm font-medium transition-all duration-200
            ${active === tab.key
              ? 'bg-white/10 text-white shadow-sm'
              : 'text-text-secondary hover:text-white hover:bg-white/[0.04]'
            }
          `.trim()}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
};

export default Tabs;
