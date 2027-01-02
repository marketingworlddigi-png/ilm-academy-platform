import type { ReactNode } from "react";

// Small outline icons for the academy pages. Plain strokes, no fill, so they take the colour of the text around them.
// They are decoration: every one is hidden from screen readers, and the words beside it carry the meaning.

function Svg({ children, className = "h-6 w-6" }: { children: ReactNode; className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {children}
    </svg>
  );
}

type P = { className?: string };

export const SmileIcon = (p: P) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M8.5 14.2c.9 1.3 2.1 2 3.5 2s2.6-.7 3.5-2" />
    <path d="M9 9.6h.01M15 9.6h.01" strokeWidth="2.6" />
  </Svg>
);

export const UserIcon = (p: P) => (
  <Svg {...p}>
    <circle cx="12" cy="8" r="3.6" />
    <path d="M4.8 20c.6-3.7 3.4-5.8 7.2-5.8s6.6 2.1 7.2 5.8" />
  </Svg>
);

export const ShieldIcon = (p: P) => (
  <Svg {...p}>
    <path d="M12 3l7.5 2.8v5.6c0 4.6-3.1 8.1-7.5 9.6-4.4-1.5-7.5-5-7.5-9.6V5.8L12 3z" />
    <path d="m8.8 12.2 2.3 2.3 4.2-4.6" />
  </Svg>
);

export const SproutIcon = (p: P) => (
  <Svg {...p}>
    <path d="M12 20.5V11" />
    <path d="M12 11C12 7.2 9.4 5 5.5 5 5.5 8.8 8 11 12 11z" />
    <path d="M12 13.5c0-3 2.1-5 5.5-5 0 3.2-2 5-5.5 5z" />
  </Svg>
);

export const PeopleIcon = (p: P) => (
  <Svg {...p}>
    <circle cx="9" cy="8.5" r="3.2" />
    <path d="M2.8 19.5c.5-3.3 2.9-5.2 6.2-5.2s5.7 1.9 6.2 5.2" />
    <circle cx="17.2" cy="9.6" r="2.6" />
    <path d="M17 14.5c2.4.1 3.9 1.6 4.3 4.2" />
  </Svg>
);

export const RepeatIcon = (p: P) => (
  <Svg {...p}>
    <path d="M17 3.5l3 3-3 3" />
    <path d="M4 11V9.5a3 3 0 0 1 3-3h13" />
    <path d="M7 20.5l-3-3 3-3" />
    <path d="M20 13v1.5a3 3 0 0 1-3 3H4" />
  </Svg>
);

export const SwapIcon = (p: P) => (
  <Svg {...p}>
    <path d="M4 8h14" />
    <path d="m14.5 4.5 3.5 3.5-3.5 3.5" />
    <path d="M20 16H6" />
    <path d="M9.5 12.5 6 16l3.5 3.5" />
  </Svg>
);

export const CheckIcon = (p: P) => (
  <Svg {...p}>
    <path d="m4.5 12.5 5 5 10-11" />
  </Svg>
);

export const ArrowIcon = (p: P) => (
  <Svg {...p}>
    <path d="M4 12h15" />
    <path d="m13 6 6 6-6 6" />
  </Svg>
);

export const BookIcon = (p: P) => (
  <Svg {...p}>
    <path d="M12 6.5C10.2 5 7.6 4.5 4.5 4.8v12.6c3.1-.3 5.7.2 7.5 1.7 1.8-1.5 4.4-2 7.5-1.7V4.8c-3.1-.3-5.7.2-7.5 1.7z" />
    <path d="M12 6.5v12" />
  </Svg>
);

export const ClockIcon = (p: P) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="8.6" />
    <path d="M12 7.4V12l3.2 2" />
  </Svg>
);

export const GlobeIcon = (p: P) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="8.6" />
    <path d="M3.6 12h16.8" />
    <path d="M12 3.4c2.4 2.4 3.5 5.3 3.5 8.6s-1.1 6.2-3.5 8.6c-2.4-2.4-3.5-5.3-3.5-8.6S9.6 5.8 12 3.4z" />
  </Svg>
);

export const CalendarIcon = (p: P) => (
  <Svg {...p}>
    <rect x="4" y="5.5" width="16" height="14.5" rx="2.4" />
    <path d="M4 10h16" />
    <path d="M8.5 3.5v4M15.5 3.5v4" />
  </Svg>
);

export const ChatIcon = (p: P) => (
  <Svg {...p}>
    <path d="M20 12.2c0 3.6-3.6 6.3-8 6.3-1 0-2-.1-2.9-.4L5 19.5l1.2-3.4C4.9 15 4 13.7 4 12.2 4 8.6 7.6 6 12 6s8 2.6 8 6.2z" />
    <path d="M8.6 11.6h.01M12 11.6h.01M15.4 11.6h.01" strokeWidth="2.4" />
  </Svg>
);

export const MailIcon = (p: P) => (
  <Svg {...p}>
    <rect x="3.5" y="5.5" width="17" height="13" rx="2.4" />
    <path d="m4.5 7.5 7.5 6 7.5-6" />
  </Svg>
);

/** A speech bubble with a telephone handset, the way people know WhatsApp. Put the number or a hidden "WhatsApp" next to it: the icon alone says nothing to a screen reader. */
export const WhatsAppIcon = (p: P) => (
  <Svg {...p}>
    <path d="M3.5 20.5 5 15.8A8.5 8.5 0 1 1 8.4 19l-4.9 1.5Z" />
    <path d="M9 8.5c0 3.5 3 6.5 6.5 6.5l1-1.5-2-1-1 .8a4 4 0 0 1-2-2l.8-1-1-2L9 8.5Z" />
  </Svg>
);

export const LockIcon = (p: P) => (
  <Svg {...p}>
    <rect x="5" y="10.5" width="14" height="9.5" rx="2.4" />
    <path d="M8.2 10.5V8a3.8 3.8 0 0 1 7.6 0v2.5" />
    <path d="M12 14.4v2" />
  </Svg>
);

export const VideoIcon = (p: P) => (
  <Svg {...p}>
    <rect x="3.5" y="6.5" width="12.5" height="11" rx="2.6" />
    <path d="m16 10.6 4.5-2.4v7.6L16 13.4" />
  </Svg>
);

export const CoinIcon = (p: P) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="8.6" />
    <path d="M14.8 9.4c-.5-.9-1.4-1.4-2.8-1.4-1.6 0-2.7.8-2.7 2 0 3 5.6 1.2 5.6 4.2 0 1.2-1.2 2-2.9 2-1.5 0-2.6-.6-3.1-1.6" />
    <path d="M12 6.4V8M12 16v1.6" />
  </Svg>
);

export const HeartIcon = (p: P) => (
  <Svg {...p}>
    <path d="M12 19.6C6.2 15.4 4 12.4 4 9.4 4 7 5.8 5.2 8.1 5.2c1.6 0 3 .9 3.9 2.3.9-1.4 2.3-2.3 3.9-2.3C18.2 5.2 20 7 20 9.4c0 3-2.2 6-8 10.2z" />
  </Svg>
);

export const TargetIcon = (p: P) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="8.6" />
    <circle cx="12" cy="12" r="4.6" />
    <circle cx="12" cy="12" r="1" fill="currentColor" />
  </Svg>
);

export const InfoIcon = (p: P) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="8.6" />
    <path d="M12 11v5.2" />
    <path d="M12 7.8h.01" strokeWidth="2.6" />
  </Svg>
);

export const LayersIcon = (p: P) => (
  <Svg {...p}>
    <path d="m12 4 8.4 4.4L12 12.8 3.6 8.4 12 4z" />
    <path d="m3.6 12.2 8.4 4.4 8.4-4.4" />
    <path d="m3.6 16 8.4 4.4 8.4-4.4" />
  </Svg>
);

export const MinusIcon = (p: P) => (
  <Svg {...p}>
    <path d="M5.5 12h13" />
  </Svg>
);
