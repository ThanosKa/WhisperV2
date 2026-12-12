import type { AskHeader as AskHeaderState } from "./ask-state";
import { truncatedQuestion } from "./ask-text";
import {
  BrainIcon,
  CheckIcon,
  CloseIcon,
  CopyIcon,
  SparklesIcon,
} from "./ask-icons";

const COPY_BUTTON =
  "relative flex h-6 min-w-6 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-xs border border-white-a15 bg-white-a5 p-1 text-gray-180-a80 transition-[background-color] hover:bg-old-border";

const COPY_ICON =
  "pointer-events-none absolute top-1/2 left-1/2 -translate-1/2 transition-[opacity,scale] duration-(--transition-duration-old-base) ease-css-in-out";

const NEW_CHAT_BUTTON =
  "focus-ring flex h-6 shrink-0 cursor-pointer items-center rounded-xs border border-white-a15 bg-white-a5 px-2 font-sans text-old-caption font-medium whitespace-nowrap text-white-a90 transition-[background-color] duration-(--transition-duration-old-fast) ease-css hover:bg-old-border";

const CLOSE_BUTTON =
  "flex size-5 cursor-pointer items-center justify-center rounded-old-2xl border-none bg-white-a5 p-1 text-old-foreground outline -outline-offset-1 outline-white-a30 backdrop-blur-[0.5px] hover:bg-old-border hover:text-old-foreground";

const ICON = "size-4 stroke-white-a90";

const DOT =
  "size-1.5 motion-safe:animate-ask-dot-bounce rounded-circle bg-old-foreground";

export function ThinkingDots({ className = "" }: { className?: string }) {
  return (
    <div className={`inline-flex items-center gap-1 ${className}`}>
      <div className={`${DOT} [animation-delay:-0.32s]`} />
      <div className={`${DOT} [animation-delay:-0.16s]`} />
      <div className={`${DOT} [animation-delay:0s]`} />
    </div>
  );
}

export function AskHeader({
  visible,
  header,
  question,
  copied,
  onCopy,
  onNewChat,
  onClose,
}: {
  visible: boolean;
  header: AskHeaderState;
  question: string;
  copied: boolean;
  onCopy: () => void;
  onNewChat: () => void;
  onClose: () => void;
}) {
  return (
    <div
      className={`response-header box-border h-10 shrink-0 items-center justify-between rounded-t-old-md border-b border-white-a15 bg-transparent px-4 py-3 ${visible ? "flex" : "hidden"}`}
    >
      <div className="flex shrink-0 items-center gap-2">
        <div className="flex w-5 shrink-0 items-center justify-center">
          {header.icon === "brain" ? (
            <BrainIcon className={ICON} />
          ) : (
            <SparklesIcon className={ICON} />
          )}
        </div>
        <span
          className={`relative overflow-hidden text-reading font-medium whitespace-nowrap text-white-a90 transition-all duration-(--transition-duration-old-slow) ease-css-in-out ${header.pulsing ? "motion-safe:animate-ask-text-pulse" : ""}`}
        >
          {header.label}
        </span>
        {header.dots && <ThinkingDots className="ml-2" />}
      </div>
      <div className="flex flex-1 items-center justify-end gap-2">
        {question !== "" && (
          <span className="mr-2 max-w-75 overflow-hidden rounded-old-sm border border-white-a15 bg-white-a5 px-2 py-1 text-old-small text-ellipsis whitespace-nowrap text-old-foreground transition-[background-color] hover:bg-old-border">
            {truncatedQuestion({ question })}
          </span>
        )}
        <div className="flex shrink-0 items-center gap-2">
          <button type="button" className={NEW_CHAT_BUTTON} onClick={onNewChat}>
            New chat
          </button>
          <button
            type="button"
            className={COPY_BUTTON}
            aria-label="Copy the conversation"
            onClick={onCopy}
          >
            <CopyIcon
              className={`${COPY_ICON} ${copied ? "scale-50 opacity-0" : ""}`}
              width={14}
              height={14}
            />
            <CheckIcon
              className={`${COPY_ICON} ${copied ? "scale-100 opacity-100" : "scale-50 opacity-0"}`}
              width={16}
              height={16}
            />
          </button>
          <button
            type="button"
            className={CLOSE_BUTTON}
            aria-label="Close"
            onClick={onClose}
          >
            <CloseIcon />
          </button>
        </div>
      </div>
    </div>
  );
}
