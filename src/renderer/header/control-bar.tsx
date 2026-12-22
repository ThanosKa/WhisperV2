import { useRef, useState, type MouseEvent as ReactMouseEvent } from "react";
import { Button } from "@whisper/ui/components/button";
import { Kbd, KbdGroup } from "@whisper/ui/components/kbd";
import { cn } from "@whisper/ui/lib/cn";
import { balanceTooltip } from "@/renderer/shared/credits-text";
import { useCredits } from "@/renderer/shared/hooks/use-credits";
import { useIpcEvent } from "@/renderer/shared/hooks/use-ipc-event";
import { useMountEffect } from "@/renderer/shared/hooks/use-mount-effect";
import type { StrandedSessionInfo, UserState } from "@/shared/ipc-types";
import { keyCaps, type KeybindAction } from "@/shared/keybinds";
import type { Plan } from "@/shared/plan";
import {
  listenButtonText,
  listenStatusOf,
  planLabel,
  planPricingUrl,
  type ListenStatus,
} from "./main-header-state";
import {
  BackslashIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  MoveIcon,
  PauseIcon,
  PlayIcon,
  SettingsDotsIcon,
  SoundBarsIcon,
  StopSquareIcon,
} from "./header-icons";
import { CAPSULE, ROUND_GLASS } from "./header-styles";

const isMac = navigator.userAgent.includes("Mac");

export function ControlBar() {
  const [status, setStatusState] = useState<ListenStatus>("beforeSession");
  const statusRef = useRef(status);
  const setStatus = (value: ListenStatus) => {
    statusRef.current = value;
    setStatusState(value);
  };
  const [toggling, setTogglingState] = useState(false);
  const togglingRef = useRef(false);
  const setToggling = (value: boolean) => {
    togglingRef.current = value;
    setTogglingState(value);
  };
  const [plan, setPlan] = useState<Plan | null>(null);
  const credits = useCredits();
  const [listenWindowVisible, setListenWindowVisible] = useState(false);

  const showUser = (user: UserState["currentUser"]) =>
    setPlan(user?.plan ?? null);

  const offerRecovery = async (sessionInfo: StrandedSessionInfo) => {
    if (statusRef.current !== "beforeSession") return;
    try {
      const headerBounds = await window.api.header.getPosition();
      await window.api.recovery.showToast({ sessionInfo, headerBounds });
    } catch (error) {
      console.warn("[ControlBar] Failed to offer the recovery toast:", error);
    }
  };

  useIpcEvent({
    channel: "listen:change-session-result",
    listener: (result) => {
      setStatus(listenStatusOf({ result }));
      setToggling(false);
    },
  });
  useIpcEvent({
    channel: "auth:user-state-changed",
    listener: (userState) => showUser(userState.currentUser),
  });
  useIpcEvent({
    channel: "listen:stranded-session-detected",
    listener: (sessionInfo) => void offerRecovery(sessionInfo),
  });
  useIpcEvent({
    channel: "listen:window-visibility",
    listener: (visible) => setListenWindowVisible(visible),
  });

  useMountEffect(() => {
    window.api.auth
      .getCurrentUser()
      .then((userState) => showUser(userState.currentUser))
      .catch(() => undefined);
    window.api.listen
      .getStrandedSession()
      .then((sessionInfo) =>
        sessionInfo ? offerRecovery(sessionInfo) : undefined,
      )
      .catch(() => undefined);
    window.api.listen
      .isWindowVisible()
      .then((visible) => setListenWindowVisible(visible))
      .catch(() => undefined);
  });

  const buttonText = listenButtonText({ status });
  const inSession = status === "inSession";
  const paused = status === "paused";
  const done = status === "afterSession";
  const iconOnly = inSession || paused;

  const changeSession = (text: typeof buttonText) => {
    if (togglingRef.current) return;
    setToggling(true);
    window.api.listen
      .changeSession({ buttonText: text })
      .catch(() => setToggling(false));
  };

  const toggleListenWindow = async () => {
    if (!iconOnly) return;
    try {
      const visible = await window.api.listen.isWindowVisible();
      await window.api.listen.setWindowVisibility({ visible: !visible });
      setListenWindowVisible(!visible);
    } catch (error) {
      console.warn("[ControlBar] Failed to toggle the listen window:", error);
    }
  };

  const toggleAllWindows = () =>
    void window.api.shortcuts
      .toggleAllWindowsVisibility()
      .catch(() => undefined);
  const toggleAsk = () => void window.api.ask.toggle().catch(() => undefined);

  const openPricing = () => {
    const url = planPricingUrl({
      plan,
      apiBaseUrl: window.api.env.API_BASE_URL,
    });
    if (url !== null) window.api.app.openExternal(url).catch(() => undefined);
  };

  const listenWindowLabel = listenWindowVisible
    ? "Hide listen window"
    : "Show listen window";

  return (
    <div className="flex p-0.5">
      <div data-glass className={cn(CAPSULE, "gap-1 ps-2.5 pe-1.5")}>
        <Button
          variant="secondary"
          size="sm"
          className="rounded-full me-1 px-3 font-semibold text-accent-text"
          onMouseEnter={() => window.api.plan.setVisible({ visible: true })}
          onMouseLeave={() => window.api.plan.setVisible({ visible: false })}
          onClick={openPricing}
          title={balanceTooltip({ credits })}
        >
          {planLabel({ plan })}
        </Button>

        <Button
          variant={iconOnly ? "ghost" : "secondary"}
          size="sm"
          className={cn(
            "relative rounded-full",
            !iconOnly && "w-21",
            !done && "listen-ring",
          )}
          aria-label={buttonText}
          onClick={() => changeSession(buttonText)}
          disabled={toggling}
        >
          {iconOnly ? null : buttonText}
          <ListenIcon status={status} toggling={toggling} />
        </Button>

        {iconOnly && (
          <Button
            variant="ghost"
            size="icon-sm"
            className="rounded-full"
            onClick={() => void toggleListenWindow()}
            title={listenWindowLabel}
            aria-label={listenWindowLabel}
          >
            {listenWindowVisible ? (
              <ChevronUpIcon className="size-3.5 text-foreground" />
            ) : (
              <ChevronDownIcon className="size-3.5 text-foreground" />
            )}
          </Button>
        )}

        {paused && (
          <Button
            variant="secondary"
            size="sm"
            className="w-19 rounded-full"
            onClick={() => changeSession("Done")}
            disabled={toggling}
          >
            Done
            <StopSquareIcon className="text-foreground" />
          </Button>
        )}

        <Button
          variant="ghost"
          size="sm"
          className="rounded-full ms-1 pe-1"
          onClick={toggleAllWindows}
        >
          Show / Hide
          <ShortcutKeys action="toggleVisibility" />
        </Button>

        <Button
          variant="ghost"
          size="sm"
          className="rounded-full pe-1"
          onClick={toggleAsk}
        >
          Ask
          <ShortcutKeys action="nextStep" />
        </Button>

        <Button
          variant="ghost"
          size="icon-sm"
          className="rounded-full"
          aria-label="Settings"
          onMouseEnter={() => window.api.settings.show()}
          onMouseLeave={() => window.api.settings.hide()}
          onClick={() => window.api.settings.show()}
        >
          <SettingsDotsIcon className="text-foreground" />
        </Button>
      </div>
    </div>
  );
}

const RIPPLE_DELAYS_S = [0, 0.83, 1.67];

const STATE_ICON = "text-foreground motion-safe:animate-reveal-fade";

function ListenIcon({
  status,
  toggling,
}: {
  status: ListenStatus;
  toggling: boolean;
}) {
  if (toggling) {
    return (
      <span
        aria-hidden
        className="relative flex h-2.75 w-3 items-center justify-center overflow-visible"
      >
        {RIPPLE_DELAYS_S.map((delay) => (
          <span
            key={delay}
            className="absolute size-9 rounded-full border-2 border-foreground motion-safe:animate-listen-ripple motion-reduce:scale-67 motion-reduce:animate-pulse"
            style={{ animationDelay: `${delay}s` }}
          />
        ))}
      </span>
    );
  }
  switch (status) {
    case "inSession":
      return (
        <>
          <PauseIcon className={STATE_ICON} />
          <SoundBarsIcon animated className={STATE_ICON} />
        </>
      );
    case "paused":
      return <PlayIcon className={STATE_ICON} />;
    case "afterSession":
      return <StopSquareIcon className={STATE_ICON} />;
    case "beforeSession":
      return <SoundBarsIcon className={STATE_ICON} />;
  }
}

function ShortcutKeys({ action }: { action: KeybindAction }) {
  return (
    <KbdGroup>
      {keyCaps({ actions: [action], isMac }).map((key) => (
        <Kbd key={key} className="text-foreground">
          {key === "\\" ? <BackslashIcon /> : key}
        </Kbd>
      ))}
    </KbdGroup>
  );
}

export function DragHandle() {
  const startDrag = async (event: ReactMouseEvent) => {
    event.preventDefault();
    const { screenX: startX, screenY: startY } = event;
    const start = await window.api.header.getPosition();
    const move = (moveEvent: MouseEvent) => {
      window.api.header
        .moveTo({
          x: start.x + (moveEvent.screenX - startX),
          y: start.y + (moveEvent.screenY - startY),
        })
        .catch(() => undefined);
    };
    window.addEventListener("mousemove", move, { capture: true });
    window.addEventListener(
      "mouseup",
      () => window.removeEventListener("mousemove", move, { capture: true }),
      { once: true, capture: true },
    );
  };

  return (
    <div data-glass className={ROUND_GLASS}>
      <Button
        variant="ghost"
        size="icon-sm"
        className="rounded-full cursor-move [-webkit-app-region:drag]"
        aria-label="Move the header"
        onMouseDown={(event) => void startDrag(event).catch(() => undefined)}
      >
        <MoveIcon className="text-foreground" />
      </Button>
    </div>
  );
}
