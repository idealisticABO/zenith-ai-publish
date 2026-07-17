import './liquid-bg.css';

const PILLARS = [
  { cls: 'p1', scale: 8  },
  { cls: 'p2', scale: 14 },
  { cls: 'p3', scale: 6  },
  { cls: 'p4', scale: 16 },
  { cls: 'p5', scale: 10 },
  { cls: 'p6', scale: 12 },
];

export default function LiquidBg() {
  return (
    <div className="liquid-bg">
      {/* SVG filters — one per pillar for variable refraction strength */}
      <svg className="liquid-bg-svg" xmlns="http://www.w3.org/2000/svg">
        <defs>
          {PILLARS.map(p => (
            <filter key={p.cls} id={`glassPillarRefract-${p.cls}`} x="-30%" y="-30%" width="160%" height="160%">
              <feTurbulence
                type="fractalNoise"
                baseFrequency="0.002 0.03"
                numOctaves="2"
                seed={parseInt(p.cls.slice(1))}
                result="noise"
              />
              <feDisplacementMap
                in="SourceGraphic"
                in2="noise"
                scale={p.scale}
                xChannelSelector="R"
                yChannelSelector="G"
                result="displaced"
              />
              <feGaussianBlur in="displaced" stdDeviation="0.4" />
            </filter>
          ))}
          {/* Shared filter for all pillars */}
          <filter id="glassPillarRefract" x="-30%" y="-30%" width="160%" height="160%">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.002 0.03"
              numOctaves="2"
              seed="7"
              result="noise"
            />
            <feDisplacementMap
              in="SourceGraphic"
              in2="noise"
              scale="10"
              xChannelSelector="R"
              yChannelSelector="G"
              result="displaced"
            />
            <feGaussianBlur in="displaced" stdDeviation="0.4" />
          </filter>
        </defs>
      </svg>

      {/* Layer 1a: Base image */}
      <div className="liquid-bg-base-img" />

      {/* Layer 2: Glass pillars (refraction) */}
      {PILLARS.map(p => (
        <div key={p.cls} className={`glass-pillar ${p.cls}`}>
          {/* Refraction core */}
          <div className="glass-pillar-core" />
          {/* Surface sheen */}
          <div className="glass-pillar-sheen" />
          {/* Rim light */}
          <div className="glass-pillar-rim" />
        </div>
      ))}

      {/* Layer 1b: Dark veil (above pillars so they're visible but still dark) */}
      <div className="liquid-bg-veil" />
    </div>
  );
}
