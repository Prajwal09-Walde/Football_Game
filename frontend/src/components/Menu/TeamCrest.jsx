import React from 'react';

export default function TeamCrest({ team, size = 38 }) {
  const primary = team?.color || '#1e293b';
  const secondary = team?.secondaryColor || team?.secondary_color || '#d4a843';
  const label = (team?.shortName || team?.short_name || team?.name?.slice(0, 3) || 'FC').toUpperCase();
  const isLightPrimary = ['#ffffff', '#fde100', '#f8fafc'].includes(primary.toLowerCase());

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      style={{ flexShrink: 0, filter: 'drop-shadow(0 2px 6px rgba(0,0,0,0.5))' }}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`grad-${label}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={primary} />
          <stop offset="100%" stopColor={secondary} />
        </linearGradient>
      </defs>
      <path
        d="M32 4 L56 12 V32 C56 46 45 55 32 60 C19 55 8 46 8 32 V12 Z"
        fill={`url(#grad-${label})`}
        stroke="#d4a843"
        strokeWidth="2.5"
      />
      <path
        d="M32 10 L50 16 V32 C50 42 42 49 32 53 C22 49 14 42 14 32 V16 Z"
        fill="rgba(10, 12, 20, 0.45)"
      />
      <text
        x="32"
        y="37"
        textAnchor="middle"
        fill={isLightPrimary ? '#0f172a' : '#ffffff'}
        stroke="#000000"
        strokeWidth="0.6"
        fontFamily="Teko, Oswald, sans-serif"
        fontWeight="700"
        fontSize="17"
        letterSpacing="1"
      >
        {label}
      </text>
    </svg>
  );
}
