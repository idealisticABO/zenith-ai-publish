import { useState, useEffect, useRef, useCallback } from 'react';

const VIDEOS = ['/bg/bg-01.mp4', '/bg/bg-02.mp4', '/bg/bg-03.mp4', '/bg/bg-04.mp4', '/bg/bg-05.mp4', '/bg/bg-06.mp4', '/bg/bg-07.mp4', '/bg/bg-08.mp4'];
const INTERVAL = 8000;
const FADE = 1500;

export default function BackgroundCarousel() {
  const [active, setActive] = useState(0);
  const indexRef = useRef(0);
  const videoRefs = useRef([]);
  const timerRef = useRef(null);

  const advance = useCallback(() => {
    setActive(i => (i + 1) % VIDEOS.length);
  }, []);

  // Keep indexRef in sync
  useEffect(() => {
    indexRef.current = active;
  }, [active]);

  // Play current video, pause previous, preload next, and use timeout as fallback.
  useEffect(() => {
    if (timerRef.current) clearTimeout(timerRef.current);

    const current = videoRefs.current[active];
    const prev = videoRefs.current[(active - 1 + VIDEOS.length) % VIDEOS.length];
    const next = videoRefs.current[(active + 1) % VIDEOS.length];

    if (prev && prev !== current) {
      prev.pause();
      prev.currentTime = 0;
    }

    if (next) {
      next.preload = 'auto';
      next.load();
    }

    if (current) {
      current.currentTime = 0;
      current.play().catch(() => {});
    }

    // Fallback: switch after INTERVAL even if a video is longer or ended event fails.
    timerRef.current = setTimeout(advance, INTERVAL);

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [active, advance]);

  const handleEnded = useCallback((i) => {
    // If the visible video finishes before 8s, switch immediately instead of freezing on last frame.
    if (indexRef.current === i) {
      if (timerRef.current) clearTimeout(timerRef.current);
      advance();
    }
  }, [advance]);

  return (
    <div className="absolute top-0 left-0 w-full h-[80vh] min-h-[700px] overflow-hidden" style={{ zIndex: 0 }}>
      {VIDEOS.map((src, i) => {
        const nextIndex = (active + 1) % VIDEOS.length;
        const shouldPreload = i === active || i === nextIndex;
        return (
          <video
            key={src}
            ref={el => { videoRefs.current[i] = el; }}
            src={src}
            muted
            playsInline
            preload={shouldPreload ? 'auto' : 'metadata'}
            onEnded={() => handleEnded(i)}
            className="absolute inset-0 w-full h-full"
            style={{
              objectFit: 'cover',
              filter: 'blur(4px) saturate(1.5) brightness(0.88)',
              transform: 'scale(1.08)',
              opacity: i === active ? 1 : 0,
              transition: `opacity ${FADE}ms ease-in-out`,
            }}
          />
        );
      })}
      {/* Gradient overlay: transparent top → dark bottom */}
      <div
        className="absolute inset-0"
        style={{
          background: 'linear-gradient(to bottom, transparent 0%, transparent 40%, rgba(10,10,15,0.4) 65%, rgba(10,10,15,0.9) 85%, #0a0a0f 100%)',
        }}
      />
    </div>
  );
}
