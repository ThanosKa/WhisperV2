import type { ReactNode, SVGProps } from "react";
import { cn } from "@whisper/ui/lib/cn";

type IconProps = Omit<SVGProps<SVGSVGElement>, "children">;

function Stroke({
  children,
  className,
  ...props
}: IconProps & { children: ReactNode }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn("size-4 shrink-0", className)}
      {...props}
    >
      {children}
    </svg>
  );
}

export const PauseIcon = (props: IconProps) => (
  <Stroke {...props}>
    <rect x="14" y="3" width="5" height="18" rx="1" />
    <rect x="5" y="3" width="5" height="18" rx="1" />
  </Stroke>
);

export const PlayIcon = (props: IconProps) => (
  <Stroke {...props}>
    <path d="M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z" />
  </Stroke>
);

const SOUND_BARS = [
  "M2 10v3",
  "M6 6v11",
  "M10 3v18",
  "M14 8v7",
  "M18 5v13",
  "M22 10v3",
];

export const SoundBarsIcon = ({
  animated = false,
  ...props
}: IconProps & { animated?: boolean }) => (
  <Stroke {...props}>
    {SOUND_BARS.map((d, index) => (
      <path
        key={d}
        d={d}
        className={
          animated ? "origin-center motion-safe:animate-audio-wave" : undefined
        }
        style={
          animated ? { animationDelay: `${-0.2 * (index + 1)}s` } : undefined
        }
      />
    ))}
  </Stroke>
);

export const StopSquareIcon = ({ className, ...props }: IconProps) => (
  <svg
    aria-hidden
    viewBox="0 0 9 9"
    fill="none"
    className={cn("h-2.75 w-3 shrink-0", className)}
    {...props}
  >
    <rect width="9" height="9" rx="1" fill="currentColor" />
  </svg>
);

export const ChevronUpIcon = (props: IconProps) => (
  <Stroke {...props}>
    <path d="m18 15-6-6-6 6" />
  </Stroke>
);

export const ChevronDownIcon = (props: IconProps) => (
  <Stroke {...props}>
    <path d="m6 9 6 6 6-6" />
  </Stroke>
);

export const SettingsDotsIcon = ({ className, ...props }: IconProps) => (
  <svg
    aria-hidden
    viewBox="0 0 16 17"
    fill="none"
    className={cn("size-4 shrink-0", className)}
    {...props}
  >
    <path
      d="M8.0013 3.16406C7.82449 3.16406 7.65492 3.2343 7.5299 3.35932C7.40487 3.48435 7.33464 3.65392 7.33464 3.83073C7.33464 4.00754 7.40487 4.17711 7.5299 4.30213C7.65492 4.42716 7.82449 4.4974 8.0013 4.4974C8.17811 4.4974 8.34768 4.42716 8.47271 4.30213C8.59773 4.17711 8.66797 4.00754 8.66797 3.83073C8.66797 3.65392 8.59773 3.48435 8.47271 3.35932C8.34768 3.2343 8.17811 3.16406 8.0013 3.16406ZM8.0013 7.83073C7.82449 7.83073 7.65492 7.90097 7.5299 8.02599C7.40487 8.15102 7.33464 8.32058 7.33464 8.4974C7.33464 8.67421 7.40487 8.84378 7.5299 8.9688C7.65492 9.09382 7.82449 9.16406 8.0013 9.16406C8.17811 9.16406 8.34768 9.09382 8.47271 8.9688C8.59773 8.84378 8.66797 8.67421 8.66797 8.4974C8.66797 8.32058 8.59773 8.15102 8.47271 8.02599C8.34768 7.90097 8.17811 7.83073 8.0013 7.83073ZM8.0013 12.4974C7.82449 12.4974 7.65492 12.5676 7.5299 12.6927C7.40487 12.8177 7.33464 12.9873 7.33464 13.1641C7.33464 13.3409 7.40487 13.5104 7.5299 13.6355C7.65492 13.7605 7.82449 13.8307 8.0013 13.8307C8.17811 13.8307 8.34768 13.7605 8.47271 13.6355C8.59773 13.5104 8.66797 13.3409 8.66797 13.1641C8.66797 12.9873 8.59773 12.8177 8.47271 12.6927C8.34768 12.5676 8.17811 12.4974 8.0013 12.4974Z"
      fill="currentColor"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const BackslashIcon = ({ className, ...props }: IconProps) => (
  <svg
    aria-hidden
    viewBox="0 0 6 12"
    fill="none"
    className={cn("h-3 w-1.5 shrink-0", className)}
    {...props}
  >
    <path
      d="M1.5 1.3L5.1 10.6"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const MoveIcon = (props: IconProps) => (
  <Stroke {...props}>
    <path d="M12 2v20" />
    <path d="m15 19-3 3-3-3" />
    <path d="m19 9 3 3-3 3" />
    <path d="M2 12h20" />
    <path d="m5 9-3 3 3 3" />
    <path d="m9 5 3-3 3 3" />
  </Stroke>
);

export const ResetLoginIcon = (props: IconProps) => (
  <Stroke {...props}>
    <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
    <path d="M3 3v5h5" />
    <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
    <path d="M16 16h5v5" />
  </Stroke>
);

export const CloseIcon = ({ className, ...props }: IconProps) => (
  <svg
    aria-hidden
    viewBox="0 0 16 16"
    fill="currentColor"
    className={cn("size-4 shrink-0", className)}
    {...props}
  >
    <path d="M2 2L14 14M14 2L2 14" stroke="currentColor" strokeWidth="1.5" />
  </svg>
);

export const MicrophoneIcon = (props: IconProps) => (
  <Stroke {...props}>
    <path d="M12 19v3" />
    <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
    <rect x="9" y="2" width="6" height="13" rx="3" />
  </Stroke>
);

export const ScreenIcon = (props: IconProps) => (
  <Stroke {...props}>
    <rect width="18" height="12" x="3" y="4" rx="2" ry="2" />
    <line x1="2" x2="22" y1="20" y2="20" />
  </Stroke>
);

export const WhisperLogo = ({ className, ...props }: IconProps) => (
  <svg
    aria-hidden
    viewBox="8 3.51 30 40.98"
    fill="currentColor"
    className={cn("h-5 w-auto shrink-0", className)}
    {...props}
  >
    <path d="M17.99 44.49C11.69 39.56 8 32 8 24C8 16 11.69 8.44 17.99 3.51L22.61 9.42C18.12 12.93 15.5 18.31 15.5 24C15.5 29.69 18.12 35.07 22.61 38.58ZM38 24C38 27.87 34.87 31 31 31C27.13 31 24 27.87 24 24C24 20.13 27.13 17 31 17C34.87 17 38 20.13 38 24Z" />
  </svg>
);
