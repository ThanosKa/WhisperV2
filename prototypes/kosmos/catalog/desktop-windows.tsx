// The desktop app's small windows on Kosmos Soft: Plan, the recovery toast, the screenshot preview
// and Settings. Copy, states and sizes come from src/renderer/{plan,recovery-toast,screenshot,settings}
// and the shared files they read (credits-text.ts, keybinds.ts, ai-picker-state.ts, agent-failure.ts,
// window-catalog.ts for the window sizes). A "States" panel stands in for what main sends.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@proto/lib/cn";
import { CallBackdrop } from "@proto/scene";
import { Badge } from "@proto/ui/badge";
import { Button } from "@proto/ui/button";
import { Kbd, KbdGroup } from "@proto/ui/kbd";
import { SegmentedControl, SegmentedControlItem } from "@proto/ui/segmented-control";
import { Separator } from "@proto/ui/separator";
import { StatusIcon } from "@proto/ui/status";
import { Switch } from "@proto/ui/switch";
import { AiChoiceChip, AiChoicePanel, useAiChoice, type Plan as PickerPlan } from "./ai-picker";
import { GlassWindow, useNotify } from "./column";
import type { Section } from "./sections";
import { StealthIcon } from "./whisper-icons";

// ---------- shared ----------

// src/shared/plan.ts pricingUrl and buyCreditsUrl on the default API base.
const pricingUrl = "https://www.app-whisper.com/pricing";
const buyCreditsUrl = "https://www.app-whisper.com/settings";

type PlanName = "free" | "pro" | "pro_plus" | "ultra";
const planLabels: Record<PlanName, string> = { free: "Free", pro: "Pro", pro_plus: "Pro Plus", ultra: "Ultra" };

type CreditSource = "plan" | "pack" | "free" | "gift";
type Grant = { source: CreditSource; remaining: number; expiresAt: string | null };

// Sample balances on WhisperAPP's real grants: 50 free at sign-up, 999 / 2999 / 5999 a month.
const resets = "2027-01-01T12:00:00Z";
const grantsByPlan: Record<PlanName, Grant[]> = {
  free: [
    { source: "free", remaining: 32, expiresAt: null },
    { source: "pack", remaining: 500, expiresAt: null },
  ],
  pro: [
    { source: "plan", remaining: 612, expiresAt: resets },
    { source: "pack", remaining: 500, expiresAt: null },
  ],
  pro_plus: [
    { source: "plan", remaining: 2140, expiresAt: resets },
    { source: "gift", remaining: 100, expiresAt: null },
  ],
  ultra: [
    { source: "plan", remaining: 5999, expiresAt: resets },
    { source: "pack", remaining: 500, expiresAt: null },
    { source: "free", remaining: 1, expiresAt: null },
    { source: "gift", remaining: 100, expiresAt: null },
  ],
};

// src/renderer/shared/credits-text.ts
const creditsText = (amount: number) => `${amount.toLocaleString("en-US")} ${amount === 1 ? "Credit" : "Credits"}`;
const sourceLabels: Record<CreditSource, string> = { plan: "Plan", pack: "Packs", free: "Free", gift: "Gift" };
const sourceOrder: CreditSource[] = ["plan", "pack", "free", "gift"];
const shortDate = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });

type CreditLine = { label: string; amount: string; note: string | null };
function creditLines(grants: Grant[]): CreditLine[] {
  return sourceOrder.flatMap((source) => {
    const own = grants.filter((grant) => grant.source === source);
    if (own.length === 0) return [];
    const resetsAt = own.find((grant) => grant.expiresAt !== null)?.expiresAt ?? null;
    return [
      {
        label: sourceLabels[source],
        amount: creditsText(own.reduce((sum, grant) => sum + grant.remaining, 0)),
        note: source === "plan" && resetsAt !== null ? `Resets ${shortDate(resetsAt)}` : null,
      },
    ];
  });
}
const balanceOf = (grants: Grant[]) => grants.reduce((sum, grant) => sum + grant.remaining, 0);

/** One labelled segmented control in a States panel: stands in for an event main sends. */
function Choice<V extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: V;
  options: [V, string][];
  onChange: (value: V) => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-20 shrink-0 text-caption text-muted-foreground">{label}</span>
      <SegmentedControl aria-label={label} size="sm" value={value} onValueChange={(next) => onChange(next as V)}>
        {options.map(([v, text]) => (
          <SegmentedControlItem key={v} value={v}>
            {text}
          </SegmentedControlItem>
        ))}
      </SegmentedControl>
    </div>
  );
}

function States({ children }: { children: ReactNode }) {
  return (
    <GlassWindow label="States" className="flex flex-col gap-1.5 p-2.5">
      {children}
    </GlassWindow>
  );
}

function Spinner({ label }: { label: string }) {
  return (
    <div className="flex items-center justify-center gap-2 p-5 text-caption text-muted-foreground">
      <StatusIcon status="running" className="size-3" />
      <span>{label}</span>
    </div>
  );
}

/** Runs `fn` after `ms`, dropping the timer on unmount or on the next call. */
function useLater() {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (ms: number, fn: () => void) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(fn, ms);
  };
}

// ---------- Plan: src/renderer/plan/plan.tsx ----------

type PlanPick = PlanName | "none";

function PlanWindow() {
  const notify = useNotify();
  const [loaded, setLoaded] = useState<"loading" | "loaded">("loaded");
  const [plan, setPlan] = useState<PlanPick>("free");
  const [credits, setCredits] = useState<"shown" | "none">("shown");

  const grants = grantsByPlan[plan === "none" ? "free" : plan];
  const balance = credits === "none" ? "Your Credits balance is not available right now." : creditsText(balanceOf(grants));
  const lines = credits === "none" ? [] : creditLines(grants);
  const planLabel = plan === "none" ? null : `${planLabels[plan]} plan`;

  return (
    <>
      <GlassWindow label="Plan" className="flex min-h-[160px] w-[280px] flex-col px-4 py-3">
        {loaded === "loading" ? (
          <div className="flex items-center gap-2 text-caption text-muted-foreground">
            <StatusIcon status="running" className="size-3" />
            <span>Loading…</span>
          </div>
        ) : (
          <>
            <p className="mb-1 text-body font-medium tabular-nums">{balance}</p>
            {lines.map((line) => (
              <p key={line.label} className="mt-1 flex justify-between gap-2 text-caption text-muted-foreground tabular-nums">
                <span>
                  {line.label}
                  {line.note !== null && <span className="text-muted-foreground/70"> · {line.note}</span>}
                </span>
                <span>{line.amount}</span>
              </p>
            ))}
            <div className="mt-auto flex items-center gap-1.5 pt-2">
              {planLabel !== null && <span className="mr-auto text-caption text-muted-foreground">{planLabel}</span>}
              {plan === "free" && (
                <Button size="sm" variant="secondary" onClick={() => notify.message(`Opens ${pricingUrl}`)}>
                  Upgrade
                </Button>
              )}
              <Button
                size="sm"
                variant="primary"
                className={planLabel === null ? "ml-auto" : undefined}
                onClick={() => notify.message(`Opens ${buyCreditsUrl}`)}
              >
                Buy Credits
              </Button>
            </div>
          </>
        )}
      </GlassWindow>
      <States>
        <Choice label="User state" value={loaded} options={[["loading", "Loading"], ["loaded", "Loaded"]]} onChange={setLoaded} />
        <Choice
          label="Plan"
          value={plan}
          options={[["free", "Free"], ["pro", "Pro"], ["pro_plus", "Pro Plus"], ["ultra", "Ultra"], ["none", "None"]]}
          onChange={setPlan}
        />
        <Choice label="Credits" value={credits} options={[["shown", "Read"], ["none", "Not available"]]} onChange={setCredits} />
      </States>
    </>
  );
}

// ---------- Recovery toast: src/renderer/recovery-toast/recovery-toast.tsx ----------

type Toast = { kind: "hidden" } | { kind: "shown" | "fadingOut"; resuming: boolean };

const FADE_OUT_MS = 300;
const RESUME_MS = 1200;

function RecoveryToastWindow() {
  const [toast, setToast] = useState<Toast>({ kind: "shown", resuming: false });
  const [outcome, setOutcome] = useState<"works" | "fails">("works");
  const [title, setTitle] = useState<"named" | "blank">("named");
  const later = useLater();

  const fadeOut = () => {
    setToast((t) => (t.kind === "hidden" ? t : { ...t, kind: "fadingOut" }));
    later(FADE_OUT_MS, () => setToast({ kind: "hidden" }));
  };
  const resume = () => {
    if (toast.kind !== "shown" || toast.resuming) return;
    setToast({ kind: "shown", resuming: true });
    later(RESUME_MS, () => (outcome === "works" ? fadeOut() : setToast((t) => (t.kind === "hidden" ? t : { ...t, resuming: false }))));
  };
  const finalize = () => {
    setToast({ kind: "hidden" });
  };

  return (
    <>
      {toast.kind === "hidden" ? (
        <div className="flex h-[125px] w-[270px] items-center justify-center rounded-2xl border border-dashed border-white/20 text-caption text-muted-foreground">
          Hidden
        </div>
      ) : (
        <GlassWindow
          label="Recovery toast"
          className={cn(
            "flex h-[125px] w-[270px] flex-col justify-between p-4 transition-opacity duration-300",
            toast.kind === "fadingOut" && "opacity-0",
          )}
        >
          <div className="flex items-center justify-between">
            <div className="flex min-w-0 flex-1 items-center">
              <span aria-hidden className="mr-2.5 size-2 shrink-0 animate-pulse rounded-full bg-warning" />
              <div className="min-w-0 flex-1">
                <div className="text-small font-medium leading-tight">Resume session?</div>
                <div className="mt-0.5 truncate text-caption text-muted-foreground">
                  {`"${title === "named" ? "Northwind pricing call" : "Session"}"`}
                </div>
              </div>
            </div>
            <Button size="icon-sm" variant="ghost" className="text-lead text-muted-foreground" onClick={fadeOut}>
              ×
            </Button>
          </div>
          <div className="flex justify-between gap-2">
            <Button
              size="sm"
              variant="secondary"
              aria-label="Resume"
              className="min-w-20"
              disabled={toast.kind === "fadingOut" || toast.resuming}
              onClick={resume}
            >
              {toast.resuming ? <StatusIcon status="running" className="size-3.5" /> : "Resume"}
            </Button>
            <Button size="sm" variant="ghost" className="min-w-20" disabled={toast.kind === "fadingOut"} onClick={finalize}>
              Finalize
            </Button>
          </div>
        </GlassWindow>
      )}
      <States>
        <Choice label="Resume" value={outcome} options={[["works", "Gets a lease"], ["fails", "Fails"]]} onChange={setOutcome} />
        <Choice label="Title" value={title} options={[["named", "Named"], ["blank", "Empty"]]} onChange={setTitle} />
        <div className="flex items-center gap-2">
          <span className="w-20 shrink-0 text-caption text-muted-foreground">Main</span>
          <Button size="sm" variant="secondary" onClick={() => setToast({ kind: "shown", resuming: false })}>
            Send recovery:show-toast
          </Button>
        </div>
      </States>
    </>
  );
}

// ---------- Screenshot: src/renderer/screenshot/screenshot.tsx ----------

// The window is 400 × 300 with 12px padding; the capture keeps the screen's 16:10.
const SHOT_WIDTH = 376;
const SHOT_SCALE = SHOT_WIDTH / 1440;

function ScreenshotWindow() {
  const [data, setData] = useState<"loading" | "loaded">("loaded");
  return (
    <>
      <GlassWindow label="Screenshot" className="flex h-[300px] w-[400px] items-center justify-center p-3">
        {data === "loading" ? (
          <div className="flex items-center justify-center p-5 text-caption text-muted-foreground">Loading screenshot...</div>
        ) : (
          <div
            role="img"
            aria-label="Screenshot"
            className="relative shrink-0 overflow-hidden rounded-md shadow-card"
            style={{ width: SHOT_WIDTH, height: 900 * SHOT_SCALE }}
          >
            <div className="absolute top-0 left-0 h-[900px] w-[1440px] origin-top-left" style={{ transform: `scale(${SHOT_SCALE})` }}>
              <CallBackdrop />
            </div>
          </div>
        )}
      </GlassWindow>
      <States>
        <Choice label="Capture" value={data} options={[["loading", "None yet"], ["loaded", "JPEG"]]} onChange={setData} />
      </States>
    </>
  );
}

// ---------- Settings: src/renderer/settings/settings.tsx ----------

type Account = "loading" | "signed-out" | "signed-in" | "no-email";
type PickerState = "loaded" | "loading" | "failed" | "save-failed";
type Update = "idle" | "ready" | "failed" | "version-loading" | "install-fails";

const displays = [
  { id: 1, name: "Built-in Retina Display" },
  { id: 2, name: "DELL U2723QE" },
  { id: 3, name: "LG HDR 4K" },
];

// src/shared/keybinds.ts keyCaps for toggleVisibility and nextStep.
const shortcuts = [
  { name: "Show / Hide", key: "\\" },
  { name: "Ask Anything", key: "↵" },
];

// src/renderer/shared/agent-failure.ts: a failed read of the AI settings is code "network".
const pickerFailed = "Whisper could not reach the server. Send your question again.";

function SettingsWindow() {
  const notify = useNotify();
  const later = useLater();
  const [account, setAccount] = useState<Account>("signed-in");
  const [plan, setPlan] = useState<PickerPlan>("free");
  const [credits, setCredits] = useState<"shown" | "none">("shown");
  const [picker, setPicker] = useState<PickerState>("loaded");
  const [choice, setChoice] = useAiChoice({ model: "haiku", effort: "medium" });
  const [pickerOpen, setPickerOpen] = useState(false);
  const [stealth, setStealth] = useState(true);
  const [reportsRead, setReportsRead] = useState<"read" | "unread">("read");
  const [reports, setReports] = useState(true);
  const [screens, setScreens] = useState<"1" | "2" | "3">("2");
  const [currentDisplay, setCurrentDisplay] = useState(1);
  const [loggingOut, setLoggingOut] = useState(false);
  const [update, setUpdate] = useState<Update>("idle");
  const [keys, setKeys] = useState<"mac" | "other">("mac");

  const signedIn = account === "signed-in" || account === "no-email";
  const grants = grantsByPlan[plan];
  const reportsOn = reportsRead === "read" && reports;
  const shown = displays.slice(0, Number(screens));

  const logout = () => {
    setLoggingOut(true);
    later(1000, () => {
      setLoggingOut(false);
      setAccount("loading");
      later(600, () => setAccount("signed-out"));
    });
  };

  return (
    <>
      <GlassWindow label="Settings" className="flex w-60 flex-col p-3">
        {account === "loading" ? (
          <Spinner label="Loading…" />
        ) : (
          <>
            <div className="flex flex-col gap-1 pb-1.5">
              <span className="text-caption font-medium">Whisper</span>
              <span className="truncate text-caption text-muted-foreground">
                Account: {account === "signed-out" ? "Not Logged In" : account === "no-email" ? "Logged In" : "alex@ledgerline.example"}
              </span>
            </div>
            <Separator />

            {signedIn && (
              <>
                <div className="flex flex-col gap-1 py-2">
                  <div className="flex items-baseline justify-between text-caption font-medium">
                    <span>Credits</span>
                    <span className="tabular-nums">{credits === "none" ? "Not available" : creditsText(balanceOf(grants))}</span>
                  </div>
                  {credits === "shown" &&
                    creditLines(grants).map((line) => (
                      <div key={line.label} className="flex items-baseline justify-between gap-2 text-caption text-muted-foreground tabular-nums">
                        <span>
                          {line.label}
                          {line.note !== null && <span className="text-muted-foreground/70"> · {line.note}</span>}
                        </span>
                        <span>{line.amount}</span>
                      </div>
                    ))}
                  <Button size="sm" variant="primary" className="mt-1 w-full" onClick={() => notify.message(`Opens ${buyCreditsUrl}`)}>
                    Buy Credits
                  </Button>
                </div>
                <Separator />
              </>
            )}

            {signedIn && picker !== "loading" && (
              <>
                <div
                  className="flex flex-col gap-1.5 py-2"
                  onClickCapture={(event) => {
                    if ((event.target as HTMLElement).closest('[aria-label^="Upgrade to use"]')) notify.message(`Opens ${pricingUrl}`);
                  }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-caption font-medium">Listen model</span>
                    {picker !== "failed" && <AiChoiceChip choice={choice} open={pickerOpen} onToggle={() => setPickerOpen((open) => !open)} />}
                  </div>
                  {picker === "failed" ? (
                    <p className="text-caption text-muted-foreground">{pickerFailed}</p>
                  ) : pickerOpen ? (
                    <AiChoicePanel
                      choice={choice}
                      onChoose={setChoice}
                      plan={plan}
                      columns={1}
                      label="Listen model"
                      saveFailed={picker === "save-failed"}
                    />
                  ) : null}
                </div>
                <Separator />
              </>
            )}

            <label className={cn("flex items-center gap-2 py-2 transition-opacity", !stealth && "opacity-50")}>
              <StealthIcon className="size-4" />
              <span className="flex-1 text-caption font-medium">Stealth Mode</span>
              <Switch aria-label="Stealth Mode" checked={stealth} onCheckedChange={setStealth} />
            </label>

            <label className={cn("flex items-center gap-2 py-2 transition-opacity", !reportsOn && "opacity-50")}>
              <span className="flex flex-1 flex-col">
                <span className="text-caption font-medium">Send error reports</span>
                <span className="text-caption text-muted-foreground">Errors only, never your calls.</span>
              </span>
              <Switch aria-label="Send error reports" checked={reportsOn} disabled={reportsRead === "unread"} onCheckedChange={setReports} />
            </label>

            <dl className="flex flex-col gap-0.5 py-1">
              {shortcuts.map(({ name, key }) => (
                <div key={name} className="flex items-center justify-between py-1 text-caption">
                  <dt className="font-light">{name}</dt>
                  <dd>
                    <KbdGroup>
                      <Kbd>{keys === "mac" ? "⌘" : "Ctrl"}</Kbd>
                      <Kbd>{key}</Kbd>
                    </KbdGroup>
                  </dd>
                </div>
              ))}
            </dl>

            {shown.length > 1 && (
              <>
                <Separator />
                <div className="flex flex-col gap-1 py-1.5">
                  <span className="text-caption font-medium">Monitor display</span>
                  <div className="flex flex-col gap-0.5">
                    {shown.map((display) => {
                      const selected = currentDisplay === display.id;
                      return (
                        <Button
                          key={display.id}
                          size="sm"
                          variant={selected ? "secondary" : "item"}
                          aria-pressed={selected}
                          className="w-full justify-between text-caption"
                          onClick={() => setCurrentDisplay(display.id)}
                        >
                          <span className={cn("truncate", selected ? "font-medium" : "font-light")}>{display.name}</span>
                          {selected && (
                            <Badge variant="blue">
                              Current
                            </Badge>
                          )}
                        </Button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}

            <Separator />
            <div className="flex flex-col gap-1 pt-1.5">
              <Button size="sm" variant="secondary" className="w-full" onClick={() => notify.message("Opens the Personalize page")}>
                Personalize / Meeting Notes
              </Button>
              <div className="flex gap-1">
                <Button size="sm" variant="secondary" className="flex-1" onClick={() => notify.message("Moves Whisper one step left")}>
                  ← Move
                </Button>
                <Button size="sm" variant="secondary" className="flex-1" onClick={() => notify.message("Moves Whisper one step right")}>
                  Move →
                </Button>
              </div>
              <div className="flex gap-1">
                {signedIn ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    className={cn("flex-1", loggingOut && "pointer-events-none opacity-70")}
                    onClick={logout}
                  >
                    Logout
                    {loggingOut && (
                      <span aria-hidden className="ml-1 flex items-center gap-0.5">
                        {[-0.32, -0.16, 0].map((delay) => (
                          <span key={delay} className="size-1 animate-pulse rounded-full bg-muted-foreground" style={{ animationDelay: `${delay}s` }} />
                        ))}
                      </span>
                    )}
                  </Button>
                ) : (
                  <Button size="sm" variant="secondary" className="flex-1" onClick={() => notify.message("Opens sign-in in the browser")}>
                    Login
                  </Button>
                )}
                <Button size="sm" variant="secondary" className="flex-1" onClick={() => notify.message("Quits Whisper")}>
                  Quit
                </Button>
              </div>
              <Button size="sm" variant="secondary" className="w-full" onClick={() => notify.message("Shows the permission onboarding")}>
                View Onboarding
              </Button>
              <Button size="sm" variant="secondary" className="w-full" onClick={() => notify.message("Opens Whisper's data folder")}>
                Open Whisper Storage
              </Button>
              {update === "ready" || update === "install-fails" ? (
                <Button
                  size="sm"
                  variant="primary"
                  className="w-full"
                  onClick={() =>
                    update === "ready"
                      ? notify.message("Installs the update and restarts Whisper")
                      : notify.error("Failed to install update. Please try again.")
                  }
                >
                  Update &amp; Restart
                </Button>
              ) : (
                <p className="mt-4 text-center text-caption text-muted-foreground tabular-nums">
                  Version {update === "version-loading" ? "Loading…" : "1.7.0"}
                  {update === "failed" && <span className="text-destructive"> · Update failed</span>}
                </p>
              )}
            </div>
          </>
        )}
      </GlassWindow>
      <States>
        <Choice
          label="Account"
          value={account}
          options={[["loading", "Loading"], ["signed-out", "Signed out"], ["signed-in", "Email"], ["no-email", "No email"]]}
          onChange={setAccount}
        />
        <Choice label="Plan" value={plan} options={[["free", "Free"], ["pro", "Pro"]]} onChange={setPlan} />
        <Choice label="Credits" value={credits} options={[["shown", "Read"], ["none", "Not available"]]} onChange={setCredits} />
        <Choice
          label="AI settings"
          value={picker}
          options={[["loaded", "Read"], ["loading", "Loading"], ["failed", "Failed"], ["save-failed", "Save failed"]]}
          onChange={setPicker}
        />
        <Choice label="Error reports" value={reportsRead} options={[["read", "Read"], ["unread", "Not read"]]} onChange={setReportsRead} />
        <Choice label="Displays" value={screens} options={[["1", "1"], ["2", "2"], ["3", "3"]]} onChange={setScreens} />
        <Choice
          label="Update"
          value={update}
          options={[["idle", "None"], ["version-loading", "Loading"], ["failed", "Error"], ["ready", "Ready"], ["install-fails", "Install fails"]]}
          onChange={setUpdate}
        />
        <Choice label="Keys" value={keys} options={[["mac", "macOS"], ["other", "Windows"]]} onChange={setKeys} />
      </States>
    </>
  );
}

// ---------- the list ----------

export const windowSections: Section[] = [
  {
    id: "plan-window",
    group: "Desktop windows",
    groupNote: "The small windows around the header, with every state main can put them in.",
    title: "Plan",
    note: "Mirrors src/renderer/plan/plan.tsx (280 × 160): the Credits balance, its lines, the plan, Upgrade on Free and Buy Credits.",
    desktopBare: true,
    desktop: () => <PlanWindow />,
  },
  {
    id: "recovery-toast",
    title: "Recovery toast",
    note: "Mirrors src/renderer/recovery-toast/recovery-toast.tsx (270 × 125): Resume a stranded session, or Finalize it.",
    desktopBare: true,
    desktop: () => <RecoveryToastWindow />,
  },
  {
    id: "screenshot-preview",
    title: "Screenshot preview",
    note: "Mirrors src/renderer/screenshot/screenshot.tsx (400 × 300): the capture Ask attaches, shown on hover.",
    desktopBare: true,
    desktop: () => <ScreenshotWindow />,
  },
  {
    id: "settings-window",
    title: "Settings",
    note: "Mirrors src/renderer/settings/settings.tsx and error-reports-switch.tsx (240 wide). Drawn full height; the real window stops at 400px and scrolls.",
    desktopBare: true,
    desktop: () => <SettingsWindow />,
  },
];
