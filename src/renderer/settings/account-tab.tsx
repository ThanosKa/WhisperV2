import { Avatar, AvatarFallback } from "@whisper/ui/components/avatar";
import { Button } from "@whisper/ui/components/button";
import { Separator } from "@whisper/ui/components/separator";
import { ChevronRight, ExternalLink } from "lucide-react";
import { Fragment, type ReactNode } from "react";
import { WhisperLogo } from "@/renderer/shared/whisper-logo";
import {
  accountInitial,
  accountSummary,
  type Account,
  type UpdateStatus,
} from "./settings-state";

export function AccountTab({
  account,
  loggingOut,
  onLogout,
  appVersion,
  updateStatus,
  onRetryUpdate,
}: {
  account: Account | null;
  loggingOut: boolean;
  onLogout: () => void;
  appVersion: string | null;
  updateStatus: UpdateStatus;
  onRetryUpdate: () => void;
}) {
  return (
    <>
      <div className="flex min-h-12 items-center justify-between gap-4 py-1.5">
        {account && (
          <>
            <div className="flex min-w-0 items-center gap-2.5">
              <AccountAvatar account={account} />
              <AccountName account={account} />
            </div>
            {account.kind === "signed-in" ? (
              <Button
                size="sm"
                variant="secondary"
                className="shrink-0"
                disabled={loggingOut}
                onClick={onLogout}
              >
                {loggingOut ? "Logging Out…" : "Log Out"}
              </Button>
            ) : (
              <Button
                size="sm"
                variant="secondary"
                className="shrink-0"
                onClick={() =>
                  void window.api.auth.startWebappAuth().catch(() => undefined)
                }
              >
                Log In
              </Button>
            )}
          </>
        )}
      </div>
      <Separator className="my-2" />

      <div className="flex flex-col">
        <LinkRow
          icon={<ExternalLink aria-hidden />}
          onOpen={() => window.api.settings.openPersonalizePage()}
        >
          Personalize / Meeting Notes
        </LinkRow>
        <LinkRow
          icon={<ChevronRight aria-hidden />}
          onOpen={() => window.api.settings.showPermissionOnboarding()}
        >
          View Onboarding
        </LinkRow>
        <LinkRow
          icon={<ChevronRight aria-hidden />}
          onOpen={() => window.api.settings.openDataFolder()}
        >
          Open Whisper Storage
        </LinkRow>
      </div>

      <div className="mt-auto flex flex-col pt-4">
        <output className="flex items-center justify-between gap-4 text-caption not-empty:pb-2">
          {updateStatus === "failed" && (
            <>
              <span className="text-destructive">
                Couldn’t update Whisper. Check your connection.
              </span>
              <Button
                size="sm"
                variant="secondary"
                className="shrink-0"
                onClick={onRetryUpdate}
              >
                Try Again
              </Button>
            </>
          )}
        </output>
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-muted-foreground">
            <WhisperLogo className="h-4" />
            <span className="version-info text-caption tabular-nums">
              {appVersion && `Version ${appVersion}`}
            </span>
          </div>
          <Button
            size="sm"
            variant="secondary"
            className="shrink-0"
            onClick={() =>
              void window.api.app.quitApplication().catch(() => undefined)
            }
          >
            Quit Whisper
          </Button>
        </div>
      </div>
    </>
  );
}

function AccountAvatar({ account }: { account: Account }) {
  const initial = accountInitial({ account });
  return (
    initial && (
      <Avatar aria-hidden className="bg-accent">
        <AvatarFallback>{initial}</AvatarFallback>
      </Avatar>
    )
  );
}

function AccountName({ account }: { account: Account }) {
  const { title, detail } = accountSummary({ account });
  return (
    <div className="min-w-0">
      <p className="text-body font-medium wrap-anywhere">
        {title.split(/(?<=@)/).map((part, index) => (
          <Fragment key={part}>
            {index > 0 && <wbr />}
            {part}
          </Fragment>
        ))}
      </p>
      {detail && <p className="text-caption text-muted-foreground">{detail}</p>}
    </div>
  );
}

function LinkRow({
  icon,
  onOpen,
  children,
}: {
  icon: ReactNode;
  onOpen: () => Promise<unknown>;
  children: string;
}) {
  return (
    <Button
      variant="item"
      className="-mx-2.25 h-8 justify-between px-2 font-medium [&_svg]:text-muted-foreground"
      onClick={() => void onOpen().catch(() => undefined)}
    >
      {children}
      {icon}
    </Button>
  );
}
