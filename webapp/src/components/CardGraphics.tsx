interface GuillochePatternProps {
  variant?: 'spiral' | 'rings';
  opacity?: number;
}

export function GuillochePattern({ variant = 'rings', opacity = 0.28 }: GuillochePatternProps) {
  if (variant === 'spiral') {
    const petals = Array.from({ length: 18 }, (_, i) => i * 20);
    return (
      <svg
        viewBox="0 0 260 220"
        fill="none"
        aria-hidden="true"
        style={{
          position: 'absolute',
          right: -36,
          top: -12,
          width: 245,
          height: 225,
          opacity,
          pointerEvents: 'none',
        }}
      >
        <g transform="translate(152 110)">
          {petals.map((deg) => (
            <ellipse
              key={deg}
              cx="0"
              cy="0"
              rx="86"
              ry="34"
              stroke="white"
              strokeWidth="0.9"
              transform={`rotate(${deg})`}
            />
          ))}
        </g>
      </svg>
    );
  }

  const radii = Array.from({ length: 15 }, (_, i) => 26 + i * 9.5);
  return (
    <svg
      viewBox="0 0 260 220"
      fill="none"
      aria-hidden="true"
      style={{
        position: 'absolute',
        right: -46,
        top: -28,
        width: 240,
        height: 240,
        opacity,
        pointerEvents: 'none',
      }}
    >
      {radii.map((r) => (
        <circle
          key={r}
          cx="210"
          cy="86"
          r={r}
          stroke="white"
          strokeWidth="0.9"
        />
      ))}
    </svg>
  );
}

export function EmvChip() {
  return (
    <svg width="38" height="28" viewBox="0 0 38 28" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="emvGold" x1="0" y1="0" x2="38" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fde68a" />
          <stop offset="50%" stopColor="#eab308" />
          <stop offset="100%" stopColor="#b45309" />
        </linearGradient>
      </defs>
      <rect width="38" height="28" rx="6" fill="url(#emvGold)" />
      <rect x="0.75" y="0.75" width="36.5" height="26.5" rx="5.25" stroke="rgba(120,53,15,0.45)" />
      <path d="M12 0V28M26 0V28M0 9.5H12M26 9.5H38M0 18.5H12M26 18.5H38" stroke="rgba(120,53,15,0.42)" strokeWidth="1.2" />
      <rect x="13" y="7" width="12" height="14" rx="2.5" stroke="rgba(120,53,15,0.4)" strokeWidth="1.1" />
    </svg>
  );
}

export function ContactlessIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M8.5 8.5a5 5 0 0 1 0 7" stroke="white" strokeWidth="2" strokeLinecap="round" />
      <path d="M12.2 5.8a9 9 0 0 1 0 12.4" stroke="white" strokeWidth="2" strokeLinecap="round" />
      <path d="M16 3.2a13 13 0 0 1 0 17.6" stroke="white" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
