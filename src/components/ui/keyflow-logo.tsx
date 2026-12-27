import type { SVGProps } from 'react';

interface KeyflowLogoProps extends SVGProps<SVGSVGElement> {
  /** Primary accent color used on the flowing center key bar. */
  accentColor?: string;
}

/**
 * Keyflow brand mark: three sculpted piano-key bars intersected by a flowing wave.
 * Optimized for crisp legibility from 16×16 favicons to hero lockups.
 */
export function KeyflowLogo({
  accentColor = 'var(--kf-accent)',
  className = 'h-6 w-6',
  ...props
}: KeyflowLogoProps) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
      {...props}
    >
      <rect
        x="1"
        y="1"
        width="30"
        height="30"
        rx="8"
        fill="#0D0F14"
        stroke="rgba(255,255,255,0.14)"
        strokeWidth="1.2"
      />
      {/* Left ivory key bar */}
      <rect x="7.5" y="9" width="4.2" height="14" rx="2.1" fill="#E8E4DC" />
      {/* Center flowing accent key bar */}
      <rect x="13.9" y="6.2" width="4.2" height="19.6" rx="2.1" fill={accentColor} />
      {/* Right muted key bar */}
      <rect
        x="20.3"
        y="11"
        width="4.2"
        height="12"
        rx="2.1"
        fill="#E8E4DC"
        fillOpacity="0.58"
      />
      {/* Flowing energy wave ribbon */}
      <path
        d="M5.5 20.5C9.5 20.5 11.5 13 16 13C20.5 13 22.5 18 26.5 15.5"
        stroke="#FFFFFF"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeOpacity="0.92"
      />
    </svg>
  );
}
