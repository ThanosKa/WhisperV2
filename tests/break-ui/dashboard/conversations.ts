import type { InsightPayload } from "@/main/db/conversations";
import {
  ARABIC,
  CHINESE_AND_JAPANESE,
  CODE_IN_MANY_LANGUAGES,
  CODE_ONLY,
  EMOJI,
  GREEK,
  HEADINGS_AND_LISTS,
  HEBREW,
  IMAGES,
  LINKS_AND_QUOTES,
  LONG_QUESTION,
  MATH_AND_DIAGRAM,
  RAW_HTML,
  STOPPED_IN_BOLD,
  STOPPED_IN_CODE,
  STOPPED_IN_TABLE,
  TABLE_ONLY,
  WIDE_TABLE,
} from "./markdown-samples";

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export type Turn = {
  question: string;
  answer: { kind: "done" | "interrupted"; text: string } | { kind: "none" };
};

export type Line = { speaker: "Me" | "Them"; text: string };

export type Summary = {
  tldr: string;
  text: string;
  keyPoints: string[];
  actionItems: string[];
};

type Common = { key: string; title: string | null; secondsAgo: number };

export type AskConversation = Common & { kind: "ask"; turns: Turn[] };

export type ListenConversation = Common & {
  kind: "listen";
  state: { kind: "ended"; seconds: number } | { kind: "live" };
  lines: Line[];
  questions: Turn[];
  summary: Summary | null;
  insights: InsightPayload[];
};

export type Conversation = AskConversation | ListenConversation;

const done = ({
  question,
  text,
}: {
  question: string;
  text: string;
}): Turn => ({
  question,
  answer: { kind: "done", text },
});

const stopped = ({
  question,
  text,
}: {
  question: string;
  text: string;
}): Turn => ({ question, answer: { kind: "interrupted", text } });

const them = (text: string): Line => ({ speaker: "Them", text });
const me = (text: string): Line => ({ speaker: "Me", text });

const listen = ({
  minutes = 24,
  questions = [],
  summary = null,
  ...rest
}: Common & {
  lines: Line[];
  minutes?: number;
  questions?: Turn[];
  summary?: Summary | null;
}): ListenConversation => ({
  kind: "listen",
  state: { kind: "ended", seconds: minutes * MINUTE },
  questions,
  summary,
  insights: [],
  ...rest,
});

const ask = (rest: Common & { turns: Turn[] }): AskConversation => ({
  kind: "ask",
  ...rest,
});

const PLANNING = listen({
  key: "weekly-planning",
  title: "Weekly planning",
  secondsAgo: 3 * HOUR,
  lines: [
    me("Let's go through what ships this week."),
    them("The export is ready. I still need the copy for the empty state."),
    me("I'll write it today."),
    them("Then we can release on Thursday, if the tests are green."),
  ],
  questions: [
    done({
      question: "Who writes the empty state copy?",
      text: "**You** do. You said you would write it today.",
    }),
  ],
  summary: {
    tldr: "The export ships on Thursday if the tests pass.",
    text: "The team agreed to ship the export on Thursday.",
    keyPoints: [
      "The export is ready",
      "The empty state copy is the last missing piece",
    ],
    actionItems: ["Write the empty state copy", "Tell support on Wednesday"],
  },
});

const DEBOUNCE = ask({
  key: "debounce",
  title: "Debounce a search input",
  secondsAgo: 5 * HOUR,
  turns: [
    done({
      question: "How do I debounce a search input in React?",
      text: [
        "Wait until typing stops before you search.",
        "",
        "```tsx",
        "const deferred = useDeferredValue(query);",
        "const results = useSearch(deferred);",
        "```",
        "",
        "- Keep the input itself instant.",
        "- Show the old results while the new ones load.",
      ].join("\n"),
    }),
  ],
});

export const DEMO_CONVERSATIONS: Conversation[] = [
  PLANNING,
  DEBOUNCE,
  listen({
    key: "demo-northwind",
    title: "Call with Northwind",
    secondsAgo: 2 * DAY,
    lines: [
      them("We have forty people on the support team."),
      me("How do they take notes today?"),
      them("By hand. It takes ten minutes after each call."),
    ],
    summary: {
      tldr: "Northwind writes call notes by hand and wants a demo.",
      text: "Notes take ten minutes per call.",
      keyPoints: ["Forty people in support", "Notes are written by hand"],
      actionItems: ["Show how the summary works"],
    },
  }),
  ask({
    key: "demo-reply",
    title: "Reply to Dana about the pilot",
    secondsAgo: DAY,
    turns: [
      done({
        question: "Dana asked if we can start on Monday. Write a short reply.",
        text: "Hi Dana,\n\nMonday works. I'll send the setup link on Friday.",
      }),
    ],
  }),
];

const LONG_TITLE =
  "Quarterly renewal negotiation with Northwind Industries Holdings, the night shift support leads and finance about the 2031 seat pool, response times and the data region, part 2 of 3, continued next week";

const UNBROKEN_TITLE =
  "northwind-industries-holdings/customer-notifications-service/packages/seats/src/unused-seats.integration.test.ts";

const RICH_SUMMARY: Summary = {
  tldr: "Northwind renews at **€24,000** if the *four-hour* support answer goes into the contract. Dana can sign alone below that number; above it, finance opens a new round and the date moves to March.",
  text: HEADINGS_AND_LISTS,
  keyPoints: [
    "The budget is **closed**: anything above `€24,000` needs a new approval round",
    "They use 42 of 60 seats, see [the export](https://docs.example.com/export)",
    "https://reports.example.com/organizations/northwind-industries-holdings/exports/2031/04/02/a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6",
    "Η Νυχτερινή βάρδια χρειάζεται δικές της θέσεις",
    "نور الهدى ستوقع العقد يوم الخميس",
    "Support answers took ~~two days~~ **one day** last month, and the night shift lead raised it three times, because a late answer there means that the whole shift waits until the morning before it can close a single ticket",
    'Prices in the draft still say <b>"TBD"</b> & need a check',
  ],
  actionItems: [
    "Send the offer to `bartholomew.fitzgerald@northwind-industries-holdings.example.com`",
    "**Aleksandra Wiśniewska-Kowalczyk**: confirm the data region with legal before Thursday",
    "- [ ] Ask Jo for the seat list",
    "Call.",
  ],
};

const CALL: Line[] = [
  me("Can everyone hear me?"),
  them("Yes."),
  them(
    "So the short version is that we like the product, the night shift uses it every day, and the only thing between us and a signature is that finance closed the budget in autumn, which means that anything above twenty-four thousand goes back to a committee that meets once a month, and nobody here wants to wait for that.",
  ),
  me("Understood. What would you need to sign this week?"),
  them(
    "Send it to bartholomew.fitzgerald@northwind-industries-holdings.example.com",
  ),
  them("Αν μείνει η τιμή ίδια, υπογράφω σήμερα."),
  me("سأرسل العرض الجديد قبل نهاية اليوم."),
  them("没有使用的席位可以转入共享池吗？"),
  me("  "),
  them("<unk> [laughs] The invoice said <b>TBD</b> & nobody noticed 😅"),
];

const longCall = (count: number): Line[] =>
  Array.from({ length: count }, (_, index) => {
    const line = CALL[index % CALL.length];
    return line === undefined ? me("Yes.") : line;
  });

const MARKDOWN_CALL: Line[] = [
  me(
    "I will read my **bold note**, the *slanted one* and `pnpm check` out loud.",
  ),
  them("# Renewal plan\n## Before Friday\nThat is the title on the slide."),
  me("- Seats\n- Support\n  - Night shift\n- Data region"),
  them("1. Read the contract\n2. Ask finance\n3. Sign"),
  me(
    '```ts\nconst seats = plan.seats.filter((seat) => seat.lastUsedAt === null);\nif (seats.length > 0) {\n  await pool.add({ seats, reason: "not used in the last ninety days" });\n}\n```',
  ),
  them(
    "| Plan | Seats | Price |\n| --- | ---: | ---: |\n| Now | 40 | €24,000 |\n| Next | 55 | €31,000 |",
  ),
  me("> We never promised that.\n\nThat is what the email says."),
  them(
    "It is on [the pricing page](https://northwind.example.com/pricing) or https://northwind.example.com/contracts/2031/renewal/night-shift-support?part=2&region=eu-central",
  ),
  me("- [x] Contract read\n- [ ] Finance asked"),
  them("<script>alert(1)</script> and $E = mc^2$ and ~~two days~~ one day"),
  me("Five * three * two is thirty, and the file is called my_long_file_name."),
];

export const WORST_CONVERSATIONS: Conversation[] = [
  {
    kind: "listen",
    key: "live",
    title: null,
    secondsAgo: 12 * MINUTE,
    state: { kind: "live" },
    lines: CALL,
    questions: [],
    summary: null,
    insights: [
      {
        summary: [
          "They want **the same price** for another year",
          "The limit without a new round is `€24,000`",
        ],
        actions: ["Ask who signs", "Offer the seat pool"],
        followUps: ["Send the four-hour support promise in writing"],
        sections: [],
      },
    ],
  },
  ask({
    key: "renderer-tour",
    title: LONG_TITLE,
    secondsAgo: 40 * MINUTE,
    turns: [
      done({
        question: "Turn my notes into a renewal plan.",
        text: HEADINGS_AND_LISTS,
      }),
      done({ question: "Compare every option in a table.", text: WIDE_TABLE }),
      done({ question: LONG_QUESTION, text: CODE_IN_MANY_LANGUAGES }),
      done({ question: "Where did you find this?", text: LINKS_AND_QUOTES }),
      done({
        question: "Show the math, and draw the steps",
        text: MATH_AND_DIAGRAM,
      }),
      done({
        question: "What does <script>alert(1)</script> do in **bold**?",
        text: RAW_HTML,
      }),
      done({ question: "Add the chart", text: IMAGES }),
      done({ question: "And who decided that?", text: LINKS_AND_QUOTES }),
    ],
  }),
  listen({
    key: "rich-meeting",
    title: LONG_TITLE,
    secondsAgo: 5 * HOUR,
    minutes: 95,
    lines: longCall(180),
    questions: [
      done({
        question: "Compare every option in a table.",
        text: WIDE_TABLE,
      }),
      stopped({
        question: "Draft the reply",
        text: STOPPED_IN_BOLD,
      }),
    ],
    summary: RICH_SUMMARY,
  }),
  listen({
    key: "markdown-call",
    title: "Markdown and code in a transcript",
    secondsAgo: 20 * MINUTE,
    minutes: 5,
    lines: MARKDOWN_CALL,
  }),
  listen({
    key: "no-summary",
    title: UNBROKEN_TITLE,
    secondsAgo: 26 * HOUR,
    minutes: 1,
    lines: [
      them("Can you hear me?"),
      me("Yes, but I have to go. Let's talk tomorrow."),
    ],
  }),
  ask({
    key: "stopped",
    title: "**Stopped** answers and `half` tables",
    secondsAgo: 27 * HOUR,
    turns: [
      stopped({ question: "Write the component", text: STOPPED_IN_CODE }),
      stopped({ question: "Compare the teams", text: STOPPED_IN_TABLE }),
      stopped({ question: "Compare the contracts", text: STOPPED_IN_BOLD }),
      stopped({ question: "Say it shorter", text: "" }),
      { question: "Still there?", answer: { kind: "none" } },
    ],
  }),
  ask({
    key: "short-answers",
    title: "Jo",
    secondsAgo: 2 * DAY,
    turns: [
      done({ question: "OK?", text: "Yes." }),
      done({ question: "Only the table", text: TABLE_ONLY }),
      done({ question: "Only the code", text: CODE_ONLY }),
      done({ question: "👍🏽", text: EMOJI }),
    ],
  }),
  ask({
    key: "greek",
    title: "Περίληψη συνάντησης με τη λογίστρια για τις συνδρομές",
    secondsAgo: 2 * DAY + HOUR,
    turns: [
      done({
        question: "Γράψε μου μια περίληψη και τρεις ερωτήσεις για τη λογίστρια",
        text: GREEK,
      }),
    ],
  }),
  ask({
    key: "right-to-left",
    title: "ملخص الاجتماع مع نور الهدى عبد الرحمن (24,000 EUR)",
    secondsAgo: 3 * DAY,
    turns: [
      done({ question: "لخص الاجتماع في نقاط (3).", text: ARABIC }),
      done({ question: "מה השלב הבא?", text: HEBREW }),
    ],
  }),
  ask({
    key: "chinese",
    title: "王秀英 会议纪要 🦊",
    secondsAgo: 4 * DAY,
    turns: [
      done({ question: "请总结一下会议内容", text: CHINESE_AND_JAPANESE }),
    ],
  }),
  listen({
    key: "one-second",
    title: "🏳️‍🌈",
    secondsAgo: 9 * DAY,
    minutes: 0,
    lines: [them("Hello?")],
  }),
  listen({
    key: "long-workshop",
    title: "Đặng Thị Ngọc Hân: onboarding workshop",
    secondsAgo: 20 * DAY,
    minutes: 611,
    lines: longCall(30),
    summary: { ...RICH_SUMMARY, keyPoints: [], actionItems: [] },
  }),
  ask({
    key: "years-ago",
    title: "Benachrichtigungseinstellungen für die Nachtschicht",
    secondsAgo: 3 * 365 * DAY,
    turns: [
      done({
        question: "Wo ändere ich die Benachrichtigungseinstellungen?",
        text: "Unter **Einstellungen → Benachrichtigungen**.",
      }),
    ],
  }),
];

export const ONE_CONVERSATION: Conversation[] = [
  listen({
    key: "only-meeting",
    title: "Q",
    secondsAgo: 2 * HOUR,
    minutes: 1,
    lines: [them("Hi")],
    questions: [done({ question: "Who?", text: "Jo." })],
  }),
  ask({
    key: "only-one",
    title: "Hi",
    secondsAgo: 90,
    turns: [done({ question: "Hi", text: "Hi! What are you working on?" })],
  }),
];

export const manyConversations = (): Conversation[] => [
  listen({
    key: "many-lines",
    title: "All-hands with 1,200 lines",
    secondsAgo: HOUR,
    minutes: 180,
    lines: longCall(1_200),
    summary: RICH_SUMMARY,
  }),
  ask({
    key: "many-turns",
    title: "A chat that ran for weeks",
    secondsAgo: 2 * HOUR,
    turns: Array.from({ length: 1_016 }, (_, index) =>
      done({
        question: `Question ${index + 1}: what changed since yesterday?`,
        text: `Change ${index + 1}:\n\n- The **export** is ready\n- \`seats:list\` is faster`,
      }),
    ),
  }),
  ...Array.from({ length: 1_284 }, (_, index) =>
    listen({
      key: `many-listen-${index}`,
      title: `Daily stand-up ${index + 1}`,
      secondsAgo: (index + 1) * 7 * HOUR,
      minutes: 15 + (index % 50),
      lines: [me("What is next?"), them("The export.")],
    }),
  ),
  ...Array.from({ length: 1_016 }, (_, index) =>
    ask({
      key: `many-ask-${index}`,
      title: `Interview practice ${index + 1}`,
      secondsAgo: (index + 1) * 9 * HOUR,
      turns: [
        done({
          question: `Give me practice question ${index + 1}`,
          text: "Tell me about a time you **removed** a feature.",
        }),
      ],
    }),
  ),
];
