import { SessionIdSchema } from "@desktop/shared/session-id";
import type {
  MemoryDesktop,
  SessionContent,
} from "@desktop-tests/support/memory-dashboard-data";
import { FIXTURE_NOW } from "./dataset";

type Session = MemoryDesktop["sessions"][number];
type Transcript = SessionContent["transcripts"][number];
type AiMessage = SessionContent["ai_messages"][number];
type Summary = NonNullable<SessionContent["summary"]>;
type Insight = NonNullable<SessionContent["insights"]>[number];

const UID = "dev_user";
const HOUR = 3600;

const user = (displayName: string): NonNullable<MemoryDesktop["user"]> => ({
  uid: UID,
  display_name: displayName,
  email: "bartholomew.fitzgerald@northwind-industries-holdings.example.com",
  plan: null,
});

const session = ({
  key,
  title,
  type,
  startedAt,
  minutes,
}: {
  key: string;
  title: string | null;
  type: "listen" | "ask";
  startedAt: number | null;
  minutes: number | null;
}): Session => ({
  id: SessionIdSchema.parse(`worst-${key}`),
  uid: UID,
  title,
  session_type: type,
  started_at: startedAt,
  ended_at:
    startedAt === null || minutes === null ? null : startedAt + minutes * 60,
  updated_at: startedAt,
});

const transcriptLines = ({
  owner,
  lines,
}: {
  owner: Session;
  lines: { speaker: string | null; text: string | null }[];
}): Transcript[] =>
  lines.map((line, index) => {
    const at = (owner.started_at ?? FIXTURE_NOW) + index * 5;
    return {
      id: `${owner.id}-tr-${index}`,
      session_id: owner.id,
      start_at: at,
      end_at: at + 4,
      speaker: line.speaker,
      lang: null,
      text: line.text,
      created_at: at,
    };
  });

const askTurns = ({
  owner,
  turns,
}: {
  owner: Session;
  turns: { role: "user" | "assistant"; content: string }[];
}): AiMessage[] =>
  turns.map((turn, index) => {
    const at = (owner.started_at ?? FIXTURE_NOW) + 30 + index * 20;
    return {
      id: `${owner.id}-ai-${index}`,
      session_id: owner.id,
      sent_at: at,
      role: turn.role,
      content: turn.content,
      tokens: null,
      model: null,
      created_at: at,
    };
  });

const summaryOf = ({
  owner,
  tldr,
  keyPoints,
  actions,
}: {
  owner: Session;
  tldr: string | null;
  keyPoints: unknown;
  actions: unknown;
}): Summary => ({
  session_id: owner.id,
  generated_at: owner.ended_at,
  model: "comprehensive_summary",
  tokens_used: null,
  text: tldr,
  tldr,
  bullet_json: JSON.stringify(keyPoints),
  action_json: JSON.stringify(actions),
  updated_at: owner.ended_at,
});

const STAGING_URL =
  "https://staging.northwind-industries-holdings.example.com/api/v2/workspaces/acme/projects/q3-launch/deployments/9f8e7d6c-5b4a-4c3d-8e2f-1a0b9c8d7e6f/logs?tab=errors&filter=unresolved";

const STACK_TRACE = [
  "TypeError: Cannot read properties of undefined (reading 'map')",
  "    at renderInvoiceLines (/Users/aleksandra.wisniewska-kowalczyk/projects/northwind-industries-holdings/apps/billing-dashboard/src/features/invoices/components/InvoiceLineItemsTable.tsx:142:37)",
  "    at processChild (/Users/aleksandra.wisniewska-kowalczyk/projects/northwind-industries-holdings/node_modules/.pnpm/react-dom@19.3.1_react@19.3.1/node_modules/react-dom/cjs/react-dom-server.node.development.js:3043:14)",
].join("\n");

const LONG_ANSWER = [
  "The 502 comes from the load balancer timing out before the new pods pass their readiness probe. You can see it in the deploy logs:",
  "",
  `[${STAGING_URL}](${STAGING_URL})`,
  "",
  `Or open it directly: ${STAGING_URL}`,
  "",
  "The probe calls `/api/v2/health/readiness?include=database,redis,object-storage,feature-flags,billing-provider` and each check waits on the database pool.",
  "",
  "### Fix",
  "",
  "1. Raise `initialDelaySeconds` so the pod has time to warm its pool.",
  "2. Point the probe at a cheaper endpoint.",
  "",
  "```yaml",
  "readinessProbe:",
  "  httpGet: { path: /api/v2/health/readiness?include=database,redis,object-storage,feature-flags,billing-provider, port: 8080 }",
  "  initialDelaySeconds: 45",
  "  periodSeconds: 10",
  "  timeoutSeconds: 5",
  "  failureThreshold: 6",
  "  successThreshold: 1",
  "```",
  "",
  "```",
  "kubectl -n northwind-industries-holdings-staging rollout status deployment/billing-dashboard-api-gateway-with-readiness-probe --timeout=600s",
  "```",
  "",
  "| Probe | Path | Timeout |",
  "| --- | --- | --- |",
  "| readiness | `/api/v2/health/readiness?include=database,redis,object-storage` | 5s |",
  "| liveness | `/api/v2/health/liveness` | 2s |",
  "",
  "> Note: **don't** remove the probe; the rollout would then send traffic to cold pods.",
].join("\n");

const MONOLOGUE =
  "So to recap where we are with the Q3 launch, the billing migration is mostly done but we still have about fourteen enterprise accounts on the legacy invoicing system, and three of them, Northwind, Contoso and Fabrikam, have custom contracts with annual prepayments that the new system doesn't model yet, so finance wants us to hold those until the October close, which pushes the full cutover to the second week of November at the earliest, and that's assuming legal signs off on the data residency addendum for the EU customers before then, which honestly I'm not sure they will because Aleksandra is out for two weeks and she's the only one who has the full context on the Frankfurt region requirements.";

const meetingLines = (count: number) =>
  Array.from({ length: count }, (_, index) => {
    const mine = index % 3 !== 1;
    if (index === 2) return { speaker: "Them", text: MONOLOGUE };
    if (index === 4) return { speaker: null, text: "Can everyone hear me?" };
    if (index === 6) return { speaker: "Them", text: "Yes." };
    if (index === 8) {
      return { speaker: "Me", text: `I'll paste the link: ${STAGING_URL}` };
    }
    return {
      speaker: mine ? "Me" : "Them",
      text: mine
        ? `Point ${index + 1}: the rollout plan for Frankfurt needs sign-off from legal before we move the EU workspaces.`
        : `Agreed. I'll check with Đặng Thị Ngọc Hân and Konstantin Oberhauser-Wettstein on line ${index + 1}.`,
    };
  });

const insight = ({
  owner,
  round,
  summary,
  actions,
}: {
  owner: Session;
  round: number;
  summary: string[];
  actions: string[];
}): Insight => {
  const payload = { summary, actions, followUps: [], sections: [] };
  return {
    id: `${owner.id}-insight-${round}`,
    session_id: owner.id,
    analysis_round: round,
    payload_json: JSON.stringify(payload),
    created_at: (owner.started_at ?? FIXTURE_NOW) + round * 60,
    payload,
  };
};

export const worstState = (): MemoryDesktop => {
  const at = (hoursAgo: number) => FIXTURE_NOW - hoursAgo * HOUR;
  const longTitle = session({
    key: "m1",
    title:
      "Q3 Platform Infrastructure Roadmap Review with Northwind Industries Holdings: Pricing, Migration Timeline and EU Data Residency Follow-up",
    type: "listen",
    startedAt: at(1),
    minutes: 94,
  });
  const untitled = session({
    key: "m2",
    title: null,
    type: "listen",
    startedAt: at(2),
    minutes: 1,
  });
  const live = session({
    key: "m3",
    title: "Session @ 3:45:12 PM",
    type: "listen",
    startedAt: at(3),
    minutes: null,
  });
  const liveNoInsights = session({
    key: "m4",
    title: "Q",
    type: "listen",
    startedAt: at(4),
    minutes: null,
  });
  const blankSummary = session({
    key: "m5",
    title:
      "Datenschutzgrundverordnungsumsetzungsbesprechung mit der Rechtsabteilung",
    type: "listen",
    startedAt: at(5),
    minutes: 52,
  });
  const whitespace = session({
    key: "m6",
    title: "   ",
    type: "listen",
    startedAt: at(6),
    minutes: 30,
  });
  const noDate = session({
    key: "m7",
    title: "Đánh giá tiến độ dự án với Đặng Thị Ngọc Hân",
    type: "listen",
    startedAt: null,
    minutes: null,
  });
  const meetings: Session[] = [
    longTitle,
    untitled,
    live,
    liveNoInsights,
    blankSummary,
    whitespace,
    noDate,
    session({
      key: "m8",
      title: "与王秀英讨论第三季度产品路线图和发布计划",
      type: "listen",
      startedAt: at(8),
      minutes: 45,
    }),
    session({
      key: "m9",
      title: "مراجعة خطة الربع الثالث مع نور الهدى عبد الرحمن",
      type: "listen",
      startedAt: at(9),
      minutes: 45,
    }),
    session({
      key: "m10",
      title: "🚀 Launch retro with 👩🏽‍💻 Priya",
      type: "listen",
      startedAt: at(10),
      minutes: 45,
    }),
    session({
      key: "m11",
      title: "**Q3 Pricing** & <Enterprise> bundles",
      type: "listen",
      startedAt: at(11),
      minutes: 45,
    }),
    session({
      key: "m12",
      title: "Christopher Alexander Montgomery III / Seán O'Brien-Ó Súilleabháin",
      type: "listen",
      startedAt: at(24 * 400),
      minutes: null,
    }),
  ];

  const urlQuestion = session({
    key: "q1",
    title: `Why does ${STAGING_URL} return 502 after the deploy`,
    type: "ask",
    startedAt: at(1.5),
    minutes: null,
  });
  const noAnswer = session({
    key: "q2",
    title: null,
    type: "ask",
    startedAt: null,
    minutes: null,
  });
  const stackQuestion = session({
    key: "q3",
    title:
      "Fix this: TypeError: Cannot read properties of undefined (reading 'map') at",
    type: "ask",
    startedAt: at(2.5),
    minutes: null,
  });
  const shortQuestion = session({
    key: "q4",
    title: "Why?",
    type: "ask",
    startedAt: at(3.5),
    minutes: null,
  });
  const questions = [urlQuestion, noAnswer, stackQuestion, shortQuestion];

  const meetingQa = askTurns({
    owner: longTitle,
    turns: [
      {
        role: "user",
        content: `Why does ${STAGING_URL} return 502 after the deploy?`,
      },
      { role: "assistant", content: LONG_ANSWER },
      { role: "user", content: STACK_TRACE },
      {
        role: "assistant",
        content:
          "`invoice.lineItems` is `undefined` for invoices migrated from the legacy system. Guard it: `(invoice.lineItems ?? []).map(renderInvoiceLine)`.",
      },
      { role: "user", content: "And the follow-up email to Northwind?" },
    ],
  });

  return {
    user: user(""),
    sessions: [...meetings, ...questions],
    live: live.id,
    content: {
      [longTitle.id]: {
        transcripts: transcriptLines({
          owner: longTitle,
          lines: meetingLines(40),
        }),
        ai_messages: meetingQa,
        summary: summaryOf({
          owner: longTitle,
          tldr: `Billing cutover moves to mid-November; the 502s on staging (${STAGING_URL}) come from the readiness probe and are fixed by raising its initial delay.`,
          keyPoints: [
            "Fourteen enterprise accounts are still on legacy invoicing; Northwind, Contoso and Fabrikam have annual prepayments the new system does not model yet.",
            `Deploy logs: ${STAGING_URL}`,
            "EU data residency addendum (Frankfurt region) waits on legal.",
          ],
          actions: [
            "Aleksandra Wiśniewska-Kowalczyk: send the data residency addendum to legal",
            "Raise initialDelaySeconds on billing-dashboard-api-gateway-with-readiness-probe",
          ],
        }),
      },
      [untitled.id]: {
        transcripts: transcriptLines({
          owner: untitled,
          lines: [{ speaker: "Me", text: "Testing, one, two." }],
        }),
        summary: null,
      },
      [live.id]: {
        transcripts: transcriptLines({
          owner: live,
          lines: meetingLines(6),
        }),
        insights: [
          insight({
            owner: live,
            round: 1,
            summary: ["Frankfurt rollout needs legal sign-off"],
            actions: [`Check ${STAGING_URL}`],
          }),
          insight({
            owner: live,
            round: 2,
            summary: [
              "Frankfurt rollout needs legal sign-off",
              "Cutover moves to November",
            ],
            actions: [],
          }),
        ],
      },
      [liveNoInsights.id]: {},
      [blankSummary.id]: {
        transcripts: transcriptLines({
          owner: blankSummary,
          lines: meetingLines(8),
        }),
        summary: summaryOf({
          owner: blankSummary,
          tldr: null,
          keyPoints: [
            { topic: "DSGVO", details: "Verarbeitungsverzeichnis" },
          ],
          actions: [],
        }),
      },
      [whitespace.id]: {
        transcripts: transcriptLines({
          owner: whitespace,
          lines: meetingLines(3),
        }),
      },
      [noDate.id]: {},
      [urlQuestion.id]: {
        ai_messages: askTurns({
          owner: urlQuestion,
          turns: [
            {
              role: "user",
              content: `Why does ${STAGING_URL} return 502 after the deploy?`,
            },
            { role: "assistant", content: LONG_ANSWER },
          ],
        }),
      },
      [noAnswer.id]: {
        ai_messages: askTurns({
          owner: noAnswer,
          turns: [
            {
              role: "user",
              content: "Summarize the last meeting with Northwind",
            },
          ],
        }),
      },
      [stackQuestion.id]: {
        ai_messages: askTurns({
          owner: stackQuestion,
          turns: [
            { role: "user", content: `Fix this:\n${STACK_TRACE}` },
            {
              role: "assistant",
              content:
                "`invoice.lineItems` is `undefined` for invoices migrated from the legacy system. Guard it: `(invoice.lineItems ?? []).map(renderInvoiceLine)`.",
            },
          ],
        }),
      },
      [shortQuestion.id]: {
        ai_messages: askTurns({
          owner: shortQuestion,
          turns: [
            { role: "user", content: "Why?" },
            { role: "assistant", content: "Because." },
          ],
        }),
      },
    },
  };
};

export const oneState = (): MemoryDesktop => {
  const meeting = session({
    key: "one-meeting",
    title: "Intro call",
    type: "listen",
    startedAt: FIXTURE_NOW - HOUR,
    minutes: 1,
  });
  const question = session({
    key: "one-question",
    title: "What is a readiness probe?",
    type: "ask",
    startedAt: FIXTURE_NOW - 2 * HOUR,
    minutes: null,
  });
  return {
    user: user("Jo"),
    sessions: [meeting, question],
    content: {
      [meeting.id]: {
        transcripts: transcriptLines({
          owner: meeting,
          lines: [{ speaker: "Them", text: "Hi, can you hear me?" }],
        }),
        ai_messages: askTurns({
          owner: meeting,
          turns: [
            { role: "user", content: "Who is on the call?" },
            { role: "assistant", content: "One other speaker." },
          ],
        }),
        summary: summaryOf({
          owner: meeting,
          tldr: "A one-minute sound check.",
          keyPoints: ["Audio works"],
          actions: ["Book the real call"],
        }),
      },
      [question.id]: {
        ai_messages: askTurns({
          owner: question,
          turns: [
            { role: "user", content: "What is a readiness probe?" },
            {
              role: "assistant",
              content: "A check that tells the load balancer a pod can serve.",
            },
          ],
        }),
      },
    },
  };
};

const HUGE_COUNT = 1284;
const HUGE_LINES = 1500;

export const hugeState = (): MemoryDesktop => {
  const meetings = Array.from({ length: HUGE_COUNT }, (_, index) =>
    session({
      key: `huge-m${index}`,
      title: `Weekly sync #${HUGE_COUNT - index}`,
      type: "listen",
      startedAt: FIXTURE_NOW - (index + 1) * 6 * HOUR,
      minutes: index === 0 ? 125 : 45,
    }),
  );
  const questions = Array.from({ length: HUGE_COUNT }, (_, index) =>
    session({
      key: `huge-q${index}`,
      title: `How do I roll back deployment ${HUGE_COUNT - index}?`,
      type: "ask",
      startedAt: FIXTURE_NOW - (index + 1) * 6 * HOUR - HOUR,
      minutes: null,
    }),
  );
  const [first] = meetings;
  const content: MemoryDesktop["content"] = Object.fromEntries(
    questions.map((question) => [
      question.id,
      {
        ai_messages: askTurns({
          owner: question,
          turns: [
            { role: "user", content: question.title ?? "" },
            { role: "assistant", content: "Run `kubectl rollout undo`." },
          ],
        }),
      },
    ]),
  );
  if (first) {
    content[first.id] = {
      transcripts: transcriptLines({
        owner: first,
        lines: meetingLines(HUGE_LINES),
      }),
      ai_messages: askTurns({
        owner: first,
        turns: Array.from({ length: 80 }, (_, index) => ({
          role: index % 2 === 0 ? "user" : "assistant",
          content:
            index % 2 === 0
              ? `Question ${index / 2 + 1}: what did they say about Frankfurt?`
              : "They need legal sign-off before the EU workspaces move.",
        })),
      }),
      summary: summaryOf({
        owner: first,
        tldr: "A two-hour planning call.",
        keyPoints: Array.from(
          { length: 25 },
          (_, index) => `Key point ${index + 1} about the Frankfurt rollout`,
        ),
        actions: Array.from(
          { length: 25 },
          (_, index) => `Action ${index + 1}: follow up with legal`,
        ),
      }),
    };
  }
  return {
    user: user("Aleksandra Wiśniewska-Kowalczyk"),
    sessions: [...meetings, ...questions],
    content,
  };
};
