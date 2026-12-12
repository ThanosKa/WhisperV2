// The header window, as the real app draws it: the first run (sign-in bar, then the permission
// window) and the control bar. Texts, states and steps come from WhisperV2 src/renderer/header.
import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { cn } from "@proto/lib/cn";
import { Button } from "@proto/ui/button";
import { Kbd, KbdGroup } from "@proto/ui/kbd";
import { SegmentedControl, SegmentedControlItem } from "@proto/ui/segmented-control";
import { Tooltip, TooltipContent, TooltipTrigger } from "@proto/ui/tooltip";
import { GlassWindow, useNotify } from "./column";
import type { Section } from "./sections";
import {
  BackslashIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  GrantedIcon,
  LogoMedallion,
  MicrophoneIcon,
  MoveIcon,
  OnboardingCloseIcon,
  PauseIcon,
  PlayIcon,
  ResetLoginIcon,
  ScreenIcon,
  SettingsDotsIcon,
  SoundBarsIcon,
  StopSquareIcon,
} from "./whisper-icons";

// ---------- shared ----------

/** shared/keybinds.ts keyCaps on a Mac. */
const KEY_CAPS = {
  toggleVisibility: ["⌘", "\\"],
  nextStep: ["⌘", "↵"],
  move: ["⌘", "←", "→"],
} as const;

/** A catalog control or note: outside the app's windows, on its own glass. */
function CatalogPanel({ children }: { children: ReactNode }) {
  return (
    <GlassWindow label="Catalog controls" className="flex flex-col gap-2">
      {children}
    </GlassWindow>
  );
}

function Picker<Value extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: Value;
  options: readonly (readonly [Value, string])[];
  onChange: (value: Value) => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-16 shrink-0 text-caption text-muted-foreground">{label}</span>
      <SegmentedControl
        aria-label={label}
        size="sm"
        value={value}
        onValueChange={(next) => {
          const option = options.find(([id]) => id === next);
          if (option) onChange(option[0]);
        }}
      >
        {options.map(([id, text]) => (
          <SegmentedControlItem key={id} value={id} className="whitespace-nowrap">
            {text}
          </SegmentedControlItem>
        ))}
      </SegmentedControl>
    </div>
  );
}

function Note({ children }: { children: ReactNode }) {
  return <p className="text-caption text-muted-foreground">{children}</p>;
}

/** Shrinks a fixed-width window to the cell, as the scene shrinks the call. */
function FitWidth({ children }: { children: ReactNode }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState({ scale: 1, height: 0 });
  useLayoutEffect(() => {
    const measure = () => {
      if (!outer.current || !inner.current) return;
      const scale = Math.min(1, outer.current.clientWidth / inner.current.offsetWidth);
      const height = inner.current.offsetHeight * scale;
      setFit((current) => (current.scale === scale && current.height === height ? current : { scale, height }));
    };
    measure();
    const observer = new ResizeObserver(measure);
    if (outer.current) observer.observe(outer.current);
    if (inner.current) observer.observe(inner.current);
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={outer} className="w-full" style={{ height: fit.height || undefined }}>
      <div ref={inner} className="w-max origin-top-left" style={{ transform: `scale(${fit.scale})` }}>
        {children}
      </div>
    </div>
  );
}

/** header-styles.ts ROUND_BUTTON: a 24px circle of glass beside the capsule. */
function RoundWindow({ children }: { children: ReactNode }) {
  return (
    <GlassWindow pill className="flex p-0.5">
      {children}
    </GlassWindow>
  );
}

// ---------- 1 First run: sign-in-bar.tsx, onboarding.tsx, permission-state.ts ----------

type Access = "not-determined" | "denied" | "granted";
type Grants = { microphone: Access; screen: Access };
type Step = "signin" | "permissions" | "commands";
type Login = { pending: boolean; resetShown: boolean };

const STEP_SWITCH_MS = 150;

const allGranted = (grants: Grants) => grants.microphone === "granted" && grants.screen === "granted";

/** permission-state.ts primaryButton. */
function primaryButton({ step, isLoggedIn, granted }: { step: "permissions" | "commands"; isLoggedIn: boolean; granted: boolean }) {
  if (step === "permissions") return { label: "Next", disabled: false, action: "next" } as const;
  if (!isLoggedIn) return { label: "Login", disabled: false, action: "login" } as const;
  return { label: "Continue", disabled: !granted, action: "continue" } as const;
}

const COMMANDS = [
  { title: "Show / Hide", description: "Toggle Whisper visibility", keys: KEY_CAPS.toggleVisibility },
  { title: "Ask Anything", description: "Open the AI assistant", keys: KEY_CAPS.nextStep },
  { title: "Move", description: "Reposition Whisper window", keys: KEY_CAPS.move },
] as const;

const ACCESS_OPTIONS = [
  ["not-determined", "Not asked"],
  ["denied", "Denied"],
  ["granted", "Granted"],
] as const;

type StepPick = "signin" | "permissions" | "ready" | "commands";
const STEP_OPTIONS = [
  ["signin", "Sign-in"],
  ["permissions", "Permissions"],
  ["ready", "Ready"],
  ["commands", "Commands"],
] as const;

function FirstRun() {
  const notify = useNotify();
  const [step, setStep] = useState<Step>("signin");
  const [switching, setSwitching] = useState(false);
  const [login, setLogin] = useState<Login>({ pending: false, resetShown: false });
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [grants, setGrants] = useState<Grants>({ microphone: "not-determined", screen: "not-determined" });
  const granted = allGranted(grants);

  const switchStep = (next: Step) => {
    if (switching || step === next) return;
    setSwitching(true);
    window.setTimeout(() => {
      setStep(next);
      setSwitching(false);
    }, STEP_SWITCH_MS);
  };

  const pick = (value: StepPick) => {
    if (value === "ready") setGrants({ microphone: "granted", screen: "granted" });
    if (value === "permissions" && granted) setGrants({ microphone: "not-determined", screen: "not-determined" });
    if (value === "signin") setLogin({ pending: false, resetShown: false });
    setStep(value === "ready" ? "permissions" : value);
  };
  const picked: StepPick = step === "permissions" && granted ? "ready" : step;

  const requestMicrophone = () => {
    if (grants.microphone === "granted") return;
    // macOS asks once. After a denial askForMediaAccess answers false and nothing changes.
    if (grants.microphone === "denied") return notify.message("Nothing happens", "macOS does not ask again after a denial.");
    setGrants((current) => ({ ...current, microphone: "granted" }));
  };
  const openScreenRecording = () => {
    if (grants.screen === "granted") return;
    notify.message("Opens System Settings > Screen Recording", "Turned on there, the next check marks it granted.");
    setGrants((current) => ({ ...current, screen: "granted" }));
  };

  return (
    <>
      <CatalogPanel>
        <Picker label="Step" value={picked} options={STEP_OPTIONS} onChange={pick} />
        {step === "signin" ? (
          <>
            <Note>Before sign-in the header is only this bar (260×50). The browser finishes the sign-in.</Note>
            {login.pending ? (
              <Button
                variant="secondary"
                size="sm"
                className="self-start"
                onClick={() => {
                  setLogin({ pending: false, resetShown: false });
                  setIsLoggedIn(true);
                  setStep("permissions");
                }}
              >
                Finish sign-in in the browser
              </Button>
            ) : null}
          </>
        ) : null}
        {step === "permissions" ? (
          <>
            <Picker
              label="Microphone"
              value={grants.microphone}
              options={ACCESS_OPTIONS}
              onChange={(microphone) => setGrants((current) => ({ ...current, microphone }))}
            />
            <Picker
              label="Screen"
              value={grants.screen}
              options={ACCESS_OPTIONS}
              onChange={(screen) => setGrants((current) => ({ ...current, screen }))}
            />
            <Note>
              The real app has no denied message. A denied row looks like one not asked yet: Request... asks macOS again, which does
              nothing; Open opens System Settings.
            </Note>
          </>
        ) : null}
        {step === "commands" ? (
          <Picker
            label="Account"
            value={isLoggedIn ? "in" : "out"}
            options={[
              ["out", "Signed out"],
              ["in", "Signed in"],
            ]}
            onChange={(value) => setIsLoggedIn(value === "in")}
          />
        ) : null}
      </CatalogPanel>

      {step === "signin" ? (
        <SignInBar
          login={login}
          onLogin={() => setLogin({ pending: true, resetShown: true })}
          onReset={() => setLogin({ pending: false, resetShown: false })}
        />
      ) : (
        <PermissionWindow
          step={step}
          switching={switching}
          grants={grants}
          primary={primaryButton({ step, isLoggedIn, granted })}
          onMicrophone={requestMicrophone}
          onScreen={openScreenRecording}
          onBack={() => switchStep("permissions")}
          onPrimary={(action) => {
            if (action === "next") return switchStep("commands");
            if (action === "login") {
              // header.tsx showAuth({ startLogin: true }): the bar opens already signing in.
              setLogin({ pending: true, resetShown: true });
              return setStep("signin");
            }
            if (granted) notify.message("Whisper would show the header", "Continue closes this window and opens the control bar.");
          }}
          onClose={() => notify.message("Whisper would quit", "Close application quits the app.")}
        />
      )}
    </>
  );
}

function SignInBar({ login, onLogin, onReset }: { login: Login; onLogin: () => void; onReset: () => void }) {
  return (
    <div className="flex items-center gap-2">
      <GlassWindow pill label="Sign-in bar" className="flex items-center">
        <Button variant="ghost" size="sm" className="rounded-full" disabled={login.pending} onClick={onLogin}>
          Open browser to login
          {login.pending ? (
            <span aria-hidden data-slot="login-dots" className="flex items-center gap-1.25">
              {[-0.32, -0.16, 0].map((delay) => (
                <span key={delay} className="wh-login-pulse size-1.5 rounded-full bg-foreground" style={{ animationDelay: `${delay}s` }} />
              ))}
            </span>
          ) : null}
        </Button>
      </GlassWindow>
      {login.resetShown ? (
        <RoundWindow>
          <Button variant="ghost" size="icon-sm" className="rounded-full" aria-label="Reset login" onClick={onReset}>
            <ResetLoginIcon className="text-foreground" />
          </Button>
        </RoundWindow>
      ) : null}
    </div>
  );
}

function PermissionWindow({
  step,
  switching,
  grants,
  primary,
  onMicrophone,
  onScreen,
  onBack,
  onPrimary,
  onClose,
}: {
  step: "permissions" | "commands";
  switching: boolean;
  grants: Grants;
  primary: ReturnType<typeof primaryButton>;
  onMicrophone: () => void;
  onScreen: () => void;
  onBack: () => void;
  onPrimary: (action: ReturnType<typeof primaryButton>["action"]) => void;
  onClose: () => void;
}) {
  return (
    <GlassWindow label="Permission window" className="flex flex-col p-5">
      <Button
        variant="ghost"
        size="icon-sm"
        className="absolute end-3 top-3 rounded-full text-muted-foreground"
        title="Close application"
        aria-label="Close application"
        onClick={onClose}
      >
        <OnboardingCloseIcon className="size-3" />
      </Button>
      <div className={cn("flex flex-1 flex-col items-center justify-center transition-opacity duration-150", switching && "opacity-0")}>
        {step === "permissions" ? <PermissionsStep grants={grants} onMicrophone={onMicrophone} onScreen={onScreen} /> : <CommandsStep />}
      </div>
      <div className="mt-4 flex items-center justify-between">
        {step === "commands" ? (
          <Button variant="secondary" size="sm" onClick={onBack}>
            Back
          </Button>
        ) : (
          <span />
        )}
        <Button variant="primary" size="sm" disabled={primary.disabled} focusableWhenDisabled onClick={() => onPrimary(primary.action)}>
          {primary.label}
        </Button>
      </div>
    </GlassWindow>
  );
}

function StepHeading({ title, subtitle, logo }: { title: string; subtitle: string; logo?: boolean }) {
  return (
    <div className="mb-4 flex flex-col items-center gap-1 text-center">
      {logo ? <LogoMedallion className="mb-2 size-10 text-title" /> : null}
      <h3 className="text-heading font-semibold tracking-tight">{title}</h3>
      <p className="max-w-72 text-small text-muted-foreground">{subtitle}</p>
    </div>
  );
}

function PermissionsStep({ grants, onMicrophone, onScreen }: { grants: Grants; onMicrophone: () => void; onScreen: () => void }) {
  if (allGranted(grants))
    return (
      <>
        <StepHeading logo title="Ready to Go" subtitle="All permissions have been granted successfully." />
        <div className="flex w-full flex-col gap-2">
          <PermissionRow icon={<MicrophoneIcon />} title="Microphone" description="Access granted" granted button={<GrantedButton />} />
          <PermissionRow icon={<ScreenIcon />} title="Screen Recording" description="Access granted" granted button={<GrantedButton />} />
        </div>
      </>
    );
  const microphone = grants.microphone === "granted";
  const screen = grants.screen === "granted";
  return (
    <>
      <StepHeading logo title="Permissions" subtitle="Give Whisper access to see and hear your screen for the best experience." />
      <div className="flex w-full flex-col gap-2">
        <PermissionRow
          icon={<MicrophoneIcon />}
          title="Microphone"
          description="Let Whisper hear audio for transcription."
          granted={microphone}
          button={
            <Button variant="secondary" size="sm" disabled={microphone} onClick={onMicrophone}>
              {microphone ? "Granted" : "Request..."}
            </Button>
          }
        />
        <PermissionRow
          icon={<ScreenIcon />}
          title="Screen Recording"
          description="Let Whisper see your screen content."
          granted={screen}
          button={
            <Button variant="secondary" size="sm" disabled={screen} onClick={onScreen}>
              {screen ? "Granted" : "Open"}
            </Button>
          }
        />
      </div>
    </>
  );
}

function GrantedButton() {
  return (
    <Button variant="secondary" size="sm" disabled>
      Granted
    </Button>
  );
}

function PermissionRow({
  icon,
  title,
  description,
  granted,
  button,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  granted: boolean;
  button: ReactNode;
}) {
  return (
    <div
      data-slot="permission-row"
      data-granted={granted || undefined}
      className="flex items-center justify-between gap-3 rounded-xl bg-foreground/5 px-3 py-2.5 shadow-[inset_0_0_0_1px_var(--border)]"
    >
      <div className="flex min-w-0 items-center gap-2.5 [&>svg]:size-5 [&>svg]:opacity-90">
        {icon}
        <div className="flex min-w-0 flex-col">
          <span className="text-small font-semibold">{title}</span>
          <span className="text-caption text-muted-foreground">{description}</span>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {granted ? <GrantedIcon className="text-success" /> : null}
        {button}
      </div>
    </div>
  );
}

function CommandsStep() {
  return (
    <>
      <StepHeading title="Commands We Love" subtitle="Whisper works with these easy to remember commands." />
      <div className="flex w-full flex-col gap-1">
        {COMMANDS.map((command) => (
          <div key={command.title} data-slot="command-row" className="flex items-center justify-between gap-3 py-2">
            <div className="flex flex-col">
              <span className="text-small font-semibold">{command.title}</span>
              <span className="text-caption text-muted-foreground">{command.description}</span>
            </div>
            <KbdGroup>
              {/* onboarding.tsx prints each cap as text, the backslash too (only the control bar draws it). */}
              {command.keys.map((key) => (
                <Kbd key={key} className="min-w-6 text-foreground">
                  {key}
                </Kbd>
              ))}
            </KbdGroup>
          </div>
        ))}
      </div>
    </>
  );
}

// ---------- 2 Header: control-bar.tsx, main-header-state.ts ----------

type ListenStatus = "beforeSession" | "inSession" | "paused" | "afterSession";
type ButtonText = "Listen" | "Stop" | "Resume" | "Done";
type PlanName = "free" | "pro" | "pro_plus" | "ultra";

const PLAN_LABELS: Record<PlanName, string> = { free: "Free", pro: "Pro", pro_plus: "Pro Plus", ultra: "Ultra" };

/** main-header-state.ts. */
const LISTEN_BUTTON_TEXT: Record<ListenStatus, ButtonText> = {
  beforeSession: "Listen",
  inSession: "Stop",
  paused: "Resume",
  afterSession: "Done",
};
const planLabel = (plan: PlanName | null) =>
  plan === null ? "Your plan" : plan === "free" ? "Upgrade to Pro" : `${PLAN_LABELS[plan]} plan`;
/** credits-text.ts balanceTooltip. */
const balanceTooltip = (balance: number | null) =>
  balance === null ? "Your Credits balance is not available." : `You have ${balance.toLocaleString("en-US")} Credits.`;

/** What main answers each button with (listen-ipc.ts actionOf, listen-session.ts). Done finishes
 * the session, and main sends beforeSession: afterSession is never sent today. */
const NEXT_STATUS: Record<ButtonText, ListenStatus> = { Listen: "inSession", Stop: "paused", Resume: "inSession", Done: "beforeSession" };

const TOGGLE_MS = 900;

const PLAN_OPTIONS = [
  ["none", "None"],
  ["free", "Free"],
  ["pro", "Pro"],
  ["pro_plus", "Pro Plus"],
  ["ultra", "Ultra"],
] as const;

const STATUS_OPTIONS = [
  ["beforeSession", "Before"],
  ["inSession", "In session"],
  ["paused", "Paused"],
  ["afterSession", "After"],
] as const;

/** header.css listen-ring: a 1px gradient edge with its middle masked out. */
const LISTEN_RING: CSSProperties = {
  padding: 1,
  background: "linear-gradient(169deg, rgb(255 255 255 / 0.15) 0%, var(--border) 50%, rgb(255 255 255 / 0.15) 100%)",
  WebkitMask: "linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)",
  WebkitMaskComposite: "destination-out",
  maskComposite: "exclude",
};

function ControlBar() {
  const notify = useNotify();
  const [status, setStatus] = useState<ListenStatus>("beforeSession");
  const [toggling, setToggling] = useState(false);
  const [plan, setPlan] = useState<PlanName | null>("free");
  const [balance, setBalance] = useState<number | null>(1240);
  const [listenVisible, setListenVisible] = useState(false);
  const [hovered, setHovered] = useState<"Plan" | "Settings" | null>(null);

  const text = LISTEN_BUTTON_TEXT[status];
  const inSession = status === "inSession";
  const paused = status === "paused";
  const done = status === "afterSession";
  const iconOnly = inSession || paused;

  const changeSession = (pressed: ButtonText) => {
    if (toggling) return;
    setToggling(true);
    window.setTimeout(() => {
      const next = NEXT_STATUS[pressed];
      // Starting shows the listen window; finishing hides it (listen-session.ts showWindow).
      if (pressed === "Listen") setListenVisible(true);
      if (next === "beforeSession") setListenVisible(false);
      setStatus(next);
      setToggling(false);
    }, TOGGLE_MS);
  };

  return (
    <>
      <CatalogPanel>
        <Picker
          label="Plan"
          value={plan ?? "none"}
          options={PLAN_OPTIONS}
          onChange={(value) => setPlan(value === "none" ? null : value)}
        />
        <Picker
          label="Credits"
          value={balance === null ? "none" : "known"}
          options={[
            ["known", "1,240"],
            ["none", "Not available"],
          ]}
          onChange={(value) => setBalance(value === "none" ? null : 1240)}
        />
        <Picker label="Listen" value={status} options={STATUS_OPTIONS} onChange={setStatus} />
        <Note>
          Hovering the plan opens the Plan window and hovering Settings opens the Settings window, both separate windows.{" "}
          <span data-slot="hover-status">{hovered ? `${hovered} window shown.` : "No window shown."}</span>
        </Note>
      </CatalogPanel>

      <FitWidth>
        <div className="flex items-center gap-2">
          <GlassWindow pill label="Header" className="flex items-center gap-1 ps-2.5 pe-1.5">
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    variant="primary"
                    size="sm"
                    className="me-1 rounded-full px-3 font-semibold"
                    onMouseEnter={() => setHovered("Plan")}
                    onMouseLeave={() => setHovered(null)}
                    onClick={() => {
                      // planPricingUrl: only the free plan opens anything.
                      if (plan === "free") notify.message("Opens app-whisper.com/pricing");
                    }}
                  />
                }
              >
                {planLabel(plan)}
              </TooltipTrigger>
              <TooltipContent>{balanceTooltip(balance)}</TooltipContent>
            </Tooltip>

            <Button
              variant={iconOnly ? "ghost" : "secondary"}
              size="sm"
              data-slot="listen-button"
              data-status={status}
              className={cn("relative rounded-full", !iconOnly && "w-21")}
              aria-label={text}
              disabled={toggling}
              onClick={() => changeSession(text)}
            >
              {!done ? <span aria-hidden className="pointer-events-none absolute inset-0 rounded-full" style={LISTEN_RING} /> : null}
              {iconOnly ? null : text}
              <ListenIcon status={status} toggling={toggling} />
            </Button>

            {iconOnly ? (
              <Button
                variant="ghost"
                size="icon-sm"
                className="rounded-full"
                title={listenVisible ? "Hide listen window" : "Show listen window"}
                aria-label={listenVisible ? "Hide listen window" : "Show listen window"}
                onClick={() => setListenVisible(!listenVisible)}
              >
                {listenVisible ? <ChevronUpIcon className="size-3.5 text-foreground" /> : <ChevronDownIcon className="size-3.5 text-foreground" />}
              </Button>
            ) : null}

            {paused ? (
              <Button variant="secondary" size="sm" className="w-21 rounded-full" disabled={toggling} onClick={() => changeSession("Done")}>
                Done
                <StopSquareIcon className="text-foreground" />
              </Button>
            ) : null}

            <Button
              variant="ghost"
              size="sm"
              className="ms-1 rounded-full pe-1"
              onClick={() => notify.message("Whisper would hide its windows", "Show / Hide toggles every Whisper window.")}
            >
              Show / Hide
              <HeaderKeys keys={KEY_CAPS.toggleVisibility} />
            </Button>
            <Button variant="ghost" size="sm" className="rounded-full pe-1" onClick={() => notify.message("Ask would open", "Ask toggles the Ask window.")}>
              Ask
              <HeaderKeys keys={KEY_CAPS.nextStep} />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              className="rounded-full"
              aria-label="Settings"
              onMouseEnter={() => setHovered("Settings")}
              onMouseLeave={() => setHovered(null)}
            >
              <SettingsDotsIcon className="text-foreground" />
            </Button>
          </GlassWindow>
          <RoundWindow>
            <Button
              variant="ghost"
              size="icon-sm"
              className="cursor-move rounded-full"
              aria-label="Move the header"
              onPointerDown={() => notify.message("Dragging moves the header")}
            >
              <MoveIcon className="text-foreground" />
            </Button>
          </RoundWindow>
        </div>
      </FitWidth>
    </>
  );
}

function ListenIcon({ status, toggling }: { status: ListenStatus; toggling: boolean }) {
  if (toggling)
    return (
      <span aria-hidden data-slot="listen-ripple" className="relative flex h-2.75 w-3 items-center justify-center overflow-visible">
        {[0, 0.8, 1.6, 2.4].map((delay) => (
          <span key={delay} className="wh-listen-ripple absolute rounded-full border-2 border-white/90" style={{ animationDelay: `${delay}s` }} />
        ))}
      </span>
    );
  switch (status) {
    case "inSession":
      return (
        <>
          <PauseIcon className="text-foreground" />
          <SoundBarsIcon animated className="text-foreground" />
        </>
      );
    case "paused":
      return <PlayIcon className="text-foreground" />;
    case "afterSession":
      return <StopSquareIcon className="text-foreground" />;
    case "beforeSession":
      return <SoundBarsIcon className="h-2.75 w-3 text-foreground" />;
  }
}

/** control-bar.tsx ShortcutKeys: the backslash drawn, the rest as text. */
function HeaderKeys({ keys }: { keys: readonly string[] }) {
  return (
    <KbdGroup>
      {keys.map((key) => (
        <Kbd key={key} className="text-foreground">
          {key === "\\" ? <BackslashIcon /> : key}
        </Kbd>
      ))}
    </KbdGroup>
  );
}

// ---------- sections ----------

export const headerSections: Section[] = [
  {
    id: "first-run",
    group: "Desktop app, window by window",
    groupNote:
      "Every window in src/renderer, in Kosmos Soft on today's glass, with today's texts and states. Each note names the file it mirrors.",
    title: "First run",
    note: "Mirrors header/sign-in-bar.tsx, header/onboarding.tsx and header/permission-state.ts. The sign-in bar, then the 950×750 permission window (drawn smaller, on glass instead of navy) with its Back and Next. Pick a step or a permission state above the window.",
    desktopBare: true,
    desktop: () => <FirstRun />,
  },
  {
    id: "control-bar",
    title: "Header",
    note: "Mirrors header/control-bar.tsx and main-header-state.ts. The 600×50 bar after sign-in, with the Move handle beside it. Listen walks the session as main answers it; hover the plan for the balance.",
    desktopBare: true,
    desktop: () => <ControlBar />,
  },
];
