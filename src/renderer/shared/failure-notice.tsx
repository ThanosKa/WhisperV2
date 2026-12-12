import {
  FAILURE_ACTION_LABELS,
  type FailureAction,
  type FailureNotice,
} from "@/renderer/shared/agent-failure";
import { openBuyCredits, openPricing } from "@/renderer/shared/external-links";

const ACTION =
  "plain-button focus-ring shrink-0 cursor-pointer rounded-old-sm border border-blue-500-a60 bg-blue-500-a50 px-2.5 py-1 font-sans text-old-caption font-semibold whitespace-nowrap text-old-foreground transition-[background-color] duration-(--transition-duration-old-fast) ease-css hover:bg-blue-500-a65";

export function FailureNoticeView({
  notice,
  onNewChat,
  className = "",
}: {
  notice: FailureNotice;
  onNewChat?: () => void;
  className?: string;
}) {
  const run: Record<FailureAction, (() => void) | undefined> = {
    buy_credits: openBuyCredits,
    upgrade: openPricing,
    new_chat: onNewChat,
    sign_in: () =>
      void window.api.auth.startWebappAuth().catch(() => undefined),
  };
  const action = notice.action === null ? undefined : run[notice.action];
  return (
    <div
      role="alert"
      className={`flex items-center gap-3 rounded-old-md border border-old-border bg-white-a5 px-3 py-2 ${className}`}
    >
      <span className="min-w-0 flex-1 font-sans text-old-small text-white-a90">
        {notice.text}
      </span>
      {notice.action !== null && action !== undefined && (
        <button type="button" className={ACTION} onClick={action}>
          {FAILURE_ACTION_LABELS[notice.action]}
        </button>
      )}
    </div>
  );
}
