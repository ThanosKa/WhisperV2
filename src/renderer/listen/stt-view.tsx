import { useState, type RefObject } from "react";
import { ResetAfter } from "@/renderer/shared/reset-after";
import type { ListeningQuota } from "@/shared/plan";
import {
  quotaNoticeText,
  speakerSide,
  type SttMessage,
} from "./transcript-state";

const CONTAINER =
  "relative z-1 box-border flex max-h-112.5 min-h-50 flex-col gap-2 overflow-y-auto px-3 pt-3 pb-4 listen-scrollbar";

const EMPTY_STATE =
  "flex h-25 items-center justify-center text-caption text-muted-foreground";

const BUBBLE =
  "group relative mb-1 box-border max-w-[80%] cursor-text rounded-xl py-2 pr-9 pl-3 text-small leading-[1.5] [word-break:break-word] break-words transition-[background-color] select-text";

const BUBBLE_SIDE = {
  them: "mr-auto self-start rounded-bl-sm bg-border text-white-a90 hover:bg-white-a15",
  me: "ml-auto self-end rounded-br-sm bg-system-blue-a80 text-foreground hover:bg-system-blue-a90",
} as const;

const ICON =
  "pointer-events-none size-3 text-white-a90 transition-[opacity,scale] duration-(--transition-duration-base) ease-css";

const COPIED_FOR_MS = 2000;

function MessageCopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);

  const copy = (event: React.MouseEvent) => {
    event.stopPropagation();
    event.preventDefault();
    void navigator.clipboard.writeText(text).then(
      () => setCopied(true),
      () => undefined,
    );
  };

  return (
    <>
      {copied && (
        <ResetAfter ms={COPIED_FOR_MS} onElapsed={() => setCopied(false)} />
      )}
      <button
        type="button"
        title="Copy message"
        aria-label="Copy message"
        className="pointer-events-none absolute top-2 right-2 z-10 flex h-6 w-6 cursor-pointer! items-center justify-center rounded-sm border border-white-a30 bg-black-a80 p-1 font-helvetica-system opacity-0 transition-[opacity,background-color] duration-(--transition-duration-base) ease-css select-none group-hover:pointer-events-auto group-hover:opacity-100 hover:bg-black-a90"
        onClick={copy}
      >
        <svg
          className={`${ICON} ${copied ? "scale-50 opacity-0" : ""}`}
          width="12"
          height="12"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
          <path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" />
        </svg>
        <svg
          className={`${ICON} absolute ${copied ? "scale-100 opacity-100" : "scale-50 opacity-0"}`}
          width="12"
          height="12"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
        >
          <path d="M20 6L9 17l-5-5" />
        </svg>
      </button>
    </>
  );
}

function QuotaNotice({
  resetAt,
  plansUrl,
}: {
  resetAt: string | null;
  plansUrl: string | null;
}) {
  return (
    <div className="flex min-h-37.5 flex-col items-center justify-center px-5 py-6 text-center">
      <div className="mb-2 text-body font-semibold text-red-400">
        Daily audio limit reached
      </div>
      <div className="mb-3 text-caption text-muted-foreground">
        {quotaNoticeText({ resetAt })}
      </div>
      {plansUrl !== null && (
        <div className="text-caption text-muted-foreground">
          <button
            type="button"
            className="plain-button inline cursor-pointer text-blue-4dabf7 underline transition-[color] hover:text-blue-74c0fc"
            onClick={(event) => {
              event.preventDefault();
              void window.api.common
                .openExternal(plansUrl)
                .catch(() => undefined);
            }}
          >
            See plans
          </button>{" "}
          for more listening time.
        </div>
      )}
    </div>
  );
}

export function SttView({
  messages,
  quota,
  plansUrl,
  containerRef,
}: {
  messages: SttMessage[];
  quota: ListeningQuota;
  plansUrl: string | null;
  containerRef: RefObject<HTMLDivElement | null>;
}) {
  return (
    <div ref={containerRef} className={CONTAINER}>
      {quota.kind === "exceeded" ? (
        <QuotaNotice resetAt={quota.resetAt} plansUrl={plansUrl} />
      ) : messages.length === 0 ? (
        <div className={EMPTY_STATE}>Waiting for speech</div>
      ) : (
        messages.map((message) => (
          <div
            key={message.id}
            className={`${BUBBLE} ${BUBBLE_SIDE[speakerSide({ speaker: message.speaker })]}`}
          >
            {message.text}
            <MessageCopyButton text={message.text} />
          </div>
        ))
      )}
    </div>
  );
}
