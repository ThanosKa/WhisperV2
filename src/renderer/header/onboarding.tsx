import { useRef, useState, type ReactNode } from "react";
import { Button } from "@whisper/ui/components/button";
import { Card } from "@whisper/ui/components/card";
import { Kbd, KbdGroup } from "@whisper/ui/components/kbd";
import { StatusIcon } from "@whisper/ui/components/status";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@whisper/ui/components/tooltip";
import { cn } from "@whisper/ui/lib/cn";
import { WhisperLogo } from "@/renderer/shared/whisper-logo";
import { useMountEffect } from "@/renderer/shared/hooks/use-mount-effect";
import { keyCaps, type KeybindAction } from "@/shared/keybinds";
import { CloseIcon, MicrophoneIcon, ScreenIcon } from "./header-icons";
import { HEADER_WINDOW_SIZES } from "./header-state";
import {
  allGranted,
  permissionRowState,
  permissionRowView,
  primaryButton,
  type Grants,
  type PermissionMark,
  type PermissionName,
  type PermissionRowAction,
  type PermissionRowState,
  type PermissionStep,
} from "./permission-state";

const COMMANDS = [
  {
    title: "Show / Hide",
    description: "Toggle Whisper visibility",
    actions: ["toggleVisibility"],
  },
  {
    title: "Ask Anything",
    description: "Open the AI assistant",
    actions: ["nextStep"],
  },
  {
    title: "Move",
    description: "Reposition Whisper window",
    actions: ["moveLeft", "moveRight"],
  },
] as const satisfies readonly {
  title: string;
  description: string;
  actions: readonly KeybindAction[];
}[];

const ROWS = [
  { permission: "microphone", title: "Microphone", icon: <MicrophoneIcon /> },
  { permission: "screen", title: "Screen Recording", icon: <ScreenIcon /> },
] as const satisfies readonly {
  permission: PermissionName;
  title: string;
  icon: ReactNode;
}[];

const isMac = navigator.userAgent.includes("Mac");

const SETUP_CARD =
  "gap-0 bg-foreground/5 shadow-none ring-1 ring-border ring-inset";

const ENTER =
  "motion-safe:animate-step-enter motion-reduce:animate-reveal-fade";

const ROW_DELAY = {
  microphone: "[animation-delay:50ms]",
  screen: "[animation-delay:90ms]",
} as const satisfies Record<PermissionName, string>;

type RowAction = { permission: PermissionName; action: PermissionRowAction };

export function Onboarding({
  onContinue,
  onLogin,
}: {
  onContinue: () => void;
  onLogin: () => void;
}) {
  const [grants, setGrants] = useState<Grants>({
    microphone: "unknown",
    screen: "unknown",
  });
  const [requestingMicrophone, setRequestingMicrophone] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [step, setStep] = useState<PermissionStep>("permissions");
  const checking = useRef(false);

  const checkPermissions = async () => {
    if (checking.current) return;
    checking.current = true;
    try {
      const permissions = await window.api.permissions.check();
      setGrants({
        microphone: permissions.microphone,
        screen: permissions.screen,
      });
    } catch (error) {
      console.warn("[Onboarding] Failed to check the permissions:", error);
    }
    checking.current = false;
  };

  const resize = () =>
    window.api.header
      .resize(HEADER_WINDOW_SIZES.permission)
      .catch(() => undefined);
  const userAnswered = useRef(false);

  const checkUser = async () => {
    try {
      const userState = await window.api.auth.getCurrentUser();
      setIsLoggedIn(userState.isLoggedIn);
      if (!userAnswered.current) void resize();
      userAnswered.current = true;
    } catch {
      setIsLoggedIn(false);
      if (userAnswered.current) void resize();
      userAnswered.current = false;
    }
  };

  useMountEffect(() => {
    void resize();
    let stopped = false;
    let poll: ReturnType<typeof setInterval> | undefined;
    void (async () => {
      await checkUser();
      await checkPermissions();
      if (stopped) return;
      poll = setInterval(() => void checkUser().then(checkPermissions), 1000);
    })();
    return () => {
      stopped = true;
      clearInterval(poll);
    };
  });

  const granted = allGranted(grants);

  const requestMicrophone = async () => {
    if (grants.microphone === "granted" || requestingMicrophone) return;
    setRequestingMicrophone(true);
    try {
      const permissions = await window.api.permissions.check();
      if (permissions.microphone === "granted") {
        setGrants((current) => ({ ...current, microphone: "granted" }));
        return;
      }
      const result = await window.api.permissions.requestMicrophone();
      if (result.success)
        setGrants((current) => ({ ...current, microphone: "granted" }));
      else if ("status" in result)
        setGrants((current) => ({ ...current, microphone: "denied" }));
    } catch (error) {
      console.warn("[Onboarding] Failed to request the microphone:", error);
    } finally {
      setRequestingMicrophone(false);
    }
  };

  const openMicrophoneSettings = async () => {
    try {
      await window.api.permissions.openSystemPreferences({
        pane: "microphone",
      });
    } catch (error) {
      console.warn(
        "[Onboarding] Failed to open the microphone settings:",
        error,
      );
    }
  };

  const openScreenRecording = async () => {
    if (grants.screen === "granted") return;
    try {
      const permissions = await window.api.permissions.check();
      if (permissions.screen === "granted") {
        setGrants((current) => ({ ...current, screen: "granted" }));
        return;
      }
      await window.api.permissions.openSystemPreferences({
        pane: "screen-recording",
      });
    } catch (error) {
      console.warn(
        "[Onboarding] Failed to open the screen recording settings:",
        error,
      );
    }
  };

  const runRowAction = ({ permission, action }: RowAction) => {
    if (permission === "screen") return void openScreenRecording();
    if (action === "request") return void requestMicrophone();
    return void openMicrophoneSettings();
  };

  const primary = primaryButton({ step, isLoggedIn, allGranted: granted });
  const runPrimary = () => {
    switch (primary.action) {
      case "next":
        return setStep("commands");
      case "login":
        return onLogin();
      case "continue":
        return granted ? onContinue() : undefined;
    }
  };

  return (
    <div
      data-glass
      className="relative flex h-187.5 w-237.5 flex-col overflow-hidden rounded-3xl p-10 text-foreground [-webkit-app-region:no-drag]"
    >
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              variant="ghost"
              size="icon"
              className="absolute end-8 top-8 rounded-full text-muted-foreground"
              aria-label="Close application"
              onClick={() =>
                void window.api.app.quitApplication().catch(() => undefined)
              }
            />
          }
        >
          <CloseIcon className="size-3.5" />
        </TooltipTrigger>
        <TooltipContent side="left">Close application</TooltipContent>
      </Tooltip>

      <div
        key={step}
        className="flex flex-1 flex-col items-center justify-center"
      >
        <div className="flex w-full max-w-130 flex-col items-center">
          {step === "permissions" ? (
            <PermissionsStep
              grants={grants}
              requestingMicrophone={requestingMicrophone}
              onAction={runRowAction}
            />
          ) : (
            <CommandsStep />
          )}
        </div>
      </div>

      <div className="flex items-center justify-between">
        {step === "commands" ? (
          <Button
            variant="secondary"
            size="lg"
            className="min-w-24"
            onClick={() => setStep("permissions")}
          >
            Back
          </Button>
        ) : (
          <span />
        )}
        <Button
          variant="primary"
          size="lg"
          className="min-w-24"
          onClick={runPrimary}
          disabled={primary.disabled}
          focusableWhenDisabled
        >
          {primary.label}
        </Button>
      </div>
    </div>
  );
}

function StepHeading({
  title,
  subtitle,
  logo = false,
}: {
  title: string;
  subtitle: string;
  logo?: boolean;
}) {
  return (
    <div
      className={cn("mb-8 flex flex-col items-center gap-2 text-center", ENTER)}
    >
      {logo && <WhisperLogo className="mb-4 h-14" />}
      <h1 className="text-display font-semibold">{title}</h1>
      <p className="max-w-110 text-lead text-muted-foreground">{subtitle}</p>
    </div>
  );
}

function PermissionsStep({
  grants,
  requestingMicrophone,
  onAction,
}: {
  grants: Grants;
  requestingMicrophone: boolean;
  onAction: (input: RowAction) => void;
}) {
  const ready = allGranted(grants);
  return (
    <>
      {ready ? (
        <StepHeading
          logo
          title="Ready to Go"
          subtitle="All permissions have been granted successfully."
        />
      ) : (
        <StepHeading
          logo
          title="Permissions"
          subtitle="Give Whisper access to see and hear your screen for the best experience."
        />
      )}
      <div className="flex w-full flex-col gap-3">
        {ROWS.map(({ permission, title, icon }) => {
          const state = permissionRowState({
            permission,
            grants,
            requesting: permission === "microphone" && requestingMicrophone,
          });
          const view = permissionRowView({ permission, state });
          const { action } = view.button;
          return (
            <PermissionRow
              key={permission}
              icon={icon}
              title={title}
              description={ready ? "Access granted" : view.description}
              mark={view.mark}
              state={state}
              className={ROW_DELAY[permission]}
              button={
                <Button
                  variant="secondary"
                  size="md"
                  className="min-w-24"
                  disabled={action === null}
                  onClick={
                    action === null
                      ? undefined
                      : () => onAction({ permission, action })
                  }
                >
                  {view.button.label}
                </Button>
              }
            />
          );
        })}
      </div>
    </>
  );
}

function PermissionRow({
  icon,
  title,
  description,
  mark,
  state,
  className,
  button,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  mark: PermissionMark;
  state: PermissionRowState;
  className: string;
  button: ReactNode;
}) {
  return (
    <Card
      data-state={state}
      className={cn(
        SETUP_CARD,
        "flex-row items-center gap-4 px-5 py-4",
        ENTER,
        className,
      )}
    >
      <div className="flex min-w-0 flex-1 items-center gap-4 [&>svg]:size-6 [&>svg]:opacity-90">
        {icon}
        <div className="flex min-w-0 flex-col">
          <span className="text-title">{title}</span>
          <span className="text-body text-muted-foreground">{description}</span>
        </div>
      </div>
      <StatusIcon status={mark} className="size-5" />
      {button}
    </Card>
  );
}

function CommandsStep() {
  return (
    <>
      <StepHeading
        title="Commands We Love"
        subtitle="Whisper works with these easy to remember commands."
      />
      <Card
        className={cn(
          SETUP_CARD,
          "w-full divide-y divide-border py-1 [animation-delay:50ms]",
          ENTER,
        )}
      >
        {COMMANDS.map((command) => (
          <div
            key={command.title}
            className="flex items-center justify-between gap-6 px-5 py-4"
          >
            <div className="flex flex-col">
              <span className="text-title">{command.title}</span>
              <span className="text-body text-muted-foreground">
                {command.description}
              </span>
            </div>
            <KbdGroup>
              {keyCaps({ actions: command.actions, isMac }).map((key) => (
                <Kbd
                  key={key}
                  className="h-7 min-w-7 px-1.5 text-small text-foreground"
                >
                  {key}
                </Kbd>
              ))}
            </KbdGroup>
          </div>
        ))}
      </Card>
    </>
  );
}
