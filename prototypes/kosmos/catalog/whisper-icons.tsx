// Whisper's own icons, copied path for path. The desktop app (src/renderer) imports no icon library:
// every icon is an inline SVG, most of them lucide paths pasted in, a few drawn for Whisper. The
// dashboard (whisper_web) uses lucide-react 0.294 plus one custom mark. Both sets live here so the
// Icons section can show them side by side, and the desktop column draws with them instead of the
// catalog's lucide 1.x wherever the real app has its own.
import type { ReactNode, SVGProps } from "react";
import { cn } from "@proto/lib/cn";

type IconProps = Omit<SVGProps<SVGSVGElement>, "children">;

/** A 24px stroke icon in lucide's grid, as the real app writes it. */
function Stroke({ children, className, strokeWidth = 2, ...props }: IconProps & { children: ReactNode }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn("size-4 shrink-0", className)}
      {...props}
    >
      {children}
    </svg>
  );
}

// ---------- desktop: src/renderer ----------

export const GlobeIcon = (p: IconProps) => (
  <Stroke {...p}>
    <circle cx="12" cy="12" r="10" />
    <path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20" />
    <path d="M2 12h20" />
  </Stroke>
);

export const BrainIcon = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M12 18V5" />
    <path d="M15 13a4.17 4.17 0 0 1-3-4 4.17 4.17 0 0 1-3 4" />
    <path d="M17.598 6.5A3 3 0 1 0 12 5a3 3 0 1 0-5.598 1.5" />
    <path d="M17.997 5.125a4 4 0 0 1 2.526 5.77" />
    <path d="M18 18a4 4 0 0 0 2-7.464" />
    <path d="M19.967 17.483A4 4 0 1 1 12 18a4 4 0 1 1-7.967-.517" />
    <path d="M6 18a4 4 0 0 1-2-7.464" />
    <path d="M6.003 5.125a4 4 0 0 0-2.526 5.77" />
  </Stroke>
);

export const SparklesIcon = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z" />
    <path d="M20 2v4" />
    <path d="M22 4h-4" />
    <circle cx="4" cy="20" r="2" />
  </Stroke>
);

/** The older feather-style copy: no round caps, 13px sheet. */
export const CopyIcon = ({ className, ...p }: IconProps) => (
  <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className={cn("size-4 shrink-0", className)} {...p}>
    <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
    <path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" />
  </svg>
);

export const CheckIcon = (p: IconProps) => (
  <Stroke strokeWidth={2.5} {...p}>
    <path d="M20 6L9 17l-5-5" />
  </Stroke>
);

export const CloseIcon = (p: IconProps) => (
  <Stroke {...p}>
    <line x1="18" y1="6" x2="6" y2="18" />
    <line x1="6" y1="6" x2="18" y2="18" />
  </Stroke>
);

export const PauseIcon = (p: IconProps) => (
  <Stroke {...p}>
    <rect x="14" y="3" width="5" height="18" rx="1" />
    <rect x="5" y="3" width="5" height="18" rx="1" />
  </Stroke>
);

export const PlayIcon = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z" />
  </Stroke>
);

const soundBars = ["M2 10v3", "M6 6v11", "M10 3v18", "M14 8v7", "M18 5v13", "M22 10v3"];
/** audio-lines; while a session runs each bar bounces, staggered by 0.2s. */
export const SoundBarsIcon = ({ animated, ...p }: IconProps & { animated?: boolean }) => (
  <Stroke {...p}>
    {soundBars.map((d, i) => (
      <path
        key={d}
        d={d}
        className={animated ? "wh-audio-wave origin-center" : undefined}
        style={animated ? { animationDelay: `${-0.2 * (i + 1)}s` } : undefined}
      />
    ))}
  </Stroke>
);

export const StopSquareIcon = ({ className, ...p }: IconProps) => (
  <svg aria-hidden viewBox="0 0 9 9" fill="none" className={cn("h-2.75 w-3 shrink-0", className)} {...p}>
    <rect width="9" height="9" rx="1" fill="currentColor" />
  </svg>
);

export const ChevronUpIcon = (p: IconProps) => (
  <Stroke {...p}>
    <path d="m18 15-6-6-6 6" />
  </Stroke>
);

export const ChevronDownIcon = (p: IconProps) => (
  <Stroke {...p}>
    <path d="m6 9 6 6 6-6" />
  </Stroke>
);

/** Three vertical dots drawn on a 16×17 grid: the Settings button in the header. */
export const SettingsDotsIcon = ({ className, ...p }: IconProps) => (
  <svg aria-hidden viewBox="0 0 16 17" fill="none" className={cn("size-4 shrink-0", className)} {...p}>
    <path
      d="M8.0013 3.16406C7.82449 3.16406 7.65492 3.2343 7.5299 3.35932C7.40487 3.48435 7.33464 3.65392 7.33464 3.83073C7.33464 4.00754 7.40487 4.17711 7.5299 4.30213C7.65492 4.42716 7.82449 4.4974 8.0013 4.4974C8.17811 4.4974 8.34768 4.42716 8.47271 4.30213C8.59773 4.17711 8.66797 4.00754 8.66797 3.83073C8.66797 3.65392 8.59773 3.48435 8.47271 3.35932C8.34768 3.2343 8.17811 3.16406 8.0013 3.16406ZM8.0013 7.83073C7.82449 7.83073 7.65492 7.90097 7.5299 8.02599C7.40487 8.15102 7.33464 8.32058 7.33464 8.4974C7.33464 8.67421 7.40487 8.84378 7.5299 8.9688C7.65492 9.09382 7.82449 9.16406 8.0013 9.16406C8.17811 9.16406 8.34768 9.09382 8.47271 8.9688C8.59773 8.84378 8.66797 8.67421 8.66797 8.4974C8.66797 8.32058 8.59773 8.15102 8.47271 8.02599C8.34768 7.90097 8.17811 7.83073 8.0013 7.83073ZM8.0013 12.4974C7.82449 12.4974 7.65492 12.5676 7.5299 12.6927C7.40487 12.8177 7.33464 12.9873 7.33464 13.1641C7.33464 13.3409 7.40487 13.5104 7.5299 13.6355C7.65492 13.7605 7.82449 13.8307 8.0013 13.8307C8.17811 13.8307 8.34768 13.7605 8.47271 13.6355C8.59773 13.5104 8.66797 13.3409 8.66797 13.1641C8.66797 12.9873 8.59773 12.8177 8.47271 12.6927C8.34768 12.5676 8.17811 12.4974 8.0013 12.4974Z"
      fill="currentColor"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

/** The backslash keycap, drawn because the font's "\" sits too low. */
export const BackslashIcon = ({ className, ...p }: IconProps) => (
  <svg aria-hidden viewBox="0 0 6 12" fill="none" className={cn("h-3 w-1.5 shrink-0", className)} {...p}>
    <path d="M1.5 1.3L5.1 10.6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const MoveIcon = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M12 2v20" />
    <path d="m15 19-3 3-3-3" />
    <path d="m19 9 3 3-3 3" />
    <path d="M2 12h20" />
    <path d="m5 9-3 3 3 3" />
    <path d="m9 5 3-3 3 3" />
  </Stroke>
);

export const ResetLoginIcon = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
    <path d="M3 3v5h5" />
    <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
    <path d="M16 16h5v5" />
  </Stroke>
);

/** Onboarding's close: two 1.5px strokes on a 16 grid. */
export const OnboardingCloseIcon = ({ className, ...p }: IconProps) => (
  <svg aria-hidden viewBox="0 0 16 16" fill="currentColor" className={cn("size-4 shrink-0", className)} {...p}>
    <path d="M2 2L14 14M14 2L2 14" stroke="currentColor" strokeWidth="1.5" />
  </svg>
);

/** Filled check in a circle (heroicons' solid check-circle): a granted permission. */
export const GrantedIcon = ({ className, ...p }: IconProps) => (
  <svg aria-hidden viewBox="0 0 20 20" fill="currentColor" className={cn("size-5 shrink-0", className)} {...p}>
    <path
      fillRule="evenodd"
      clipRule="evenodd"
      d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
    />
  </svg>
);

export const MicrophoneIcon = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M12 19v3" />
    <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
    <rect x="9" y="2" width="6" height="13" rx="3" />
  </Stroke>
);

export const ScreenIcon = (p: IconProps) => (
  <Stroke {...p}>
    <rect width="18" height="12" x="3" y="4" rx="2" />
    <line x1="2" x2="22" y1="20" y2="20" />
  </Stroke>
);

/** The "W" in a ring at the top of onboarding. */
export const LogoMedallion = ({ className }: { className?: string }) => (
  <span
    aria-hidden
    className={cn(
      "flex size-12 shrink-0 items-center justify-center rounded-full border border-white/25 bg-white/10 text-lead font-bold text-foreground",
      className,
    )}
  >
    W
  </span>
);

export const LockIcon = (p: IconProps) => (
  <Stroke {...p}>
    <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
  </Stroke>
);

export const EyeIcon = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7z" />
    <circle cx="12" cy="12" r="3" />
  </Stroke>
);

export const CheckSquareIcon = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M9 11l3 3L22 4" />
    <path d="M22 12v7a2 2 0 01-2 2H4a2 2 0 01-2-2V5a2 2 0 012-2h11" />
  </Stroke>
);

/** Glasses under a hat, 14×14, filled: Stealth Mode in Settings. */
export const StealthIcon = ({ className, ...p }: IconProps) => (
  <svg aria-hidden viewBox="0 0 14 14" fill="none" className={cn("size-4 shrink-0", className)} {...p}>
    <path
      d="M9.785 7.41787C8.7 7.41787 7.79 8.19371 7.55667 9.22621C7.0025 8.98704 6.495 9.05121 6.11 9.22037C5.87083 8.18204 4.96083 7.41787 3.88167 7.41787C2.61583 7.41787 1.58333 8.46204 1.58333 9.75121C1.58333 11.0404 2.61583 12.0845 3.88167 12.0845C5.08333 12.0845 6.06333 11.1395 6.15667 9.93787C6.355 9.79787 6.87417 9.53537 7.51 9.94954C7.615 11.1454 8.58333 12.0845 9.785 12.0845C11.0508 12.0845 12.0833 11.0404 12.0833 9.75121C12.0833 8.46204 11.0508 7.41787 9.785 7.41787ZM3.88167 11.4195C2.97167 11.4195 2.2425 10.6729 2.2425 9.75121C2.2425 8.82954 2.9775 8.08287 3.88167 8.08287C4.79167 8.08287 5.52083 8.82954 5.52083 9.75121C5.52083 10.6729 4.79167 11.4195 3.88167 11.4195ZM9.785 11.4195C8.875 11.4195 8.14583 10.6729 8.14583 9.75121C8.14583 8.82954 8.875 8.08287 9.785 8.08287C10.695 8.08287 11.43 8.82954 11.43 9.75121C11.43 10.6729 10.6892 11.4195 9.785 11.4195ZM12.6667 5.95954H1V6.83454H12.6667V5.95954ZM8.8925 1.36871C8.76417 1.08287 8.4375 0.931207 8.12833 1.03037L6.83333 1.46204L5.5325 1.03037L5.50333 1.02454C5.19417 0.93704 4.8675 1.10037 4.75083 1.39787L3.33333 5.08454H10.3333L8.91 1.39787L8.8925 1.36871Z"
      fill="currentColor"
    />
  </svg>
);

// ---------- dashboard: whisper_web, lucide-react 0.294 ----------
// Copied from 0.294 so the comparison is honest: the catalog's own lucide 1.x has redrawn some.

export const WebSparkles = (p: IconProps) => (
  <Stroke {...p}>
    <path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z" />
    <path d="M5 3v4" />
    <path d="M19 17v4" />
    <path d="M3 5h4" />
    <path d="M17 19h4" />
  </Stroke>
);
export const WebCopy = (p: IconProps) => (
  <Stroke {...p}>
    <rect width="14" height="14" x="8" y="8" rx="2" ry="2" />
    <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />
  </Stroke>
);
export const WebCheck = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M20 6 9 17l-5-5" />
  </Stroke>
);
export const WebX = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M18 6 6 18" />
    <path d="m6 6 12 12" />
  </Stroke>
);
export const WebMic = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
    <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
    <line x1="12" x2="12" y1="19" y2="22" />
  </Stroke>
);
export const WebSettings = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
    <circle cx="12" cy="12" r="3" />
  </Stroke>
);
export const WebRefreshCw = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />
    <path d="M21 3v5h-5" />
    <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" />
    <path d="M8 16H3v5" />
  </Stroke>
);
export const WebChevronDown = ChevronDownIcon;
export const WebLoader = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M21 12a9 9 0 1 1-6.219-8.56" />
  </Stroke>
);
export const WebMessageSquare = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
  </Stroke>
);
export const WebSearch = (p: IconProps) => (
  <Stroke {...p}>
    <circle cx="11" cy="11" r="8" />
    <path d="m21 21-4.3-4.3" />
  </Stroke>
);
/** Whisper's mark on the dashboard: an open bracket and a dot. The only custom SVG in whisper_web. */
export const BrandMark = ({ className }: { className?: string }) => (
  <svg viewBox="8 3.51 30 40.98" fill="currentColor" aria-hidden className={cn("h-5 w-auto shrink-0", className)}>
    <path d="M17.99 44.49C11.69 39.56 8 32 8 24C8 16 11.69 8.44 17.99 3.51L22.61 9.42C18.12 12.93 15.5 18.31 15.5 24C15.5 29.69 18.12 35.07 22.61 38.58ZM38 24C38 27.87 34.87 31 31 31C27.13 31 24 27.87 24 24C24 20.13 27.13 17 31 17C34.87 17 38 20.13 38 24Z" />
  </svg>
);
