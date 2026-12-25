import {
  AskChatIdSchema,
  type AskChatId,
  type AskState,
  type AskTurn,
} from "@/shared/ask-thread";
import type { Outcome } from "@/shared/ipc-types";
import { emit, type ApiHandlers } from "./stub-api";

type PastChat = {
  id: AskChatId;
  title: string;
  lastActivityAt: number;
  thread: AskTurn[];
};

const CHAT_SETS = ["demo", "none", "one", "many", "long", "broken"] as const;
type ChatSet = (typeof CHAT_SETS)[number];

export const chatSetOf = (value: string | null): ChatSet =>
  CHAT_SETS.find((set) => set === value) ?? "demo";

const STRICT_MODE_LOADS = 2;
const HOUR = 3_600;
const DAY = 24 * HOUR;
const WORD_MS = 60;

const DEMO: [title: string, ago: number, ...turns: [string, string][]][] = [
  [
    "Contract renewal terms",
    0.2 * HOUR,
    [
      "Summarize this contract in five points",
      "1. **Term:** 12 months, renews by itself.\n2. **Price:** fixed for the first year.\n3. **Notice:** 60 days before it renews.\n4. **Liability:** capped at one year of fees.\n5. **Data:** deleted 30 days after the end.",
    ],
    [
      "Which one should I push back on?",
      "The **60 day notice**. Ask for 30 days, and for an email reminder before it renews.",
    ],
  ],
  [
    "Σύνοψη συνάντησης προϋπολογισμού",
    1.5 * HOUR,
    [
      "Τι είπε η Μαρία για τον προϋπολογισμό;",
      "Ότι εγκρίθηκε **μόνο η πρώτη φάση**. Η δεύτερη περιμένει τα νούμερα του Ιανουαρίου.",
    ],
  ],
  [
    "Reply about the new deadline",
    3 * HOUR,
    [
      "Reply to the client about the new deadline",
      "> Hi Elena, Friday works for us. You will have the first version on Thursday evening.\n\nI kept it short, like their message.",
    ],
  ],
  [
    "Undefined map error",
    DAY + HOUR,
    [
      "Explain this error: Cannot read properties of undefined (reading 'map')",
      "The list is not there yet when the page first draws. Start with an empty list:\n\n```js\nconst items = data?.items ?? [];\n```",
    ],
  ],
  [
    "Καφές και ύπνος",
    DAY + 4 * HOUR,
    [
      "Μέχρι τι ώρα μπορώ να πίνω καφέ;",
      "Καλύτερα ως τις **2 το μεσημέρι**. Η καφεΐνη μένει στο σώμα περίπου έξι ώρες.",
    ],
  ],
  [
    "Two pricing pages compared",
    5 * DAY,
    [
      "Compare the two pricing pages on my screen",
      "The left one is easier to read: three plans and one clear price each.",
    ],
  ],
  [
    "What a term sheet is",
    9 * DAY,
    [
      "What is a term sheet?",
      "A short document with the main points of an investment, before the long contracts.",
    ],
  ],
];

const LONG_TITLES = [
  "Σύγκριση των προσφορών για την ανακαίνιση του γραφείου και τι λείπει από κάθε μία",
  "Ηλεκτροεγκεφαλογραφηματοσκοπικοανατομοπαθολογοφυσιολογικοχημικοβιολογικοτεχνολογία",
  "👩‍👩‍👧‍👦🏳️‍🌈👩🏽‍🚀🇬🇷 Οικογενειακό ταξίδι 🏝️🌊☀️ με όλα τα emoji του κόσμου 🎉🎊🥳",
  "🧾",
  "a",
  "مراجعة العقد الجديد مع العميل قبل نهاية الشهر",
  "契約書の更新条件と通知期間について確認したいこと",
  "https://example.com/a/very/long/path/without/any/spaces/that/never/breaks?query=1",
];

const turn = ({
  id,
  question,
  text,
}: {
  id: number;
  question: string;
  text: string;
}): AskTurn => ({
  id,
  question,
  answer: {
    kind: "done",
    text,
    thinking: "",
    thinkingMs: null,
    citations: [],
    steps: [],
  },
  summarizedBefore: false,
});

const now = () => Math.floor(Date.now() / 1_000);

const chatOf = ({
  number,
  title,
  ago,
  turns,
}: {
  number: number;
  title: string;
  ago: number;
  turns: [string, string][];
}): PastChat => ({
  id: AskChatIdSchema.parse(`past-${number}`),
  title,
  lastActivityAt: now() - ago,
  thread: turns.map(([question, text], index) =>
    turn({ id: 1_000 + number * 10 + index, question, text }),
  ),
});

const PAST_CHATS: Record<ChatSet, () => PastChat[]> = {
  none: () => [],
  one: () => demoChats().slice(0, 1),
  demo: () => demoChats(),
  broken: () => demoChats(),
  many: () =>
    Array.from({ length: 1_000 }, (_, index) =>
      chatOf({
        number: index,
        title: `${DEMO[index % DEMO.length]?.[0]} ${index + 1}`,
        ago: index * 0.5 * HOUR,
        turns: [["Question", "Answer"]],
      }),
    ),
  long: () =>
    LONG_TITLES.map((title, index) =>
      chatOf({
        number: index,
        title,
        ago: index * HOUR,
        turns: [[title, `${title}\n\n${title}`]],
      }),
    ),
};

const demoChats = () =>
  DEMO.map(([title, ago, ...turns], number) =>
    chatOf({ number, title, ago, turns }),
  );

const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replaceAll("ς", "σ");

export function pastChats({ set }: { set: ChatSet }): ApiHandlers["ask"] {
  let chats = PAST_CHATS[set]();
  let open: PastChat | null = null;
  let nextTurn = 1;
  let failedLoads = set === "broken" ? STRICT_MODE_LOADS : 0;
  let answering: ReturnType<typeof setInterval> | undefined;

  const show = () => {
    const state: AskState = {
      thread: open?.thread ?? [],
      chat: open && {
        id: open.id,
        ai: { model: "claude-haiku-5-5", effort: "low" },
        context: { tokens: 12_000, limit: 150_000 },
      },
    };
    emit({ channel: "ask:state-update", args: [state] });
  };
  const changed = () => emit({ channel: "ask:chats-changed", args: [] });
  const answerLast = (answer: AskTurn["answer"]) => {
    const last = open?.thread.at(-1);
    if (open && last)
      open.thread = [...open.thread.slice(0, -1), { ...last, answer }];
  };
  const stop = () => {
    clearInterval(answering);
    const last = open?.thread.at(-1)?.answer;
    if (last?.kind === "streaming")
      answerLast({
        kind: "interrupted",
        text: last.text,
        thinking: "",
        thinkingMs: null,
        citations: [],
        steps: [],
      });
  };

  const sendQuestion = ({
    text: question,
  }: {
    text: string;
  }): Promise<Outcome> => {
    stop();
    const asked: PastChat = open ?? {
      id: AskChatIdSchema.parse(`new-${nextTurn}`),
      title: question,
      lastActivityAt: 0,
      thread: [],
    };
    open = asked;
    if (!chats.includes(asked)) chats = [asked, ...chats];
    asked.lastActivityAt = now();
    asked.thread = [
      ...asked.thread,
      {
        ...turn({ id: 10_000 + nextTurn++, question, text: "" }),
        answer: { kind: "waiting" },
      },
    ];
    show();
    changed();
    const words = Array.from({ length: 200 }, (_, index) => `word${index} `);
    let said = "";
    answering = setInterval(() => {
      const word = words.shift();
      said += word ?? "";
      const content = {
        text: said,
        thinking: "",
        thinkingMs: null,
        citations: [],
        steps: [],
      };
      answerLast(
        word === undefined
          ? { kind: "done", ...content }
          : { kind: "streaming", activity: null, ...content },
      );
      if (word === undefined) clearInterval(answering);
      show();
    }, WORD_MS);
    return Promise.resolve({ success: true });
  };

  return {
    listChats: ({ query }) => {
      if (failedLoads > 0) {
        failedLoads -= 1;
        return Promise.reject(new Error("chat list failed"));
      }
      return Promise.resolve(
        chats
          .filter(({ title, thread }) =>
            fold(
              [title, ...thread.map(({ question }) => question)].join(" "),
            ).includes(fold(query.trim())),
          )
          .toSorted((a, b) => b.lastActivityAt - a.lastActivityAt)
          .map(({ id, title, lastActivityAt }) => ({
            id,
            title,
            lastActivityAt,
          })),
      );
    },
    openChat: ({ chatId }) => {
      const chat = chats.find(({ id }) => id === chatId);
      if (!chat)
        return Promise.resolve({
          success: false,
          error: "This chat is no longer here.",
        });
      if (chat !== open) {
        stop();
        chat.thread = chat.thread.map((past) => ({
          ...past,
          id: 10_000 + nextTurn++,
        }));
        open = chat;
        show();
      }
      return Promise.resolve({ success: true });
    },
    renameChat: ({ chatId, title }) => {
      const chat = chats.find(({ id }) => id === chatId);
      if (chat) chat.title = title;
      changed();
      return Promise.resolve({ success: true });
    },
    deleteChat: ({ chatId }) => {
      if (open?.id === chatId) {
        stop();
        open = null;
        show();
      }
      chats = chats.filter(({ id }) => id !== chatId);
      changed();
      return Promise.resolve({ success: true });
    },
    newChat: () => {
      stop();
      open = null;
      show();
      return Promise.resolve();
    },
    interruptStream: () => {
      stop();
      show();
      return Promise.resolve();
    },
    sendQuestion,
    askAgain: ({ turnId, text }) => {
      stop();
      if (open !== null) {
        const from = open.thread.findIndex(({ id }) => id === turnId);
        if (from !== -1) open.thread = open.thread.slice(0, from);
      }
      return sendQuestion({ text });
    },
  };
}
