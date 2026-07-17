import React from 'react';
import './glass.css';
import LiquidGlass from 'liquid-glass-react';

export default function GlassPanel({ children, className = '', style = {}, ...props }) {
  return (
    <LiquidGlass className={`glass-panel ${className}`} style={style} {...props}>
      {children}
    </LiquidGlass>
  );
}
