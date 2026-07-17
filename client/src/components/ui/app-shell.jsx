const AppShell = ({ children, className = '' }) => {
  return (
    <div className={`min-h-screen bg-bg-primary text-text-primary ${className}`}>
      {children}
    </div>
  );
};

export default AppShell;
