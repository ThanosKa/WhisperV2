import type { AiSettingsResult } from "@/shared/agent-contract";
import {
  AskChatIdSchema,
  type AskScreenshot,
  type AskState,
  type AskStep,
  type AskTurn,
} from "@/shared/ask-thread";
import type { Credits } from "@/shared/credits";
import type { ListenState } from "@/shared/ipc-channels";
import type { UserState } from "@/shared/ipc-types";
import type { PlanName } from "@/shared/plan";

export const DATA_SETS = [
  "demo",
  "worst",
  "empty",
  "one",
  "picker-failed",
] as const;
export type DataSet = (typeof DATA_SETS)[number];

export const DATA_SET_LABELS: Record<DataSet, string> = {
  demo: "Demo",
  worst: "Worst case",
  empty: "Empty",
  one: "One",
  "picker-failed": "Failed",
};

export const dataSetOf = (value: string | null): DataSet =>
  DATA_SETS.find((set) => set === value) ?? "demo";

const ALL_MODELS: AiSettingsResult = {
  kind: "loaded",
  settings: {
    ask: { model: "claude-sonnet-5-6", effort: "medium" },
    listen: { model: "claude-haiku-5-5", effort: "low" },
    allowedModels: [
      "claude-fable-5-2",
      "claude-opus-5-6",
      "claude-sonnet-5-6",
      "claude-haiku-5-5",
    ],
  },
};

const FREE_PLAN_MODELS: AiSettingsResult = {
  kind: "loaded",
  settings: {
    ask: { model: "claude-sonnet-5-6", effort: "max" },
    listen: { model: "claude-haiku-5-5", effort: "xhigh" },
    allowedModels: ["claude-sonnet-5-6", "claude-haiku-5-5"],
  },
};

const PICKER_FAILED: AiSettingsResult = {
  kind: "failed",
  failure: { code: "network", message: "fetch failed" },
};

const LONG_URL =
  "https://console.example.com/v2/organizations/northwind-industries-holdings/projects/q3-launch/deployments/9f8e7d6c-5b4a-4c3d-8e2f-1a0b9c8d7e6f/logs?since=2026-12-14T09%3A30%3A00Z&level=error&cursor=eyJvZmZzZXQiOjEyODQsImxpbWl0Ijo1MH0";

export const LONG_PASTE = `Can you explain this error from our deploy? It started right after the call with Aleksandra Wiśniewska-Kowalczyk and nobody on the team knows what changed.

Here is the log line, copied straight from the console:

${LONG_URL}

Error: ECONNREFUSED 10.0.12.48:5432 at TCPConnectWrap.afterConnect [as oncomplete] (node:net:1611:16) — retried 12 times over 4 minutes, then the job marked itself as failed and paged the on-call rotation.

What should I tell them on the call, in two or three sentences, and what should we check first?`;

const WIDE_ANSWER = `The deploy cannot reach the database: **ECONNREFUSED** on \`10.0.12.48:5432\` means nothing is listening on Postgres's port at that address, so the job gave up after its retries.

Tell them: *"The new release points at the old database host. We're switching it back now; no data was lost."*

Check the connection string first:

\`\`\`bash
psql "postgresql://deploy_readonly:\${PGPASSWORD}@northwind-prod-db.cluster-c9xk2lq8w1ab.eu-central-1.rds.example.com:5432/northwind_production?sslmode=require&application_name=q3-launch-migration-runner"
\`\`\`

If it answers, restart the runner:

\`\`\`
make up
\`\`\`

Then compare what each environment points at:

| Environment | Host | Port | Pool size | Last successful migration | Owner |
| --- | --- | --- | --- | --- | --- |
| production | northwind-prod-db.cluster-c9xk2lq8w1ab.eu-central-1.rds.example.com | 5432 | 40 | 2026-12-11 23:58 UTC (0047_add_invoice_currency) | Aleksandra Wiśniewska-Kowalczyk |
| staging | northwind-staging-db.cluster-c9xk2lq8w1ab.eu-central-1.rds.example.com | 5432 | 10 | 2026-12-14 08:12 UTC (0048_drop_legacy_invoice_columns) | Christopher Alexander Montgomery III |
| preview | 10.0.12.48 | 5432 | 5 | never | Jo |

The file to look at is \`infrastructure/environments/production/services/q3-launch-migration-runner/config/database.connection.ts\`, and the full log is at ${LONG_URL}.`;

const EVERY_FORMAT_ANSWER = `# Q3 launch plan

We ship to **Northwind** first, then to everyone else. The numbers come from the [capacity report](https://docs.example.com/capacity/q3) and from *Monday's call* [1].

## What is left

- [x] Move the invoices to the new table
- [ ] Ask Aleksandra Wiśniewska-Kowalczyk to approve \`invoice_currency\`
- [ ] Tell support about the new limits

### Order of work

1. Turn on the flag for staging.
2. Watch the error rate for a day:
   - under 0.1% we go on
   - over 0.1% we turn it off
3. Turn it on for production.

> We said "no surprises before the board meeting", so nothing goes out on a Friday.

\`\`\`ts
type Plan = "free" | "pro" | "scale";

export async function limitFor(plan: Plan): Promise<number> {
  const limits = { free: 100, pro: 5_000, scale: 80_000 };
  return limits[plan]; // requests a minute
}
\`\`\`

| Plan | Requests a minute | Price |
| :-- | --: | --: |
| Free | 100 | $0 |
| Pro | 5,000 | $29 |
| Scale | 80,000 | $2,400 |

---

Το κείμενο στα ελληνικά έχει το ίδιο στυλ. ~~Friday~~ Monday it is.`;

const FILLER_QUESTIONS = [
  "What did they say about the renewal date?",
  "Who owns the migration on their side?",
  "Did anyone mention the budget for next quarter?",
  "What was the objection about the onboarding timeline?",
  "Summarize the last five minutes.",
  "What should I ask next?",
];

const FILLER_ANSWER = `They want the renewal moved to **March 1** so it lines up with their fiscal year, and they asked for the invoice to be split between two cost centers.

- Konstantin Oberhauser-Wettstein owns the migration and wants a written rollback plan.
- Budget is approved, but only after legal signs the data processing addendum.`;

const LONG_THINKING = Array.from(
  { length: 14 },
  (_, index) =>
    `Step ${index + 1}: I'm checking the call with Northwind Industries Holdings against the renewal thread, then comparing it with ${LONG_URL} to see whether the March 1 date still holds after legal signs the addendum.`,
).join("\n\n");

const done = ({
  id,
  question,
  text,
  thinking = "",
}: {
  id: number;
  question: string;
  text: string;
  thinking?: string;
}): AskTurn => ({
  id,
  question,
  answer: {
    kind: "done",
    text,
    thinking,
    thinkingMs: thinking === "" ? null : 3_600,
    citations: [],
    steps: [],
  },
  summarizedBefore: false,
});

const fillerTurns = (count: number): AskTurn[] =>
  Array.from({ length: count }, (_, index) =>
    done({
      id: index + 1,
      question: FILLER_QUESTIONS[index % FILLER_QUESTIONS.length] ?? "",
      text: FILLER_ANSWER,
    }),
  );

const LONG_TITLE =
  "Q3 Board Deck — FINAL (revised) v12 [approved by legal] with Northwind Industries Holdings, Christopher Alexander Montgomery III and Aleksandra Wiśniewska-Kowalczyk";

const LIVE_STEPS: AskStep[] = [
  {
    kind: "search_conversations",
    query: "Q3 Board Deck Montgomery",
    at: 0,
    failed: false,
  },
];

const WORST_STEPS: AskStep[] = [
  {
    kind: "web_search",
    query:
      "σφάλμα σύνδεσης βάσης δεδομένων connection refused 5432 μετά την αναβάθμιση σε PostgreSQL 18 σε περιβάλλον παραγωγής",
    at: 0,
    failed: false,
  },
  { kind: "web_search", query: "🙈🙈🙈", at: 0, failed: false },
  { kind: "web_fetch", url: LONG_URL, at: 0, failed: false },
  { kind: "web_fetch", url: null, at: 0, failed: true },
  { kind: "search_conversations", query: null, at: 0, failed: true },
  { kind: "read_conversation", title: LONG_TITLE, at: 0, failed: false },
];

const WORST_THREAD: AskTurn[] = [
  ...fillerTurns(35),
  done({
    id: 36,
    question: "Write the launch plan with everything we agreed.",
    text: EVERY_FORMAT_ANSWER,
    thinking: "",
  }),
  {
    id: 37,
    summarizedBefore: true,
    question: LONG_PASTE,
    answer: {
      kind: "done",
      text: WIDE_ANSWER,
      thinking: LONG_THINKING,
      thinkingMs: 754_000,
      citations: [
        {
          url: "https://www.postgresql.org/docs/current/runtime-config-connection.html#GUC-LISTEN-ADDRESSES",
          title:
            "PostgreSQL: Documentation: 18: 19.3. Connections and Authentication — listen_addresses, port, max_connections, superuser_reserved_connections",
        },
        { url: LONG_URL, title: "" },
        {
          url: "https://docs.example.com/rds/troubleshooting#connection-refused",
          title: "Troubleshooting connection refused errors",
        },
      ],
      steps: WORST_STEPS,
    },
  },
  {
    id: 38,
    summarizedBefore: false,
    question: "Assist me",
    answer: {
      kind: "failed",
      text: "Based on your screen, the failing step is",
      thinking: "I'm reading the error on screen.",
      thinkingMs: null,
      citations: [],
      steps: [],
      code: "out_of_credits",
      error: "402 Payment Required",
    },
  },
  {
    id: 39,
    summarizedBefore: false,
    question:
      "Benachrichtigungseinstellungen — where do they live in their admin console?",
    answer: {
      kind: "failed",
      text: "",
      thinking: "",
      thinkingMs: null,
      citations: [],
      steps: [],
      code: "network",
      error: "fetch failed",
    },
  },
  {
    id: 40,
    summarizedBefore: false,
    question:
      "What did Christopher Alexander Montgomery III promise about the Q3 Board Deck?",
    answer: {
      kind: "streaming",
      text: "",
      thinking: LONG_THINKING,
      thinkingMs: 754_000,
      citations: [],
      steps: LIVE_STEPS,
      activity: {
        kind: "reading_conversation",
        title:
          "Q3 Board Deck — FINAL (revised) v12 [approved by legal] with Northwind Industries Holdings, Christopher Alexander Montgomery III and Aleksandra Wiśniewska-Kowalczyk",
      },
    },
  },
];

export const PRICING_ANSWER =
  "\n\nTheir list price went up by **8%** this year [1], so the offer from the call is below the market.\n\n- You agreed on a fixed price until March 1.\n- The public plan has no fixed price.";

export const DEMO_STEPS = [
  { kind: "search_conversations", query: "pricing", at: 0, failed: false },
  { kind: "read_conversation", title: "Weekly sync", at: 0, failed: false },
  { kind: "web_search", query: "list price 2026", at: 0, failed: false },
  {
    kind: "web_fetch",
    url: "https://pricing.example.com/plans",
    at: 0,
    failed: false,
  },
] satisfies AskStep[];

const DEMO_THREAD: AskTurn[] = [
  done({
    id: 1,
    question: "What did they say about the renewal date?",
    thinking:
      "The transcript has one date for the renewal. I'll quote it and who said it.\n\n",
    text: FILLER_ANSWER,
  }),
  {
    id: 2,
    summarizedBefore: false,
    question: "What does the market say about their pricing?",
    answer: {
      kind: "done",
      text: `I'll check what you agreed first, then look it up.${PRICING_ANSWER}`,
      thinking: "",
      thinkingMs: null,
      citations: [
        {
          url: "https://pricing.example.com/plans",
          title: "Plans and pricing",
        },
      ],
      steps: DEMO_STEPS.map((step) => ({ ...step, at: 50 })),
    },
  },
];

const FAILED_THREAD: AskTurn[] = [
  {
    id: 1,
    summarizedBefore: false,
    question: "What did they promise about the renewal date?",
    answer: {
      kind: "failed",
      text: "",
      thinking: "",
      thinkingMs: null,
      citations: [],
      steps: [],
      code: "network",
      error: "fetch failed",
    },
  },
];

const ONE_THREAD: AskTurn[] = [
  done({ id: 1, question: "Assist me", text: "Yes." }),
];

export const PNG_1X1 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

export type AskFixture = {
  state: AskState;
  screenshots: AskScreenshot[];
  ai: AiSettingsResult;
  saveFails: boolean;
};

const chatId = (number: number) => AskChatIdSchema.parse(`chat-${number}`);

const SHOT_AT = Date.UTC(2026, 11, 14, 9, 41);

export const ASK_FIXTURES: Record<DataSet, AskFixture> = {
  demo: {
    state: {
      thread: DEMO_THREAD,
      chat: {
        id: chatId(1),
        ai: { model: "claude-sonnet-5-6", effort: "medium" },
        context: { tokens: 18_400, limit: 150_000 },
      },
    },
    screenshots: [],
    ai: ALL_MODELS,
    saveFails: false,
  },
  worst: {
    state: {
      thread: WORST_THREAD,
      chat: {
        id: chatId(2),
        ai: { model: "claude-fable-5-2", effort: "xhigh" },
        context: { tokens: 149_600, limit: 150_000 },
      },
    },
    screenshots: [
      {
        turnId: 38,
        screenshot: { base64: PNG_1X1, timestamp: SHOT_AT },
      },
    ],
    ai: FREE_PLAN_MODELS,
    saveFails: true,
  },
  empty: {
    state: { thread: [], chat: null },
    screenshots: [],
    ai: FREE_PLAN_MODELS,
    saveFails: true,
  },
  one: {
    state: {
      thread: ONE_THREAD,
      chat: {
        id: chatId(3),
        ai: { model: "claude-haiku-5-5", effort: "low" },
        context: { tokens: 950, limit: 95_000 },
      },
    },
    screenshots: [],
    ai: ALL_MODELS,
    saveFails: false,
  },
  "picker-failed": {
    state: {
      thread: FAILED_THREAD,
      chat: {
        id: chatId(4),
        ai: { model: "claude-sonnet-5-6", effort: "medium" },
        context: { tokens: 0, limit: 150_000 },
      },
    },
    screenshots: [],
    ai: PICKER_FAILED,
    saveFails: false,
  },
};

export type HeaderFixture = {
  user: UserState;
  credits: Credits | null;
  listen: ListenState;
  isMac: boolean;
};

const signedIn = (plan: PlanName | null): UserState => ({
  isLoggedIn: true,
  currentUser: {
    uid: "9f8e7d6c-5b4a-4c3d-8e2f-1a0b9c8d7e6f",
    displayName: "Aleksandra Wiśniewska-Kowalczyk",
    email: "bartholomew.fitzgerald@northwind-industries-holdings.example.com",
    plan: plan === null ? null : { name: plan },
  },
});

export const HEADER_FIXTURES: Record<DataSet, HeaderFixture> = {
  demo: {
    user: signedIn("pro"),
    credits: { balance: 999, grants: [] },
    listen: { status: "beforeSession" },
    isMac: true,
  },
  worst: {
    user: signedIn("free"),
    credits: { balance: 1_284_567, grants: [] },
    listen: { status: "paused" },
    isMac: false,
  },
  empty: {
    user: signedIn(null),
    credits: null,
    listen: { status: "beforeSession" },
    isMac: false,
  },
  one: {
    user: signedIn("pro_plus"),
    credits: { balance: 1, grants: [] },
    listen: { status: "inSession", resumed: false },
    isMac: true,
  },
  "picker-failed": {
    user: signedIn("ultra"),
    credits: { balance: 0, grants: [] },
    listen: { status: "paused" },
    isMac: true,
  },
};
