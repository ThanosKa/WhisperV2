// The Kosmos agent components set up as Whisper's Ask would use them. Ask's real states:
// src/shared/ask-thread.ts (activity thinking, web_search, web_fetch, conversation search) and
// src/renderer/ask/ask-state.ts (labels "Thinking…", "Searching the web…", "AI Response").
import { Brain, Globe, Sparkles } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { askModels } from "@proto/fake/content";
import { AssistantMessage, Citation, type Source } from "@proto/ui/assistant-message";
import { Button } from "@proto/ui/button";
import { ModelSelect } from "@proto/ui/model-select";
import { PlanChecklist, type PlanStep } from "@proto/ui/plan-checklist";
import { PromptComposer } from "@proto/ui/prompt-composer";
import { Reasoning } from "@proto/ui/reasoning";
import { SegmentedControl, SegmentedControlItem } from "@proto/ui/segmented-control";
import { Shimmer } from "@proto/ui/shimmer";
import { ToolCall } from "@proto/ui/tool-call";
import { useNotify } from "./column";

const question = "Daniel says Northwind just opened a UK office. Is that right?";

// Sample text: /api/agent sends `thinking` with no text today, so Whisper would show only the label.
const reasoningText =
  "Daniel mentioned a UK office a minute ago. The transcript does not say when it opened, so I should check the web before Alex repeats it. Then tie it back to the December pilot on the UK entity.";

const sources: Source[] = [
  { id: "1", title: "Northwind opens London office", url: "https://news.northwind.example/london-office", domain: "news.northwind.example" },
  { id: "2", title: "Northwind Logistics: UK careers", url: "https://careers.northwind.example/uk", domain: "careers.northwind.example" },
];

const answerText =
  "Yes. Northwind opened a London office in October, and it is hiring for about 40 roles. Use it: the December pilot on the UK entity fits their new setup, so Daniel sees the close drop before budgets lock in mid-January.";

const models = askModels.map((m) => ({ id: m.value, name: m.label }));

// ---------- one Ask turn, played over time ----------

const TICK = 60;
const REASONING_PER_TICK = 6;
const ANSWER_PER_TICK = 5;
const SEARCH_TICKS = 25;
const thinkTicks = Math.ceil(reasoningText.length / REASONING_PER_TICK) + 5;
const answerStart = thinkTicks + SEARCH_TICKS;
const doneTick = answerStart + Math.ceil(answerText.length / ANSWER_PER_TICK);

type Phase = "thinking" | "searching" | "answering" | "done";

function useAskTurn() {
  const [tick, setTick] = useState(0);
  const [stoppedAt, setStoppedAt] = useState<number | null>(null);
  const at = stoppedAt ?? tick;
  const phase: Phase =
    stoppedAt !== null ? "done" : at < thinkTicks ? "thinking" : at < answerStart ? "searching" : at < doneTick ? "answering" : "done";

  useEffect(() => {
    if (stoppedAt !== null || tick >= doneTick) return;
    const timer = window.setTimeout(() => setTick((t) => t + 1), TICK);
    return () => window.clearTimeout(timer);
  }, [tick, stoppedAt]);

  return {
    phase,
    stopped: stoppedAt !== null,
    searched: at >= thinkTicks,
    reasoning: reasoningText.slice(0, Math.min(at, thinkTicks) * REASONING_PER_TICK),
    answer: answerText.slice(0, Math.max(0, at - answerStart) * ANSWER_PER_TICK),
    replay: () => {
      setStoppedAt(null);
      setTick(0);
    },
    stop: () => setStoppedAt(tick),
  };
}

const ThoughtMs = thinkTicks * TICK;
const SearchMs = SEARCH_TICKS * TICK;

function AnswerBody({ text, cite }: { text: string; cite: boolean }) {
  return (
    <p>
      {text}
      {cite ? (
        <>
          <Citation n={1} source={sources[0] as Source} />
          <Citation n={2} source={sources[1] as Source} />
        </>
      ) : null}
    </p>
  );
}

function SourceList() {
  return (
    <ul className="flex flex-col gap-1 rounded-lg bg-muted px-3 py-2 text-small">
      {sources.map((s) => (
        <li key={s.id} className="flex min-w-0 items-center gap-2">
          <Globe aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
          <a href={s.url} onClick={(event) => event.preventDefault()} className="truncate hover:underline">
            {s.title}
          </a>
          <span className="ms-auto shrink-0 text-caption text-muted-foreground">{s.domain}</span>
        </li>
      ))}
    </ul>
  );
}

function WebSearch({ running }: { running: boolean }) {
  return (
    <ToolCall
      name="web_search"
      title={running ? "Searching the web…" : "Searched the web"}
      icon={Globe}
      status={running ? "running" : "done"}
      durationMs={running ? undefined : SearchMs}
    >
      {running ? undefined : <SourceList />}
    </ToolCall>
  );
}

/** Ask's header label: Thinking while it waits for text, AI Response once text arrives. */
function AskLabel({ waiting }: { waiting: boolean }) {
  return (
    <span className="flex items-center gap-1.5 text-small font-medium">
      {waiting ? <Brain aria-hidden className="size-4 text-primary" /> : <Sparkles aria-hidden className="size-4 text-primary" />}
      {waiting ? <Shimmer>Thinking…</Shimmer> : "AI Response"}
    </span>
  );
}

function FeedbackNote() {
  return <p className="text-caption text-muted-foreground">Thumbs greyed: not used. Ask has no answer feedback, and Kosmos always shows them.</p>;
}

// ---------- assembled ----------

export function DesktopAskThread() {
  const notify = useNotify();
  const turn = useAskTurn();
  const waiting = turn.phase === "thinking" || turn.phase === "searching";
  return (
    <div data-ask-thread className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <AskLabel waiting={waiting} />
        <Button variant="ghost" size="sm" onClick={turn.replay}>
          Replay
        </Button>
      </div>
      <AssistantMessage role="user">{question}</AssistantMessage>
      <Reasoning status={turn.phase === "thinking" ? "thinking" : "done"} durationMs={ThoughtMs}>
        {turn.reasoning}
      </Reasoning>
      {turn.searched ? <WebSearch running={turn.phase === "searching"} /> : null}
      {turn.phase === "answering" || turn.phase === "done" ? (
        <AssistantMessage
          author={{ name: "Whisper" }}
          model="Claude Sonnet"
          status={turn.phase === "answering" ? "streaming" : "done"}
          sources={turn.phase === "done" && !turn.stopped ? sources : undefined}
          copyText={turn.answer}
          onCopy={() => notify.message("Answer copied")}
          onRetry={turn.replay}
          className="ask-feedback-unused"
        >
          <AnswerBody text={turn.answer} cite={turn.phase === "done" && !turn.stopped} />
          {turn.stopped ? <p className="text-caption text-muted-foreground">Stopped.</p> : null}
        </AssistantMessage>
      ) : null}
      <PromptComposer
        placeholder="Ask about the call"
        models={models}
        defaultModel="sonnet"
        status={turn.phase === "done" ? "idle" : "streaming"}
        onSubmit={(message) => {
          notify.message("Question sent", message.text);
          turn.replay();
        }}
        onStop={turn.stop}
      />
    </div>
  );
}

export function DashboardAskThread() {
  const notify = useNotify();
  return (
    <div className="flex flex-col gap-3">
      <p className="text-caption text-muted-foreground">Saved question, read in My Activity. No composer: the dashboard does not ask.</p>
      <AssistantMessage role="user" time="Today, 14:41">
        {question}
      </AssistantMessage>
      <Reasoning status="done" durationMs={ThoughtMs} />
      <WebSearch running={false} />
      <AssistantMessage
        author={{ name: "Whisper" }}
        model="Claude Sonnet"
        status="done"
        sources={sources}
        copyText={answerText}
        onCopy={() => notify.message("Answer copied")}
        className="ask-feedback-unused"
      >
        <AnswerBody text={answerText} cite />
      </AssistantMessage>
    </div>
  );
}

// ---------- one component each ----------

export function DesktopReasoning() {
  const [status, setStatus] = useState<"thinking" | "done">("thinking");
  const [text, setText] = useState("");
  useEffect(() => {
    if (status !== "thinking") return;
    if (text.length >= reasoningText.length) {
      const timer = window.setTimeout(() => setStatus("done"), 400);
      return () => window.clearTimeout(timer);
    }
    const timer = window.setTimeout(() => setText(reasoningText.slice(0, text.length + REASONING_PER_TICK)), TICK);
    return () => window.clearTimeout(timer);
  }, [status, text]);
  return (
    <div className="flex flex-col gap-2">
      <Reasoning key={status === "thinking" && text === "" ? "restart" : "run"} status={status} durationMs={ThoughtMs}>
        {text}
      </Reasoning>
      <Row>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => {
            setText("");
            setStatus("thinking");
          }}
        >
          Think again
        </Button>
      </Row>
      <p className="text-caption text-muted-foreground">The text is a sample: Ask's `thinking` event carries none today, so Whisper shows the row alone.</p>
    </div>
  );
}

export function DashboardReasoning() {
  return (
    <div className="flex flex-col gap-2">
      <Reasoning status="done" durationMs={ThoughtMs} />
      <Reasoning status="done" durationMs={ThoughtMs} defaultOpen>
        {reasoningText}
      </Reasoning>
    </div>
  );
}

export function DesktopToolCall() {
  const [running, setRunning] = useState(true);
  useEffect(() => {
    if (!running) return;
    const timer = window.setTimeout(() => setRunning(false), 1500);
    return () => window.clearTimeout(timer);
  }, [running]);
  return (
    <div className="flex flex-col gap-2">
      <WebSearch running={running} />
      <ToolCall name="web_fetch" title="Read a page" icon={Globe} status="done" durationMs={900} />
      <Row>
        <Button variant="secondary" size="sm" onClick={() => setRunning(true)}>
          Search again
        </Button>
      </Row>
    </div>
  );
}

export function DashboardToolCall() {
  return (
    <div className="flex flex-col gap-2">
      <WebSearch running={false} />
      <ToolCall name="search_conversations" title="Searched your conversations" status="done" durationMs={400} />
    </div>
  );
}

export function DesktopAnswer() {
  const notify = useNotify();
  const [attempt, setAttempt] = useState(0);
  return (
    <div className="flex flex-col gap-3">
      <AssistantMessage role="user">What should I say next?</AssistantMessage>
      <AssistantMessage
        key={attempt}
        author={{ name: "Whisper" }}
        model="Claude Sonnet"
        status="done"
        sources={sources}
        copyText={answerText}
        onCopy={() => notify.message("Answer copied")}
        onRetry={() => {
          setAttempt((n) => n + 1);
          notify.message("Asking again");
        }}
        className="ask-feedback-unused"
      >
        <AnswerBody text={answerText} cite />
      </AssistantMessage>
      <AssistantMessage author={{ name: "Whisper" }} status="error" error="Whisper could not reach the server. Send your question again." onRetry={() => notify.message("Asking again")}>
        {""}
      </AssistantMessage>
      <FeedbackNote />
    </div>
  );
}

export function DashboardAnswer() {
  const notify = useNotify();
  return (
    <div className="flex flex-col gap-3">
      <AssistantMessage role="user" time="Yesterday, 16:10">
        What is the volume discount past 50 seats?
      </AssistantMessage>
      <AssistantMessage
        author={{ name: "Whisper" }}
        model="Claude Sonnet"
        status="done"
        copyText="Past 50 seats the volume price applies."
        onCopy={() => notify.message("Answer copied")}
        className="ask-feedback-unused"
      >
        <p>
          Past 50 seats the volume price applies, about 18% lower per seat than the team tier. Mention it now: they expect 60 agents by summer.
        </p>
      </AssistantMessage>
      <FeedbackNote />
    </div>
  );
}

export function DesktopComposer() {
  const notify = useNotify();
  const [status, setStatus] = useState<"idle" | "streaming">("idle");
  return (
    <div className="flex flex-col gap-2">
      <PromptComposer
        placeholder="Ask about the call"
        models={models}
        defaultModel="sonnet"
        status={status}
        onSubmit={(message) => {
          setStatus("streaming");
          notify.message("Question sent", message.text);
          window.setTimeout(() => setStatus("idle"), 1800);
        }}
        onStop={() => setStatus("idle")}
      />
      <p className="text-caption text-muted-foreground">Submit to see Stop for a moment. The model menu sits in the bar.</p>
    </div>
  );
}

export function DesktopModelSelect() {
  const [model, setModel] = useState("sonnet");
  return <ModelSelect models={models} value={model} onValueChange={setModel} />;
}

export function DesktopShimmer() {
  const [activity, setActivity] = useState("thinking");
  const label = { thinking: "Thinking…", web_search: "Searching the web…", web_fetch: "Reading a page…", conversations: "Searching your conversations…" }[activity];
  return (
    <div className="flex flex-col gap-3 text-small">
      <span className="flex items-center gap-2 font-medium">
        <Brain aria-hidden className="size-4 text-primary" />
        <Shimmer>{label ?? ""}</Shimmer>
      </span>
      <SegmentedControl aria-label="Ask activity" value={activity} onValueChange={(value) => setActivity(String(value))} size="sm">
        <SegmentedControlItem value="thinking">Thinking</SegmentedControlItem>
        <SegmentedControlItem value="web_search">Web</SegmentedControlItem>
        <SegmentedControlItem value="web_fetch">Page</SegmentedControlItem>
        <SegmentedControlItem value="conversations">History</SegmentedControlItem>
      </SegmentedControl>
    </div>
  );
}

const planSteps: PlanStep[] = [
  { id: "read", label: "Read the last two minutes of the call", status: "done" },
  { id: "search", label: "Search the web for Northwind's UK office", status: "running" },
  { id: "draft", label: "Draft what to say next", status: "pending" },
];

export function NotUsedPlan() {
  return (
    <div data-not-used className="flex flex-col gap-2">
      <span className="self-start rounded-full bg-muted px-2 py-0.5 text-caption font-medium text-muted-foreground">Not used</span>
      <div className="pointer-events-none opacity-45 grayscale" aria-hidden>
        <PlanChecklist title="Answer Daniel's question" steps={planSteps} />
      </div>
    </div>
  );
}

function Row({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-2">{children}</div>;
}
