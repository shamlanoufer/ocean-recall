/**
 * @fileoverview Faceted SVG Memory Gem emblem rendered across the Expedition Map,
 * Level Intro, and Victory screens. Uses level-specific palettes from `GEM_THEMES`.
 */
import { GEM_THEMES } from '../constants/assets';

interface GemIconProps {
  level: number;
  collected?: boolean;
  size?: number;
  className?: string;
}

/** Renders an illuminated or locked Memory Gem SVG icon for levels 1 through 5. */
export function GemIcon({ level, collected = true, size = 44, className = '' }: GemIconProps) {
  const theme = GEM_THEMES[level] ?? GEM_THEMES[1];
  const gradId = `gem-grad-${level}-${collected ? 'on' : 'off'}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={className}
      style={collected ? { filter: `drop-shadow(0 0 10px ${theme.glow})` } : undefined}
    >
      <defs>
        <linearGradient id={gradId} x1="12" y1="8" x2="52" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={collected ? theme.highlight : '#486882'} />
          <stop offset="50%" stopColor={collected ? theme.primary : '#2C4A63'} />
          <stop offset="100%" stopColor={collected ? theme.shadow : '#183044'} />
        </linearGradient>
      </defs>
      <polygon
        points="20,10 44,10 56,24 32,56 8,24"
        fill={`url(#${gradId})`}
        stroke={collected ? theme.highlight : '#5C7F9B'}
        strokeOpacity={collected ? 0.9 : 0.45}
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <polyline
        points="8,24 56,24"
        stroke={collected ? theme.highlight : '#5C7F9B'}
        strokeOpacity={collected ? 0.65 : 0.3}
        strokeWidth="1.5"
      />
      <polyline
        points="20,10 24,24 32,56 40,24 44,10"
        stroke={collected ? '#FFFFFF' : '#5C7F9B'}
        strokeOpacity={collected ? 0.55 : 0.25}
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}
