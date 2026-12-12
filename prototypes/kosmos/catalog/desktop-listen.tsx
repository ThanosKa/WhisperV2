// The real Listen window (WhisperV2 src/renderer/listen) in Kosmos Soft: the bar, the transcript,
// live insights and the shared failure notice. Every app text and state is copied from the real
// files named in each section's note; only the call itself (the bullets, the pills' text) is the
// catalog's fake one.
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { analysisPresets, transcript as fakeTranscript, type Line } from "@proto/fake/content";
import { cn } from "@proto/lib/cn";
import { Alert, AlertDescription } from "@proto/ui/alert";
import { Button } from "@proto/ui/button";
import { ScrollArea } from "@proto/ui/scroll-area";
import { SegmentedControl, SegmentedControlItem } from "@proto/ui/segmented-control";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectGroupLabel,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@proto/ui/select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@proto/ui/tooltip";
import { GlassWindow, useNotify } from "./column";
import type { Section } from "./sections";
import { CheckIcon, CheckSquareIcon, CopyIcon, EyeIcon } from "./whisper-icons";

// ---------- copied from src/shared/summary-prompts.ts ----------

const PREFIX = {
  question: "❓ ",
  clarify: "❓ Clarify",
  salesFollowUp: "📈 Sales Follow-Up",
  objection: "❗❗ Objection",
  gap: "❗❗Gap",
  suggestedQuestion: "👆 Suggested Question",
  rootCause: "🔎 Root Cause",
  troubleshooting: "🔍 Troubleshooting Step",
  studyQuestion: "📚 Study Question",
  define: "📘 Define",
} as const;
type PillKind = keyof typeof PREFIX;
const SEPARATOR: Record<PillKind, string> = {
  question: "",
  clarify: ": ",
  salesFollowUp: ": ",
  objection: ": ",
  gap: ": ",
  suggestedQuestion: ": ",
  rootCause: ": ",
  troubleshooting: ": ",
  studyQuestion: ": ",
  define: " ",
};
const pill = (kind: PillKind, text: string) => `${PREFIX[kind]}${SEPARATOR[kind]}${text}`;
type NamedPillKind = Exclude<PillKind, "question">;
const pillName = (kind: NamedPillKind) => PREFIX[kind].replace(/^[^\p{L}]+/u, "").trim();

const FIXED_PROMPTS = {
  sayNext: "✨ What should I say next?",
  suggestFollowUps: "💬 Suggest follow-up questions",
  recap: "🗒️ Recap meeting so far",
  draftEmail: "✉️ Draft a follow-up email",
  actionItems: "✅ Generate action items",
  showSummary: "📝 Show summary",
} as const;
const DEFAULT_ACTIONS = [FIXED_PROMPTS.sayNext, FIXED_PROMPTS.suggestFollowUps];
const DEFAULT_FOLLOW_UPS = [FIXED_PROMPTS.draftEmail, FIXED_PROMPTS.actionItems, FIXED_PROMPTS.showSummary];
const FIXED_ACTIONS = new Set<string>([FIXED_PROMPTS.sayNext, FIXED_PROMPTS.suggestFollowUps, FIXED_PROMPTS.recap]);

// ---------- copied from src/main/presets/default-presets.ts ----------

type PresetId = "customer-support" | "meetings" | "recruiting" | "sales" | "school";
const PRESETS: { value: PresetId; label: string }[] = [
  { value: "customer-support", label: "Customer Support" },
  { value: "meetings", label: "Meetings" },
  { value: "recruiting", label: "Recruiting" },
  { value: "sales", label: "Sales" },
  { value: "school", label: "School" },
];

// ---------- the insights, as summary-state.ts flattens and titles them ----------

/** One `listen:insights` payload. The summary comes newest first, as analysis-answer.ts builds it. */
type Insight = { summary: string[]; actions: string[]; followUps: string[]; presetId: PresetId };

const fakeBullets = (id: string) => [...(analysisPresets.find((p) => p.id === id)?.summary ?? [])].reverse();

const INSIGHTS: Record<PresetId, Insight> = {
  sales: {
    presetId: "sales",
    summary: fakeBullets("sales"),
    actions: [
      pill("objection", "Per-seat pricing clashes with six seasonal contractors"),
      pill("salesFollowUp", "Propose a December pilot on the UK entity"),
      pill("define", "SOC 2 Type II"),
    ],
    followUps: [...DEFAULT_FOLLOW_UPS],
  },
  recruiting: {
    presetId: "recruiting",
    summary: fakeBullets("recruiting"),
    actions: [
      pill("gap", "No example yet of a process she rebuilt"),
      pill("suggestedQuestion", "How did you handle the seasonal hiring spike?"),
    ],
    followUps: [...DEFAULT_FOLLOW_UPS],
  },
  "customer-support": {
    presetId: "customer-support",
    summary: fakeBullets("support"),
    actions: [
      pill("rootCause", "Freight surcharges never match the PO"),
      pill("troubleshooting", "Check how custom segments map in the NetSuite sync"),
    ],
    followUps: [...DEFAULT_FOLLOW_UPS],
  },
  meetings: {
    presetId: "meetings",
    summary: fakeBullets("meetings"),
    actions: [pill("question", "Who signs off besides Maya?")],
    followUps: [...DEFAULT_FOLLOW_UPS],
  },
  school: {
    presetId: "school",
    summary: [
      "Line-level matching compares each invoice line with its purchase order.",
      "Month-end close: the working days between period end and final books.",
    ],
    actions: [
      pill("clarify", "What are custom segments in NetSuite?"),
      pill("studyQuestion", "Why does line-level matching shorten the close?"),
      pill("define", "SOC 2 Type II"),
    ],
    followUps: [...DEFAULT_FOLLOW_UPS],
  },
};

type Summary = { history: Insight[]; hasReceivedFirstText: boolean };
const emptySummary: Summary = { history: [], hasReceivedFirstText: false };
/** After PLACEHOLDER_DELAY_MS with no insight yet: the default actions show. */
const PLACEHOLDER_DELAY_MS = 2000;

const PRESET_TITLES: Partial<Record<string, string>> = {
  sales: "Sales Insights",
  recruiting: "Recruiting Insights",
  "customer-support": "Support Insights",
  school: "Educational Insights",
};
const GUESSED_TITLES: [title: string, pills: NamedPillKind[]][] = [
  ["Sales Insights", ["objection", "salesFollowUp", "define"]],
  ["Recruiting Insights", ["gap", "suggestedQuestion"]],
  ["Support Insights", ["rootCause", "troubleshooting"]],
  ["Educational Insights", ["clarify", "studyQuestion"]],
];

function insightsTitle(allSummary: string[], allActions: string[], presetId: string | null) {
  if (allSummary.length > 0) return PRESET_TITLES[presetId ?? ""] ?? "Meeting Introduction";
  const mentions = (kind: NamedPillKind) => allActions.some((action) => action.includes(pillName(kind)));
  return GUESSED_TITLES.find(([, pills]) => pills.some(mentions))?.[0] ?? "Summary Insights";
}

/** What SummaryView draws, or null for "Insights will appear here". */
function shownSummary({ history, hasReceivedFirstText }: Summary) {
  const actions = new Set(history.flatMap((insight) => insight.actions));
  if (hasReceivedFirstText) DEFAULT_ACTIONS.forEach((action) => actions.add(action));
  const allSummary = [...new Set(history.flatMap((insight) => insight.summary))].reverse();
  const allActions = [...actions].reverse();
  if (allSummary.length === 0 && allActions.length === 0) return null;
  return {
    title: insightsTitle(allSummary, allActions, history.at(-1)?.presetId ?? null),
    summary: allSummary,
    scrollable: allActions.filter((action) => !FIXED_ACTIONS.has(action)),
    fixed: allActions.filter((action) => FIXED_ACTIONS.has(action)),
    followUps: [...new Set(history.flatMap((insight) => insight.followUps))].reverse(),
    hasReceivedFirstText,
  };
}

function summaryText(latest: Insight | undefined) {
  if (!latest) return "";
  const sections: string[] = [];
  if (latest.summary.length > 0) sections.push(`Current Summary:\n${latest.summary.map((l) => `• ${l}`).join("\n")}`);
  if (latest.actions.length > 0) sections.push(`\nActions:\n${latest.actions.map((l) => `▸ ${l}`).join("\n")}`);
  if (latest.followUps.length > 0) sections.push(`\nFollow-Ups:\n${latest.followUps.map((l) => `▸ ${l}`).join("\n")}`);
  return sections.join("\n\n").trim();
}

// ---------- the transcript, as transcript-state.ts adds updates ----------

type Speaker = "Me" | "Them";
type Message = { id: number; speaker: Speaker; text: string; isPartial: boolean };
type Transcript = { messages: Message[]; nextId: number };
type SttUpdate = { speaker: Speaker; text: string; isPartial: boolean };

const speakerOf = (line: Line): Speaker => (line.speaker === "me" ? "Me" : "Them");

/** A partial replaces the open bubble's text; the final closes it. */
function addUpdate(state: Transcript, update: SttUpdate): Transcript {
  const messages = [...state.messages];
  const open = messages.findLastIndex((m) => m.speaker === update.speaker && m.isPartial);
  const existing = messages[open];
  if (existing === undefined) {
    messages.push({ id: state.nextId, speaker: update.speaker, text: update.text, isPartial: update.isPartial });
    return { messages, nextId: state.nextId + 1 };
  }
  messages[open] = { ...existing, text: update.text, isPartial: update.isPartial };
  return { ...state, messages };
}

const transcriptOf = (lines: Line[]): Transcript => ({
  messages: lines.map((line, id) => ({ id, speaker: speakerOf(line), text: line.text, isPartial: false })),
  nextId: lines.length,
});

const transcriptText = (messages: Message[]) =>
  messages
    .filter((m) => m.text.trim())
    .map((m) => `${m.speaker}: ${m.text}`)
    .join("\n");

// ---------- copied from src/renderer/shared/agent-failure.ts ----------

type FailureAction = "buy_credits" | "upgrade" | "new_chat" | "sign_in";
type FailureNotice = { text: string; action: FailureAction | null };

const FAILURE_ACTION_LABELS: Record<FailureAction, string> = {
  buy_credits: "Buy Credits",
  upgrade: "Upgrade",
  new_chat: "New chat",
  sign_in: "Sign in",
};
/** What the real button does, named for the catalog toast. */
const FAILURE_ACTION_TOASTS: Record<FailureAction, string> = {
  buy_credits: "Opening Buy Credits",
  upgrade: "Opening pricing",
  new_chat: "New chat started",
  sign_in: "Opening sign-in in the browser",
};

const SEND_AGAIN: FailureNotice = { text: "Whisper could not get an answer. Send your question again.", action: null };
const INSIGHTS_RETRY: FailureNotice = {
  text: "Live insights could not update. Whisper tries again as the call goes on.",
  action: null,
};

type NoticeVariant = { value: string; label: string; notice: FailureNotice };
const NOTICE_GROUPS: { label: string; where: string; items: NoticeVariant[] }[] = [
  {
    label: "Ask",
    where: "Ask: under the answer that failed.",
    items: [
      { value: "ask:out_of_credits", label: "out_of_credits", notice: { text: "You're out of Credits.", action: "buy_credits" } },
      { value: "ask:model_not_allowed", label: "model_not_allowed", notice: { text: "This model needs a paid plan.", action: "upgrade" } },
      { value: "ask:refusal", label: "refusal", notice: { text: "The model declined to answer. Try asking another way.", action: null } },
      { value: "ask:loop_cap", label: "loop_cap", notice: { text: "This took too many steps. Try a narrower question.", action: null } },
      {
        value: "ask:context_full",
        label: "context_full",
        notice: { text: "This chat is too long. Start a new chat to keep going.", action: "new_chat" },
      },
      { value: "ask:upstream", label: "upstream", notice: { text: "The AI service had a problem. Send your question again.", action: null } },
      {
        value: "ask:network",
        label: "network",
        notice: { text: "Whisper could not reach the server. Send your question again.", action: null },
      },
      { value: "ask:signed_out", label: "signed_out", notice: { text: "Sign in to use Whisper.", action: "sign_in" } },
      { value: "ask:rejected", label: "rejected, bad_response", notice: SEND_AGAIN },
    ],
  },
  {
    label: "Listen (credits, plan and sign-in read as in Ask)",
    where: "Listen: above the transcript and insights.",
    items: [
      {
        value: "listen:context_full",
        label: "context_full",
        notice: { text: "This call is too long for live insights. Your transcript is still saved.", action: null },
      },
      { value: "listen:other", label: "refusal, loop_cap, upstream, network, rejected, bad_response", notice: INSIGHTS_RETRY },
    ],
  },
  {
    label: "Transcription stopped",
    where: "Listen: above the transcript and insights.",
    items: [
      { value: "stopped:out_of_credits", label: "out_of_credits", notice: { text: "Transcription stopped: out of Credits", action: "buy_credits" } },
      {
        value: "stopped:daily_limit",
        label: "daily_limit",
        notice: { text: "Transcription stopped: you reached today's transcription limit. It resets tomorrow.", action: null },
      },
    ],
  },
];
const NOTICE_ITEMS = NOTICE_GROUPS.flatMap((group) => group.items);

// ---------- shared pieces ----------

const formatElapsed = (seconds: number) =>
  `${Math.floor(seconds / 60)
    .toString()
    .padStart(2, "0")}:${(seconds % 60).toString().padStart(2, "0")}`;

/** Copy and copied, crossfading as the real buttons do. */
function CopyGlyph({ copied, size }: { copied: boolean; size: string }) {
  return (
    <span className={cn("relative grid place-items-center", size)}>
      <CopyIcon
        className={cn("absolute size-full transition-[opacity,scale] duration-base", copied && "scale-50 opacity-0")}
      />
      <CheckIcon
        className={cn(
          "absolute size-full transition-[opacity,scale] duration-base",
          copied ? "scale-100 opacity-100" : "scale-50 opacity-0",
        )}
      />
    </span>
  );
}

/** Copied for `ms`, then back. */
function useCopied(ms: number) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), ms);
    return () => clearTimeout(timer);
  }, [copied, ms]);
  const copy = (text: string) => {
    if (copied) return;
    void navigator.clipboard.writeText(text).then(
      () => setCopied(true),
      () => undefined,
    );
  };
  return [copied, copy] as const;
}

function NoticeRow({ notice, className }: { notice: FailureNotice; className?: string }) {
  const notify = useNotify();
  const { action } = notice;
  return (
    <Alert role="alert" icon={null} className={cn("px-3 py-2", className)}>
      <div className="flex items-center gap-3">
        <AlertDescription className="flex-1 text-small first:text-small">{notice.text}</AlertDescription>
        {action ? (
          <Button size="sm" className="shrink-0" onClick={() => notify.message(FAILURE_ACTION_TOASTS[action])}>
            {FAILURE_ACTION_LABELS[action]}
          </Button>
        ) : null}
      </div>
    </Alert>
  );
}

/** A glass window drawn like the scene's Listen window. */
function ListenGlass({ children, label, className }: { children: ReactNode; label: string; className?: string }) {
  return (
    <section
      data-slot="overlay-window"
      data-window="listen"
      aria-label={label}
      className={cn("relative w-full max-w-100 overflow-hidden text-body text-foreground", className)}
    >
      {children}
    </section>
  );
}

/** The catalog's own controls for a section, outside the app window. */
function Controls({ children }: { children: ReactNode }) {
  return (
    <GlassWindow className="flex flex-wrap items-center gap-2 p-2" label="Catalog controls">
      {children}
    </GlassWindow>
  );
}

// ---------- transcript view ----------

function MessageBubble({ message }: { message: Message }) {
  const [copied, copy] = useCopied(2000);
  const me = message.speaker === "Me";
  return (
    <div
      data-slot="transcript-bubble"
      data-speaker={me ? "me" : "them"}
      className={cn(
        "group relative max-w-[80%] cursor-text rounded-xl py-2 ps-3 pe-9 text-small wrap-break-word select-text",
        me
          ? "ms-auto self-end rounded-br-sm bg-primary text-primary-foreground"
          : "me-auto self-start rounded-bl-sm bg-secondary text-secondary-foreground",
      )}
    >
      {message.text}
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              variant="secondary"
              size="icon-sm"
              aria-label="Copy message"
              data-copied={copied || undefined}
              className="absolute top-1.5 right-1.5 opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
              onClick={() => copy(message.text)}
            />
          }
        >
          <CopyGlyph copied={copied} size="size-3" />
        </TooltipTrigger>
        <TooltipContent>Copy message</TooltipContent>
      </Tooltip>
    </div>
  );
}

function TranscriptView({ messages, maxHeight = "max-h-80" }: { messages: Message[]; maxHeight?: string }) {
  const viewport = useRef<HTMLDivElement>(null);
  const follows = useRef(true);
  // Keep the newest line in view while the reader sits at the bottom, as listen.tsx does.
  useLayoutEffect(() => {
    if (follows.current && viewport.current) viewport.current.scrollTop = viewport.current.scrollHeight;
  }, [messages]);
  return (
    <ScrollArea
      viewportRef={viewport}
      viewportClassName={cn("min-h-50", maxHeight)}
      onScrollCapture={() => {
        const el = viewport.current;
        if (el) follows.current = el.scrollTop + el.clientHeight >= el.scrollHeight - 10;
      }}
    >
      {messages.length === 0 ? (
        <p className="flex h-25 items-center justify-center text-caption text-muted-foreground">Waiting for speech</p>
      ) : (
        <div data-slot="transcript" className="flex flex-col gap-2 px-3 pt-3 pb-4">
          {messages.map((message) => (
            <MessageBubble key={message.id} message={message} />
          ))}
        </div>
      )}
    </ScrollArea>
  );
}

// ---------- summary view ----------

function SummaryView({ summary, afterCall, maxHeight = "max-h-80" }: { summary: Summary; afterCall: boolean; maxHeight?: string }) {
  const notify = useNotify();
  const shown = shownSummary(summary);
  const ask = (text: string) => notify.message("Sent to Ask", text);
  const heading = "mt-3 mb-1.5 px-2 text-small font-semibold text-foreground";
  const item = "h-auto min-h-7 w-full justify-start px-2 py-1.5 text-start text-small font-normal whitespace-normal";

  if (shown === null)
    return (
      <div className={cn("min-h-50 px-4 pt-3 pb-4", maxHeight)}>
        <p className="flex h-25 items-center justify-center text-caption text-muted-foreground">Insights will appear here</p>
      </div>
    );

  return (
    <ScrollArea viewportClassName={cn("min-h-50", maxHeight)}>
      <div data-slot="insights" className="px-2 pt-1 pb-3">
        <h2 data-slot="insights-title" className={heading}>
          {shown.title}
        </h2>
        {shown.summary.length > 0 ? (
          <ScrollArea viewportClassName="max-h-25" className="mb-3">
            <ul className="flex flex-col gap-1 px-2 text-small text-foreground">
              {shown.summary.map((bullet) => (
                <li key={bullet}>• {bullet}</li>
              ))}
            </ul>
          </ScrollArea>
        ) : shown.hasReceivedFirstText ? (
          <p className="px-2 py-1 text-small text-foreground">• No insights yet</p>
        ) : null}

        <h3 className={heading}>Actions</h3>
        {shown.scrollable.length > 0 ? (
          <ScrollArea viewportClassName="max-h-30" className="mb-2">
            <div className="flex flex-col gap-0.5">
              {shown.scrollable.map((action) => (
                <Button
                  key={action}
                  variant="item"
                  size="sm"
                  className={cn(item, "rounded-s-none border-0 border-s-2 border-s-foreground/20 hover:border-s-foreground/50")}
                  onClick={() => ask(action)}
                >
                  {action}
                </Button>
              ))}
            </div>
          </ScrollArea>
        ) : null}
        {shown.hasReceivedFirstText ? (
          <div className="flex flex-col gap-0.5">
            {shown.fixed.map((action) => (
              <Button key={action} variant="item" size="sm" className={item} onClick={() => ask(action)}>
                {action}
              </Button>
            ))}
          </div>
        ) : null}

        {afterCall && shown.followUps.length > 0 ? (
          <>
            <h3 data-section="followups" className={heading}>
              Follow-Ups
            </h3>
            <div className="flex flex-col gap-0.5">
              {shown.followUps.map((followUp) => (
                <Button key={followUp} variant="item" size="sm" className={item} onClick={() => ask(followUp)}>
                  {followUp}
                </Button>
              ))}
            </div>
          </>
        ) : null}

        <p className="mt-4 mb-1 text-center text-small text-muted-foreground">Click to ask Whisper</p>
      </div>
    </ScrollArea>
  );
}

// ---------- 1 Listen window ----------

/** listen.tsx's session as the window sees it: pause and end both arrive as "not active". */
type Session =
  | { kind: "idle"; elapsedMs: 0 }
  | { kind: "running"; elapsedMs: number; since: number }
  | { kind: "stopped"; elapsedMs: number; how: "paused" | "ended" };

const elapsedOf = (session: Session, now: number) =>
  session.kind === "running" ? session.elapsedMs + (now - session.since) : session.elapsedMs;

const SEED_LINES = 9;

const listeningDotsCss = `
@keyframes whisper-listen-bounce { 0%, 60%, 100% { transform: translateY(0); opacity: 0.4 } 30% { transform: translateY(-8px); opacity: 1 } }
@media (prefers-reduced-motion: no-preference) {
  [data-slot="listening-dots"] span { animation: whisper-listen-bounce 1.4s ease-in-out infinite }
  [data-slot="listening-dots"] span:nth-child(2) { animation-delay: 0.2s }
  [data-slot="listening-dots"] span:nth-child(3) { animation-delay: 0.4s }
}`;

function ListenWindowDemo() {
  const [view, setView] = useState<"insights" | "transcript">("insights");
  const [session, setSession] = useState<Session>(() => ({ kind: "running", elapsedMs: 192_000, since: Date.now() }));
  const [now, setNow] = useState(() => Date.now());
  const [preset, setPreset] = useState<PresetId>("sales");
  const [transcript, setTranscript] = useState(() => transcriptOf(fakeTranscript.slice(0, SEED_LINES)));
  const [summary, setSummary] = useState<Summary>({ history: [INSIGHTS.sales], hasReceivedFirstText: true });
  const [awaiting, setAwaiting] = useState(0);
  const [showNotice, setShowNotice] = useState(false);
  const [hovering, setHovering] = useState(false);
  const [copied, copy] = useCopied(1500);

  const running = session.kind === "running";
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [running]);

  // A new session shows the default actions after PLACEHOLDER_DELAY_MS if no insight came.
  useEffect(() => {
    if (awaiting === 0) return;
    const timer = setTimeout(
      () => setSummary((s) => (s.hasReceivedFirstText ? s : { ...s, hasReceivedFirstText: true })),
      PLACEHOLDER_DELAY_MS,
    );
    return () => clearTimeout(timer);
  }, [awaiting]);

  const at = Date.now();
  const elapsed = formatElapsed(Math.floor(elapsedOf(session, running ? Math.max(now, at) : at) / 1000));
  const title = hovering
    ? view === "transcript"
      ? "Copy Transcript"
      : "Copy Analysis"
    : view === "insights"
      ? "Live insights"
      : `Listening ${elapsed}`;

  const start = () => {
    setSession({ kind: "running", elapsedMs: 0, since: Date.now() });
    setNow(Date.now());
    setTranscript({ messages: [], nextId: 0 });
    setSummary(emptySummary);
    setAwaiting((n) => n + 1);
  };
  const stop = (how: "paused" | "ended") =>
    setSession((s) => ({ kind: "stopped", elapsedMs: elapsedOf(s, Date.now()), how }));
  const resume = () => {
    setSession((s) => ({ kind: "running", elapsedMs: s.elapsedMs, since: Date.now() }));
    setNow(Date.now());
  };

  const status =
    session.kind === "running" ? "Session running" : session.kind === "stopped" ? `Session ${session.how}` : "No session";

  return (
    <>
      <style href="whisper-listen-dots" precedence="default">
        {listeningDotsCss}
      </style>
      <ListenGlass label="Listen">
        <div data-slot="window-bar" className="flex h-10 items-center gap-1.5 border-b border-border ps-4 pe-1.5">
          <span data-slot="listen-title" className="min-w-0 flex-1 truncate text-small font-medium tabular-nums">
            {title}
          </span>
          <Select items={PRESETS} value={preset} onValueChange={(value) => value && setPreset(value)}>
            <SelectTrigger aria-label="Analysis preset" className="h-6 w-auto min-w-26 ps-2 pe-1.5 text-small">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PRESETS.map((p) => (
                <SelectItem key={p.value} value={p.value}>
                  {p.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button variant="ghost" size="sm" onClick={() => setView(view === "insights" ? "transcript" : "insights")}>
            {view === "insights" ? <EyeIcon data-icon="inline-start" /> : <CheckSquareIcon data-icon="inline-start" />}
            {view === "insights" ? "Show Transcript" : "Show Insights"}
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Copy"
            data-copied={copied || undefined}
            onMouseEnter={() => setHovering(true)}
            onMouseLeave={() => setHovering(false)}
            onClick={() =>
              copy(view === "transcript" ? transcriptText(transcript.messages) : summaryText(summary.history.at(-1)))
            }
          >
            <CopyGlyph copied={copied} size="size-3.5" />
          </Button>
        </div>
        {showNotice ? <NoticeRow notice={INSIGHTS_RETRY} className="mx-3 mt-3 w-auto" /> : null}
        {view === "transcript" ? (
          <TranscriptView messages={transcript.messages} maxHeight="max-h-72" />
        ) : (
          <SummaryView summary={summary} afterCall={session.kind === "stopped"} maxHeight="max-h-72" />
        )}
        {!hovering && view === "transcript" && running ? (
          <div data-slot="listening-dots" aria-hidden className="absolute right-3 bottom-2 z-10 inline-flex items-center gap-0.75">
            <span className="size-1 rounded-full bg-foreground/90" />
            <span className="size-1 rounded-full bg-foreground/90" />
            <span className="size-1 rounded-full bg-foreground/90" />
          </div>
        ) : null}
      </ListenGlass>
      <Controls>
        <span data-slot="session-status" className="me-auto ps-1 text-caption text-muted-foreground">
          {status}
        </span>
        {session.kind === "running" ? (
          <>
            <Button variant="secondary" size="sm" onClick={() => stop("paused")}>
              Pause
            </Button>
            <Button variant="secondary" size="sm" onClick={() => stop("ended")}>
              End
            </Button>
          </>
        ) : session.kind === "stopped" && session.how === "paused" ? (
          <>
            <Button variant="secondary" size="sm" onClick={resume}>
              Resume
            </Button>
            <Button variant="secondary" size="sm" onClick={() => stop("ended")}>
              End
            </Button>
          </>
        ) : (
          <Button variant="secondary" size="sm" onClick={start}>
            New session
          </Button>
        )}
        <Button variant="secondary" size="sm" aria-pressed={showNotice} onClick={() => setShowNotice(!showNotice)}>
          {showNotice ? "Hide notice" : "Show notice"}
        </Button>
      </Controls>
    </>
  );
}

// ---------- 2 Transcript ----------

const SEED_TRANSCRIPT = 5;
const WORD_MS = 140;

function TranscriptDemo() {
  const [transcript, setTranscript] = useState(() => transcriptOf(fakeTranscript.slice(0, SEED_TRANSCRIPT)));
  const [nextLine, setNextLine] = useState(SEED_TRANSCRIPT);
  const [streaming, setStreaming] = useState(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const stream = () => {
    const line = fakeTranscript[nextLine % fakeTranscript.length];
    if (!line) return;
    const words = line.text.split(" ");
    setStreaming(true);
    setNextLine(nextLine + 1);
    timers.current = words.map((_, i) =>
      setTimeout(() => {
        const last = i === words.length - 1;
        setTranscript((t) =>
          addUpdate(t, { speaker: speakerOf(line), text: words.slice(0, i + 1).join(" "), isPartial: !last }),
        );
        if (last) setStreaming(false);
      }, WORD_MS * (i + 1)),
    );
  };
  const clear = () => {
    timers.current.forEach(clearTimeout);
    setStreaming(false);
    setTranscript({ messages: [], nextId: 0 });
  };

  return (
    <>
      <ListenGlass label="Transcript">
        <TranscriptView messages={transcript.messages} />
      </ListenGlass>
      <Controls>
        <Button variant="secondary" size="sm" disabled={streaming} onClick={stream}>
          {streaming ? "Streaming…" : "Stream the next line"}
        </Button>
        <Button variant="secondary" size="sm" onClick={clear}>
          New session
        </Button>
      </Controls>
    </>
  );
}

// ---------- 3 Live insights ----------

type InsightStage = "empty" | "waiting" | "live" | "after";
const STAGES: { value: InsightStage; label: string }[] = [
  { value: "empty", label: "Empty" },
  { value: "waiting", label: "No insight" },
  { value: "live", label: "Live" },
  { value: "after", label: "After call" },
];

function InsightsDemo() {
  const [stage, setStage] = useState<InsightStage>("live");
  const [preset, setPreset] = useState<PresetId>("sales");
  const summary: Summary =
    stage === "empty"
      ? emptySummary
      : stage === "waiting"
        ? { history: [], hasReceivedFirstText: true }
        : { history: [INSIGHTS[preset]], hasReceivedFirstText: true };
  return (
    <>
      <ListenGlass label="Live insights">
        <SummaryView summary={summary} afterCall={stage === "after"} maxHeight="max-h-[26rem]" />
      </ListenGlass>
      <Controls>
        <SegmentedControl
          size="sm"
          aria-label="Insights state"
          value={stage}
          onValueChange={(value) => setStage(STAGES.find((s) => s.value === value)?.value ?? "live")}
        >
          {STAGES.map((s) => (
            <SegmentedControlItem key={s.value} value={s.value}>
              {s.label}
            </SegmentedControlItem>
          ))}
        </SegmentedControl>
        <Select items={PRESETS} value={preset} onValueChange={(value) => value && setPreset(value)}>
          <SelectTrigger aria-label="Insight preset" className="h-6 w-auto min-w-26 ps-2 pe-1.5 text-small">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PRESETS.map((p) => (
              <SelectItem key={p.value} value={p.value}>
                {p.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Controls>
    </>
  );
}

// ---------- 4 Failure notice ----------

function FailureNoticeDemo() {
  const [value, setValue] = useState(NOTICE_ITEMS[0]!.value);
  const group = NOTICE_GROUPS.find((g) => g.items.some((item) => item.value === value)) ?? NOTICE_GROUPS[0]!;
  const variant = NOTICE_ITEMS.find((item) => item.value === value) ?? NOTICE_ITEMS[0]!;
  const items = NOTICE_ITEMS.map((item) => ({ value: item.value, label: `${item.value.split(":")[0]} · ${item.label}` }));
  return (
    <>
      <ListenGlass label="Failure notice" className="flex flex-col gap-2 p-3">
        <p data-slot="notice-where" className="px-0.5 text-caption text-muted-foreground">
          {group.where}
        </p>
        <NoticeRow key={value} notice={variant.notice} />
      </ListenGlass>
      <Controls>
        <Select items={items} value={value} onValueChange={(v) => v && setValue(v)}>
          <SelectTrigger aria-label="Failure" className="h-7 w-full text-small">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {NOTICE_GROUPS.map((g, i) => (
              <SelectGroup key={g.label}>
                {i > 0 ? <SelectSeparator /> : null}
                <SelectGroupLabel>{g.label}</SelectGroupLabel>
                {g.items.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectGroup>
            ))}
          </SelectContent>
        </Select>
      </Controls>
    </>
  );
}

export const listenSections: Section[] = [
  {
    id: "listen-window",
    title: "Listen window",
    note: "Mirrors src/renderer/listen/listen.tsx and listen-state.ts: hover Copy for its label; pause and end look the same there.",
    desktopBare: true,
    desktop: () => <ListenWindowDemo />,
  },
  {
    id: "transcript",
    title: "Transcript",
    note: "Mirrors src/renderer/listen/transcript-view.tsx and transcript-state.ts; the real app shows no timestamps or speaker names.",
    desktopBare: true,
    desktop: () => <TranscriptDemo />,
  },
  {
    id: "insights",
    title: "Live insights",
    note: "Mirrors src/renderer/listen/summary-view.tsx, summary-state.ts and src/shared/summary-prompts.ts.",
    desktopBare: true,
    desktop: () => <InsightsDemo />,
  },
  {
    id: "failure-notice",
    title: "Failure notice",
    note: "Mirrors src/renderer/shared/failure-notice.tsx and agent-failure.ts, placed by ask.tsx and listen.tsx.",
    desktopBare: true,
    desktop: () => <FailureNoticeDemo />,
  },
];
