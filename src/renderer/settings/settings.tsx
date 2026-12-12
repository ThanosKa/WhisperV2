import { Badge } from "@whisper/ui/components/badge";
import { Button } from "@whisper/ui/components/button";
import { Kbd, KbdGroup } from "@whisper/ui/components/kbd";
import { Separator } from "@whisper/ui/components/separator";
import { StatusIcon } from "@whisper/ui/components/status";
import { Switch } from "@whisper/ui/components/switch";
import { useEffectEvent, useState, type SVGProps } from "react";
import {
  AiChoiceButton,
  AiChoicePanel,
  useAiPicker,
} from "@/renderer/shared/ai-picker";
import { BusyButton } from "@/renderer/shared/busy-button";
import { CreditsMeter } from "@/renderer/shared/credits-meter";
import { creditsUsage } from "@/renderer/shared/credits-usage";
import { openBuyCreditsPage } from "@/renderer/shared/external-links";
import { useCredits } from "@/renderer/shared/hooks/use-credits";
import { useIpcEvent } from "@/renderer/shared/hooks/use-ipc-event";
import { useMountEffect } from "@/renderer/shared/hooks/use-mount-effect";
import type { DisplayList } from "@/shared/ipc-types";
import { keyCaps, type KeybindAction } from "@/shared/keybinds";
import { ErrorReportsSwitch } from "./error-reports-switch";
import {
  accountLabel,
  accountOf,
  nextUpdateStatus,
  type Account,
  type UpdateEvent,
  type UpdateStatus,
} from "./settings-state";
import { TransparencySlider } from "./transparency-slider";

const SHORTCUT_NAMES = [
  { name: "Show / Hide", action: "toggleVisibility" },
  { name: "Ask Anything", action: "nextStep" },
] as const satisfies readonly { name: string; action: KeybindAction }[];

const NO_DISPLAYS: DisplayList = { currentDisplayId: null, displays: [] };

const CONTAINER =
  "flex max-h-[max(calc(var(--spacing)*75),100vh)] w-60 cursor-default flex-col overflow-y-auto rounded-2xl p-3 font-sans text-foreground select-none " +
  "[&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-border [&::-webkit-scrollbar-track]:bg-transparent";

function StealthIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg aria-hidden viewBox="0 0 14 14" fill="none" {...props}>
      <path
        d="M9.785 7.41787C8.7 7.41787 7.79 8.19371 7.55667 9.22621C7.0025 8.98704 6.495 9.05121 6.11 9.22037C5.87083 8.18204 4.96083 7.41787 3.88167 7.41787C2.61583 7.41787 1.58333 8.46204 1.58333 9.75121C1.58333 11.0404 2.61583 12.0845 3.88167 12.0845C5.08333 12.0845 6.06333 11.1395 6.15667 9.93787C6.355 9.79787 6.87417 9.53537 7.51 9.94954C7.615 11.1454 8.58333 12.0845 9.785 12.0845C11.0508 12.0845 12.0833 11.0404 12.0833 9.75121C12.0833 8.46204 11.0508 7.41787 9.785 7.41787ZM3.88167 11.4195C2.97167 11.4195 2.2425 10.6729 2.2425 9.75121C2.2425 8.82954 2.9775 8.08287 3.88167 8.08287C4.79167 8.08287 5.52083 8.82954 5.52083 9.75121C5.52083 10.6729 4.79167 11.4195 3.88167 11.4195ZM9.785 11.4195C8.875 11.4195 8.14583 10.6729 8.14583 9.75121C8.14583 8.82954 8.875 8.08287 9.785 8.08287C10.695 8.08287 11.43 8.82954 11.43 9.75121C11.43 10.6729 10.6892 11.4195 9.785 11.4195ZM12.6667 5.95954H1V6.83454H12.6667V5.95954ZM8.8925 1.36871C8.76417 1.08287 8.4375 0.931207 8.12833 1.03037L6.83333 1.46204L5.5325 1.03037L5.50333 1.02454C5.19417 0.93704 4.8675 1.10037 4.75083 1.39787L3.33333 5.08454H10.3333L8.91 1.39787L8.8925 1.36871Z"
        fill="currentColor"
      />
    </svg>
  );
}

const isMac = navigator.userAgent.includes("Mac");

export function Settings() {
  const [loading, setLoading] = useState(true);
  const [account, setAccount] = useState<Account>({ kind: "signed-out" });
  const [contentProtection, setContentProtection] = useState(true);
  const [displayList, setDisplayList] = useState<DisplayList>(NO_DISPLAYS);
  const [loggingOut, setLoggingOut] = useState(false);
  const [updateStatus, setUpdateStatus] = useState<UpdateStatus>("idle");
  const [appVersion, setAppVersion] = useState<string | null>(null);
  const credits = useCredits();
  const listenPicker = useAiPicker({ use: "listen" });
  const [listenPickerOpen, setListenPickerOpen] = useState(false);

  const loadDisplays = () =>
    window.api.settings
      .getDisplays()
      .then((result) => {
        if (Array.isArray(result.displays)) setDisplayList(result);
      })
      .catch((error: unknown) =>
        console.warn("[Settings] Failed to load the displays:", error),
      );

  const loadData = () =>
    Promise.all([
      window.api.auth.getCurrentUser(),
      window.api.settings.getContentProtectionStatus(),
    ])
      .then(async ([userState, protection]) => {
        if (userState.isLoggedIn) setAccount(accountOf({ userState }));
        setContentProtection(protection);
        await loadDisplays();
      })
      .catch((error: unknown) =>
        console.warn("[Settings] Failed to load the settings:", error),
      )
      .finally(() => setLoading(false));

  useIpcEvent({
    channel: "auth:user-state-changed",
    listener: (userState) => {
      setAccount(accountOf({ userState }));
      setLoggingOut(false);
      setLoading(true);
      void loadData();
    },
  });
  const onUpdateEvent = (event: UpdateEvent) => () =>
    setUpdateStatus((current) => nextUpdateStatus({ current, event }));
  useIpcEvent({
    channel: "app:update-available",
    listener: onUpdateEvent("app:update-available"),
  });
  useIpcEvent({
    channel: "app:update-downloaded",
    listener: onUpdateEvent("app:update-downloaded"),
  });
  useIpcEvent({
    channel: "app:update-not-available",
    listener: onUpdateEvent("app:update-not-available"),
  });
  useIpcEvent({
    channel: "app:update-error",
    listener: onUpdateEvent("app:update-error"),
  });

  const loadOnMount = useEffectEvent(() => {
    void loadData();
    void loadDisplays();
    window.api.settings
      .getAppVersion()
      .then((version) => setAppVersion(version))
      .catch(() => setAppVersion("Unknown"));
    window.api.settings.checkForUpdates().catch(() => undefined);
  });

  useMountEffect(() => loadOnMount());

  const toggleStealthMode = () => {
    window.api.settings
      .toggleContentProtection()
      .then(setContentProtection)
      .catch(() => undefined);
  };

  const selectDisplay = (displayId: number) => {
    window.api.settings
      .moveToDisplay({ displayId })
      .then((result) => {
        if (result.success)
          setDisplayList((current) => ({
            ...current,
            currentDisplayId: displayId,
          }));
      })
      .catch(() => undefined);
  };

  const logout = () => {
    setLoggingOut(true);
    window.api.settings
      .signOut()
      .catch(() => undefined)
      .finally(() => setLoggingOut(false));
  };

  const installUpdate = () => {
    window.api.settings
      .installUpdate()
      .catch(() => alert("Failed to install update. Please try again."));
  };

  if (loading) {
    return (
      <div data-glass="solid" className={CONTAINER}>
        <div className="flex items-center justify-center gap-2 p-5 text-caption text-muted-foreground">
          <StatusIcon status="running" className="size-3" />
          <span>Loading…</span>
        </div>
      </div>
    );
  }

  return (
    <div
      data-glass="solid"
      className={CONTAINER}
      onMouseEnter={() => {
        window.api.settings.show();
        void loadDisplays();
      }}
      onMouseLeave={() => window.api.settings.hide()}
    >
      <div className="flex flex-col gap-1 pb-1.5">
        <h1 className="text-caption font-medium">Whisper</h1>
        <p className="truncate text-caption text-muted-foreground">
          {accountLabel({ account })}
        </p>
      </div>
      <Separator />

      {account.kind === "signed-in" && (
        <>
          <div className="flex flex-col gap-1 py-2">
            <CreditsMeter
              usage={creditsUsage({ plan: account.plan, credits })}
            />
            <BusyButton
              size="sm"
              variant="primary"
              className="mt-1 w-full"
              action={openBuyCreditsPage}
            >
              Buy Credits
            </BusyButton>
          </div>
          <Separator />
        </>
      )}

      {account.kind === "signed-in" &&
        listenPicker.state.kind !== "loading" && (
          <>
            <div className="flex flex-col gap-1.5 py-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-caption font-medium">Listen model</span>
                <AiChoiceButton
                  picker={listenPicker}
                  use="listen"
                  open={listenPickerOpen}
                  locked={false}
                  onToggle={() => setListenPickerOpen((open) => !open)}
                />
              </div>
              {(listenPickerOpen || listenPicker.state.kind === "failed") && (
                <AiChoicePanel picker={listenPicker} use="listen" columns={1} />
              )}
            </div>
            <Separator />
          </>
        )}

      <div
        className={`flex items-center gap-2 py-2 transition-opacity ${contentProtection ? "" : "opacity-50"}`}
      >
        <StealthIcon className="size-4 shrink-0" />
        <span className="flex-1 text-caption font-medium">Stealth Mode</span>
        <Switch
          aria-label="Stealth Mode"
          checked={contentProtection}
          onCheckedChange={toggleStealthMode}
        />
      </div>
      <ErrorReportsSwitch />
      <TransparencySlider />

      <dl className="flex flex-col gap-0.5 py-1">
        {SHORTCUT_NAMES.map(({ name, action }) => (
          <div
            key={action}
            className="flex items-center justify-between py-1 text-caption"
          >
            <dt className="font-light">{name}</dt>
            <dd>
              <KbdGroup>
                {keyCaps({ actions: [action], isMac }).map((key) => (
                  <Kbd key={key}>{key}</Kbd>
                ))}
              </KbdGroup>
            </dd>
          </div>
        ))}
      </dl>

      {displayList.displays.length > 1 && (
        <>
          <Separator />
          <div className="flex flex-col gap-1 py-1.5">
            <span className="text-caption font-medium">Monitor display</span>
            <div className="flex max-h-30 flex-col gap-0.5 overflow-y-auto">
              {displayList.displays.map((display) => {
                const selected = displayList.currentDisplayId === display.id;
                return (
                  <Button
                    key={display.id}
                    size="sm"
                    variant={selected ? "secondary" : "item"}
                    aria-pressed={selected}
                    className="w-full shrink-0 justify-between text-caption"
                    onClick={() => selectDisplay(display.id)}
                  >
                    <span
                      className={`truncate ${selected ? "font-medium" : "font-light"}`}
                    >
                      {display.name}
                    </span>
                    {selected && <Badge variant="blue">Current</Badge>}
                  </Button>
                );
              })}
            </div>
          </div>
        </>
      )}

      <Separator />
      <div className="flex flex-col gap-1 pt-1.5">
        <Button
          size="sm"
          variant="secondary"
          className="w-full"
          onClick={() =>
            void window.api.settings
              .openPersonalizePage()
              .catch(() => undefined)
          }
        >
          Personalize / Meeting Notes
        </Button>
        <div className="flex gap-1">
          <Button
            size="sm"
            variant="secondary"
            className="flex-1"
            onClick={() =>
              void window.api.settings
                .moveWindowStep({ direction: "left" })
                .catch(() => undefined)
            }
          >
            ← Move
          </Button>
          <Button
            size="sm"
            variant="secondary"
            className="flex-1"
            onClick={() =>
              void window.api.settings
                .moveWindowStep({ direction: "right" })
                .catch(() => undefined)
            }
          >
            Move →
          </Button>
        </div>
        <div className="flex gap-1">
          {account.kind === "signed-in" ? (
            <Button
              size="sm"
              variant="secondary"
              className={`flex-1 ${loggingOut ? "pointer-events-none opacity-70" : ""}`}
              onClick={logout}
            >
              Logout
              {loggingOut && (
                <span aria-hidden className="ml-1 flex items-center gap-0.5">
                  {THINKING_DOT_DELAYS_S.map((delay) => (
                    <span
                      key={delay}
                      className="size-1 animate-thinking-pulse rounded-full bg-muted-foreground"
                      style={{ animationDelay: `${delay}s` }}
                    />
                  ))}
                </span>
              )}
            </Button>
          ) : (
            <Button
              size="sm"
              variant="secondary"
              className="flex-1"
              onClick={() =>
                void window.api.auth.startWebappAuth().catch(() => undefined)
              }
            >
              Login
            </Button>
          )}
          <Button
            size="sm"
            variant="secondary"
            className="flex-1"
            onClick={() =>
              void window.api.app.quitApplication().catch(() => undefined)
            }
          >
            Quit
          </Button>
        </div>
        <Button
          size="sm"
          variant="secondary"
          className="w-full"
          onClick={() =>
            void window.api.settings
              .showPermissionOnboarding()
              .catch(() => undefined)
          }
        >
          View Onboarding
        </Button>
        <Button
          size="sm"
          variant="secondary"
          className="w-full"
          onClick={() =>
            void window.api.settings.openDataFolder().catch(() => undefined)
          }
        >
          Open Whisper Storage
        </Button>
        {updateStatus === "ready" ? (
          <Button
            size="sm"
            variant="primary"
            className="w-full"
            onClick={installUpdate}
          >
            Update &amp; Restart
          </Button>
        ) : (
          <p className="version-info mt-4 text-center text-caption text-muted-foreground tabular-nums">
            Version {appVersion || "Loading…"}
            {updateStatus === "failed" && (
              <span className="text-destructive"> · Update failed</span>
            )}
          </p>
        )}
      </div>
    </div>
  );
}

const THINKING_DOT_DELAYS_S = [-0.32, -0.16, 0];
