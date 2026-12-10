import type { ReactNode } from "react";

/** Small stroke icons drawn for MyBimby. Decorative only: always paired with visible text. */
function Svg({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <svg className={`icon ${className ?? ""}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {children}
    </svg>
  );
}

export const IconPot = (p: { className?: string }) => (
  <Svg {...p}>
    <path d="M4 10h16v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5v-5Z" />
    <path d="M2 10h2M20 10h2M9 6.5c0-1 1-1.5 1-2.5M14 6.5c0-1 1-1.5 1-2.5" />
  </Svg>
);

export const IconClock = (p: { className?: string }) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 7.5V12l3 2" />
  </Svg>
);

export const IconPeople = (p: { className?: string }) => (
  <Svg {...p}>
    <circle cx="9" cy="8.5" r="3" />
    <path d="M3.5 19a5.5 5.5 0 0 1 11 0" />
    <path d="M15.5 5.8a3 3 0 0 1 0 5.4M17.5 14a5.5 5.5 0 0 1 3 5" />
  </Svg>
);

export const IconTimer = (p: { className?: string }) => (
  <Svg {...p}>
    <circle cx="12" cy="13.5" r="7.5" />
    <path d="M10 2.5h4M12 9.5v4" />
  </Svg>
);

export const IconThermometer = (p: { className?: string }) => (
  <Svg {...p}>
    <path d="M10 14.5V5a2 2 0 1 1 4 0v9.5a4 4 0 1 1-4 0Z" />
    <path d="M12 9v7" />
  </Svg>
);

export const IconGauge = (p: { className?: string }) => (
  <Svg {...p}>
    <path d="M4.2 17a8.5 8.5 0 1 1 15.6 0" />
    <path d="m12 14 3.5-4.5" />
    <circle cx="12" cy="14" r="1" />
  </Svg>
);

export const IconReverse = (p: { className?: string }) => (
  <Svg {...p}>
    <path d="M4 12a8 8 0 1 0 2.5-5.8" />
    <path d="M4 4v4.5h4.5" />
  </Svg>
);

export const IconChevronLeft = (p: { className?: string }) => (
  <Svg {...p}>
    <path d="m14.5 6-6 6 6 6" />
  </Svg>
);

export const IconChevronRight = (p: { className?: string }) => (
  <Svg {...p}>
    <path d="m9.5 6 6 6-6 6" />
  </Svg>
);

export const IconWarning = (p: { className?: string }) => (
  <Svg {...p}>
    <path d="M12 3.5 2.5 20h19L12 3.5Z" />
    <path d="M12 10v4.5M12 17.2v.1" />
  </Svg>
);
