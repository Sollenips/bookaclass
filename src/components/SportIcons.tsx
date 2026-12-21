import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement>;

export function BoxingGloves(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <g transform="rotate(-18 7 12)">
        <path d="M3 11V8a4.2 4.2 0 0 1 8.4 0v3.5c0 2-1.1 3.5-2.1 4.3v3.4H5v-3.4c-1.4-1.2-2-2.9-2-4.8Z" />
        <path d="M10 10c-1.5-.3-2.4.8-2.4 2.2M5 17h4.3" />
      </g>
      <g transform="rotate(18 17 12)">
        <path d="M12.6 11V8A4.2 4.2 0 0 1 21 8v3.5c0 2-.6 3.7-2 4.8v3.4h-4.3v-3.9c-1-.8-2.1-2.3-2.1-4.8Z" />
        <path d="M14 10c1.5-.3 2.4.8 2.4 2.2M14.7 17H19" />
      </g>
    </svg>
  );
}

export function FootballBall(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <circle cx="12" cy="12" r="9.5" />
      <path d="m12 7 4.7 3.4-1.8 5.5H9.1l-1.8-5.5L12 7Z" />
      <path d="M12 7V2.5m4.7 7.9 4.3-1.5m-6.1 7 3 3.8m-8.8-3.8-3 3.8m1.2-9.3L3 8.9" />
    </svg>
  );
}
