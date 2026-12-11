import { useEffectEvent, useState } from "react";
import {
  AiChoiceButton,
  AiChoicePanel,
  useAiPicker,
} from "@/renderer/shared/ai-picker";
import { creditLines, creditsText } from "@/renderer/shared/credits-text";
import { openBuyCredits } from "@/renderer/shared/external-links";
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

const SHORTCUT_NAMES = [
  { name: "Show / Hide", action: "toggleVisibility" },
  { name: "Ask Anything", action: "nextStep" },
] as const satisfies readonly { name: string; action: KeybindAction }[];

const NO_DISPLAYS: DisplayList = { currentDisplayId: null, displays: [] };

const CONTAINER =
  "relative z-1000 box-border flex w-60 max-h-[max(calc(var(--spacing)*75),100vh)] cursor-default flex-col overflow-y-auto rounded-lg border border-white-a40 bg-black-a80 p-3 font-sans text-foreground backdrop-blur-[12px] select-none " +
  "[&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-xs [&::-webkit-scrollbar-thumb]:bg-white-a20 [&::-webkit-scrollbar-thumb:hover]:bg-white-a30 [&::-webkit-scrollbar-track]:rounded-xs [&::-webkit-scrollbar-track]:bg-white-a5 " +
  "before:absolute before:inset-0 before:-z-10 before:size-full before:rounded-xl before:bg-black-a15 before:shadow-card before:blur-[10px] before:content-['']";

const BUTTON =
  "focus-ring flex cursor-pointer items-center justify-center rounded-sm border px-2.5 py-1.25 font-sans text-caption font-normal whitespace-nowrap text-foreground transition-all active:translate-y-px";
const BUTTON_PLAIN = `${BUTTON} border-border bg-white-a5 hover:border-white-a20 hover:bg-border`;
const BUTTON_PRIMARY = `${BUTTON} border-blue-500-a60 bg-blue-500-a50 font-semibold hover:border-blue-500-a75 hover:bg-blue-500-a65`;

const SHORTCUT_KEY =
  "box-content flex h-4 min-w-4 items-center justify-center rounded-sm bg-white-a5 px-2 py-0.5 text-label leading-none font-medium text-foreground transition-all hover:bg-border";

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
      <div className={CONTAINER}>
        <div className="flex items-center justify-center p-5 text-caption text-white-a70">
          <div className="mr-1.5 size-3 animate-spin rounded-circle border border-white-a20 border-t-white-a80" />
          <span>Loading…</span>
        </div>
      </div>
    );
  }

  return (
    <div
      className={CONTAINER}
      onMouseEnter={() => {
        window.api.settings.show();
        void loadDisplays();
      }}
      onMouseLeave={() => window.api.settings.hide()}
    >
      <div className="relative z-1 flex items-start justify-between border-b border-border pb-1.5">
        <div>
          <h1 className="m-0 mb-1 text-caption font-medium text-foreground">
            Whisper
          </h1>
          <div className="m-0 text-caption text-white-a70">
            {accountLabel({ account })}
          </div>
        </div>
      </div>

      {account.kind === "signed-in" && (
        <div className="flex flex-col gap-1 border-b border-border py-2">
          <div className="flex items-baseline justify-between text-caption">
            <span className="font-medium text-foreground">Credits</span>
            <span className="font-medium text-foreground tabular-nums">
              {credits === null
                ? "Not available"
                : creditsText(credits.balance)}
            </span>
          </div>
          {credits !== null &&
            creditLines({ credits }).map((line) => (
              <div
                key={line.label}
                className="flex items-baseline justify-between gap-2 text-label text-white-a70 tabular-nums"
              >
                <span>
                  {line.label}
                  {line.note !== null && (
                    <span className="text-white-a50"> · {line.note}</span>
                  )}
                </span>
                <span>{line.amount}</span>
              </div>
            ))}
          <button
            type="button"
            className={`${BUTTON_PRIMARY} mt-1 w-full`}
            onClick={openBuyCredits}
          >
            Buy Credits
          </button>
        </div>
      )}

      {account.kind === "signed-in" &&
        listenPicker.state.kind !== "loading" && (
          <div className="flex flex-col gap-1.5 border-b border-border py-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-caption font-medium text-foreground">
                Listen model
              </span>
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
        )}

      <div
        className={`flex items-center justify-between py-2 transition-all ${contentProtection ? "opacity-100" : "opacity-50"}`}
      >
        <div
          className={`mr-2 pt-0 opacity-100 transition-opacity duration-(--transition-duration-slow)`}
        >
          <svg
            className="size-4"
            viewBox="0 0 14 14"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              d="M9.785 7.41787C8.7 7.41787 7.79 8.19371 7.55667 9.22621C7.0025 8.98704 6.495 9.05121 6.11 9.22037C5.87083 8.18204 4.96083 7.41787 3.88167 7.41787C2.61583 7.41787 1.58333 8.46204 1.58333 9.75121C1.58333 11.0404 2.61583 12.0845 3.88167 12.0845C5.08333 12.0845 6.06333 11.1395 6.15667 9.93787C6.355 9.79787 6.87417 9.53537 7.51 9.94954C7.615 11.1454 8.58333 12.0845 9.785 12.0845C11.0508 12.0845 12.0833 11.0404 12.0833 9.75121C12.0833 8.46204 11.0508 7.41787 9.785 7.41787ZM3.88167 11.4195C2.97167 11.4195 2.2425 10.6729 2.2425 9.75121C2.2425 8.82954 2.9775 8.08287 3.88167 8.08287C4.79167 8.08287 5.52083 8.82954 5.52083 9.75121C5.52083 10.6729 4.79167 11.4195 3.88167 11.4195ZM9.785 11.4195C8.875 11.4195 8.14583 10.6729 8.14583 9.75121C8.14583 8.82954 8.875 8.08287 9.785 8.08287C10.695 8.08287 11.43 8.82954 11.43 9.75121C11.43 10.6729 10.6892 11.4195 9.785 11.4195ZM12.6667 5.95954H1V6.83454H12.6667V5.95954ZM8.8925 1.36871C8.76417 1.08287 8.4375 0.931207 8.12833 1.03037L6.83333 1.46204L5.5325 1.03037L5.50333 1.02454C5.19417 0.93704 4.8675 1.10037 4.75083 1.39787L3.33333 5.08454H10.3333L8.91 1.39787L8.8925 1.36871Z"
              fill="currentColor"
            />
          </svg>
        </div>
        <span className="flex-1 text-caption font-medium text-foreground">
          Stealth Mode
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={contentProtection}
          aria-label="Stealth Mode"
          className={`plain-button relative block h-4 w-8 shrink-0 cursor-pointer rounded-full transition-all duration-(--transition-duration-base) ${contentProtection ? "bg-blue-500" : "bg-white-a20"}`}
          onClick={toggleStealthMode}
        >
          <span
            className={`absolute top-0.5 left-0.5 size-3 rounded-circle bg-foreground shadow-control transition-transform duration-(--transition-duration-base) ${contentProtection ? "translate-x-4" : ""}`}
          />
        </button>
      </div>
      <ErrorReportsSwitch />

      <div className="relative z-1 flex flex-col gap-0.5 py-1">
        {SHORTCUT_NAMES.map(({ name, action }) => (
          <div
            key={action}
            className="flex items-center justify-between py-1 text-caption text-foreground"
          >
            <span className="font-light">{name}</span>
            <div className="flex items-center gap-0.75">
              {keyCaps({ actions: [action], isMac }).map((key) => (
                <span key={key} className={SHORTCUT_KEY}>
                  {key}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>

      {displayList.displays.length > 1 && (
        <div className="border-t border-border py-1.5">
          <div className="mb-1 flex items-center justify-between">
            <span className="text-caption font-medium text-foreground">
              Monitor display
            </span>
          </div>
          <div className="flex max-h-30 flex-col gap-0.5 overflow-y-auto">
            {displayList.displays.map((display) => {
              const selected = displayList.currentDisplayId === display.id;
              return (
                <button
                  type="button"
                  key={display.id}
                  aria-pressed={selected}
                  className={`plain-button flex cursor-pointer items-center text-left justify-between rounded-xs border px-1.5 py-1 text-label transition-all ${selected ? "border-system-blue-a60 bg-system-blue-a25 shadow-focus" : "border-white-a0 bg-white-a5 hover:border-border hover:bg-border"}`}
                  onClick={() => selectDisplay(display.id)}
                >
                  <span
                    className={`flex-1 truncate text-foreground ${selected ? "font-medium" : "font-light"}`}
                  >
                    {display.name}
                  </span>
                  {selected && (
                    <span className="ml-1.5 text-micro font-medium text-system-blue-a80">
                      Current
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="relative z-1 flex flex-1 flex-col gap-1 border-t border-border pt-1.5">
        <button
          className={`${BUTTON_PLAIN} w-full`}
          onClick={() =>
            void window.api.settings
              .openPersonalizePage()
              .catch(() => undefined)
          }
        >
          <span>Personalize / Meeting Notes</span>
        </button>

        <div className="flex gap-1">
          <button
            className={`${BUTTON_PLAIN} flex-1`}
            onClick={() =>
              void window.api.settings
                .moveWindowStep({ direction: "left" })
                .catch(() => undefined)
            }
          >
            <span>← Move</span>
          </button>
          <button
            className={`${BUTTON_PLAIN} flex-1`}
            onClick={() =>
              void window.api.settings
                .moveWindowStep({ direction: "right" })
                .catch(() => undefined)
            }
          >
            <span>Move →</span>
          </button>
        </div>

        <div className="flex gap-1">
          {account.kind === "signed-in" ? (
            <button
              className={`${BUTTON_PLAIN} flex-1 ${loggingOut ? "pointer-events-none opacity-70" : ""}`}
              onClick={logout}
            >
              <span>Logout</span>
              {loggingOut && (
                <div className="ml-2 flex animate-slide-in-right items-center gap-0.5">
                  {THINKING_DOT_DELAYS_S.map((delay) => (
                    <div
                      key={delay}
                      className="size-1 animate-thinking-pulse rounded-circle bg-muted-foreground"
                      style={{ animationDelay: `${delay}s` }}
                    />
                  ))}
                </div>
              )}
            </button>
          ) : (
            <button
              className={`${BUTTON_PLAIN} flex-1`}
              onClick={() =>
                void window.api.auth.startWebappAuth().catch(() => undefined)
              }
            >
              <span>Login</span>
            </button>
          )}
          <button
            className={`${BUTTON_PLAIN} flex-1`}
            onClick={() =>
              void window.api.app.quitApplication().catch(() => undefined)
            }
          >
            <span>Quit</span>
          </button>
        </div>

        <div className="flex gap-1">
          <button
            className={`${BUTTON_PLAIN} w-full`}
            onClick={() =>
              void window.api.settings
                .showPermissionOnboarding()
                .catch(() => undefined)
            }
          >
            <span>View Onboarding</span>
          </button>
        </div>

        <div className="flex gap-1">
          <button
            className={`${BUTTON_PLAIN} w-full`}
            onClick={() =>
              void window.api.settings.openDataFolder().catch(() => undefined)
            }
          >
            <span>Open Whisper Storage</span>
          </button>
        </div>

        {updateStatus === "ready" ? (
          <button
            className={`${BUTTON_PRIMARY} w-full`}
            onClick={installUpdate}
          >
            <span>Update &amp; Restart</span>
          </button>
        ) : (
          <div className="version-info m-0 mt-4 text-center text-caption text-white-a70">
            Version {appVersion || "Loading…"}
            {updateStatus === "failed" && (
              <span className="text-destructive"> · Update failed</span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

const THINKING_DOT_DELAYS_S = [-0.32, -0.16, 0];
