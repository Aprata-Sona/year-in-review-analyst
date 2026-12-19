import { useEffect } from 'react';
import { KIROKU_TIPS } from '../lib/anime';

interface KirokuMascotProps {
  visible: boolean;
  message: string | null;
  paused: boolean;
  onSay: (text: string, durationMs?: number) => void;
}

export function KirokuMascot({ visible, message, paused, onSay }: KirokuMascotProps) {
  useEffect(() => {
    if (!visible || paused) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const id = window.setInterval(() => {
      const tip = KIROKU_TIPS[Math.floor(Math.random() * KIROKU_TIPS.length)];
      onSay(tip, 5000);
    }, 16000);

    return () => window.clearInterval(id);
  }, [visible, paused, onSay]);

  if (!visible) return null;

  const handleClick = () => {
    const tip = KIROKU_TIPS[Math.floor(Math.random() * KIROKU_TIPS.length)];
    onSay(tip, 4400);
  };

  return (
    <div className="kiroku-mascot no-print">
      {message && (
        <div role="status" className="kiroku-bubble">
          {message}
        </div>
      )}
      <svg
        viewBox="0 0 120 130"
        role="img"
        aria-label="Kiroku, your helper mascot. Click for a tip."
        tabIndex={0}
        onClick={handleClick}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleClick();
          }
        }}
      >
        <path
          d="M26 44 L22 8 L52 30Z"
          fill="#fff"
          stroke="#2a2140"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        <path
          d="M94 44 L98 8 L68 30Z"
          fill="#fff"
          stroke="#2a2140"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        <path d="M29 36 L27 18 L42 29Z" style={{ fill: 'var(--ac)' }} />
        <path d="M91 36 L93 18 L78 29Z" style={{ fill: 'var(--ac)' }} />
        <ellipse cx="60" cy="78" rx="42" ry="40" fill="#fff" stroke="#2a2140" strokeWidth="3" />
        <g className="kiroku-eyes">
          <ellipse cx="44" cy="76" rx="9" ry="12" fill="#2a2140" />
          <ellipse cx="76" cy="76" rx="9" ry="12" fill="#2a2140" />
          <circle cx="41" cy="71" r="3.6" fill="#fff" />
          <circle cx="73" cy="71" r="3.6" fill="#fff" />
          <circle cx="47" cy="81" r="1.8" fill="#fff" />
          <circle cx="79" cy="81" r="1.8" fill="#fff" />
        </g>
        <ellipse cx="30" cy="92" rx="7" ry="4" fill="#ff8fb8" opacity="0.6" />
        <ellipse cx="90" cy="92" rx="7" ry="4" fill="#ff8fb8" opacity="0.6" />
        <path
          d="M54 94 Q60 100 66 94"
          fill="none"
          stroke="#2a2140"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <path
          d="M44 114 L60 108 L76 114 L60 122Z"
          style={{ fill: 'var(--ac)' }}
          stroke="#2a2140"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}
