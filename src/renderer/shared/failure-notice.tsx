import { Alert, AlertDescription } from "@whisper/ui/components/alert";
import { Button } from "@whisper/ui/components/button";
import { cn } from "@whisper/ui/lib/cn";
import {
  FAILURE_ACTION_LABELS,
  type FailureAction,
  type FailureNotice,
} from "@/renderer/shared/agent-failure";
import { openBuyCredits, openPricing } from "@/renderer/shared/external-links";

export function FailureNoticeView({
  notice,
  onNewChat,
  onRetry,
  className,
}: {
  notice: FailureNotice;
  onNewChat?: () => void;
  onRetry?: (() => void) | undefined;
  className?: string;
}) {
  const run: Record<FailureAction, (() => void) | undefined> = {
    buy_credits: openBuyCredits,
    upgrade: openPricing,
    new_chat: onNewChat,
    retry: onRetry,
    sign_in: () =>
      void window.api.auth.startWebappAuth().catch(() => undefined),
  };
  const action = notice.action === null ? undefined : run[notice.action];
  return (
    <Alert
      role="alert"
      icon={null}
      className={cn(
        "box-border px-3 py-2 motion-safe:animate-reveal-fade",
        className,
      )}
    >
      <div className="flex items-center gap-3">
        <AlertDescription className="flex-1 text-small first:text-small">
          {notice.text}
        </AlertDescription>
        {notice.action !== null && action !== undefined && (
          <Button size="sm" className="shrink-0 font-sans" onClick={action}>
            {FAILURE_ACTION_LABELS[notice.action]}
          </Button>
        )}
      </div>
    </Alert>
  );
}
