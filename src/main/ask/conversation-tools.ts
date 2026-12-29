import { z } from "zod";
import { SessionIdSchema, type SessionId } from "@/shared/session-id";
import type { AskChats } from "@/main/db/ask-chats";
import type { AskChatId } from "@/shared/ask-thread";
import type { Conversations } from "@/main/db/conversations";
import type { SessionRow } from "@/main/db/repositories/session";
import { foldCaseAndAccents } from "@/main/db/fold-text";

export const SEARCH_HIT_LIMIT = 8;
export const SNIPPET_CHARS = 200;
export const READ_PAGE_CHARS = 24_000;

export const searchConversationsTool = {
  name: "search_conversations",
  description: `Search the user's saved Whisper history on this computer: Listen sessions (recorded calls and meetings, with transcript and summary) and earlier Ask chats. Use it when the user asks about their chats, calls, meetings or history: what was said, which ones there are, or how many. They mean the ones saved in Whisper unless they name another app, even when the screen shows another app's history. Not for the call happening now, whose transcript is already in the conversation, or for a chat the user points to on the screen. Matches keywords in titles, summaries, transcript lines and Ask questions and answers, ignoring case and accents. Returns total, the number of all saved conversations by type, this chat included; matched, how many match the query; and up to ${SEARCH_HIT_LIMIT} conversations, the ones matching the most keywords first, then the newest, each with its id, title, start date (UTC), type (listen or ask) and a snippet around a match. An empty query returns the newest conversations, without snippets. An Ask conversation holding only this chat is never in the list, as it is already in context; the Listen session this chat was asked in can be. Pass an id to read_conversation to read one.`,
  input_schema: {
    type: "object",
    properties: {
      query: {
        type: "string",
        description:
          "Keywords separated by spaces, such as names, topics or words said in the conversation. Leave it empty to count the saved conversations or list the newest ones.",
      },
    },
    required: ["query"],
    additionalProperties: false,
  },
} as const;

export const readConversationTool = {
  name: "read_conversation",
  description: `Read one past conversation by an id from search_conversations: its title, type, date, summary, Ask questions and answers, then its transcript, where Me is the user and Them is the other side of the call. Text comes in pages of at most ${READ_PAGE_CHARS} characters; a page that does not reach the end closes with a [truncated ...] line naming the offset that reads the next page.`,
  input_schema: {
    type: "object",
    properties: {
      id: {
        type: "string",
        description: "The conversation id from search_conversations.",
      },
      offset: {
        type: "integer",
        minimum: 0,
        description:
          "Character position to start from, taken from the previous page's [truncated ...] line. Defaults to 0.",
      },
    },
    required: ["id"],
    additionalProperties: false,
  },
} as const;

export const conversationToolDefinitions = [
  searchConversationsTool,
  readConversationTool,
] as const;

export type SearchHit = {
  id: SessionId;
  title: string;
  date: string;
  type: "listen" | "ask";
  snippet?: string;
};

export type SearchResult = {
  total: Record<SearchHit["type"], number>;
  matched: number;
  conversations: SearchHit[];
};

export type ToolOutcome = { content: string; isError: boolean };

const SearchInputSchema = z.strictObject({ query: z.string() });

const ReadInputSchema = z.strictObject({
  id: SessionIdSchema,
  offset: z.number().int().min(0).default(0),
});

const snippetOf = ({
  text,
  terms,
}: {
  text: string;
  terms: readonly string[];
}): string => {
  let folded = "";
  const origin: number[] = [];
  let at = 0;
  for (const char of text) {
    const part = foldCaseAndAccents(char);
    folded += part;
    for (let i = 0; i < part.length; i++) origin.push(at);
    at += char.length;
  }
  const found = terms
    .map((term) => folded.indexOf(term))
    .filter((index) => index !== -1);
  const match = found.length === 0 ? 0 : (origin[Math.min(...found)] ?? 0);
  const start = Math.max(0, match - SNIPPET_CHARS / 2);
  const end = Math.min(text.length, start + SNIPPET_CHARS);
  const body = text.slice(start, end).replace(/\s+/g, " ").trim();
  return `${start > 0 ? "…" : ""}${body}${end < text.length ? "…" : ""}`;
};

const dateOf = (seconds: number | null): string =>
  seconds ? new Date(seconds * 1000).toISOString() : "unknown";

const typeOf = (sessionType: string | null): SearchHit["type"] =>
  sessionType === "listen" ? "listen" : "ask";

const hitOf = (session: SessionRow): SearchHit => ({
  id: session.id,
  title: session.title ?? "Untitled",
  date: dateOf(session.started_at),
  type: typeOf(session.session_type),
});

export function createConversationTools({
  conversations,
  askChats,
  uid,
}: {
  conversations: Conversations;
  askChats: AskChats;
  uid: string;
}) {
  const mine = conversations.forUser(uid);

  const search = ({
    query,
    currentChatId,
  }: {
    query: string;
    currentChatId: AskChatId | null;
  }): SearchResult => {
    const terms = [
      ...new Set(foldCaseAndAccents(query).split(/\s+/).filter(Boolean)),
    ];
    const scores = new Map<
      SessionId,
      { terms: Set<string>; units: number; best: string; bestTerms: number }
    >();
    const sessions = mine.list();
    const listen = sessions.filter(
      (session) => typeOf(session.session_type) === "listen",
    ).length;
    const total = { ask: sessions.length - listen, listen };
    const chatSessionId =
      currentChatId === null
        ? null
        : (askChats.get(currentChatId)?.sessionId ?? null);
    const excludeSessionId =
      sessions.find(
        (session) =>
          session.id === chatSessionId &&
          typeOf(session.session_type) === "ask",
      )?.id ?? null;
    if (terms.length === 0) {
      const others = sessions.filter(({ id }) => id !== excludeSessionId);
      return {
        total,
        matched: others.length,
        conversations: others.slice(0, SEARCH_HIT_LIMIT).map(hitOf),
      };
    }
    for (const unit of mine.textUnits({ excludeSessionId })) {
      if (!unit.text) continue;
      const folded = foldCaseAndAccents(unit.text);
      const matched = terms.filter((term) => folded.includes(term));
      if (matched.length === 0) continue;
      const score = scores.get(unit.session_id) ?? {
        terms: new Set<string>(),
        units: 0,
        best: unit.text,
        bestTerms: 0,
      };
      for (const term of matched) score.terms.add(term);
      score.units += 1;
      if (matched.length > score.bestTerms) {
        score.best = unit.text;
        score.bestTerms = matched.length;
      }
      scores.set(unit.session_id, score);
    }
    const ranked = sessions
      .flatMap((session, newest) => {
        const score = scores.get(session.id);
        return score ? [{ session, score, newest }] : [];
      })
      .sort(
        (a, b) =>
          b.score.terms.size - a.score.terms.size ||
          b.score.units - a.score.units ||
          a.newest - b.newest,
      );
    return {
      total,
      matched: ranked.length,
      conversations: ranked
        .slice(0, SEARCH_HIT_LIMIT)
        .map(({ session, score }) => ({
          ...hitOf(session),
          snippet: snippetOf({ text: score.best, terms }),
        })),
    };
  };

  const read = ({
    id,
    offset,
  }: {
    id: SessionId;
    offset: number;
  }): ToolOutcome => {
    const details = mine.details(id);
    if (!details) {
      return { content: `No conversation with id ${id}.`, isError: true };
    }
    const { session, summary, ai_messages, transcripts } = details;
    const full = [
      `Title: ${session.title ?? "Untitled"}`,
      `Type: ${typeOf(session.session_type)}`,
      `Date: ${dateOf(session.started_at)}`,
      ...(summary
        ? ["", "Summary:", summary.tldr, summary.text].filter(
            (line) => line !== null,
          )
        : []),
      ...(ai_messages.length > 0
        ? [
            "",
            "Ask turns:",
            ...ai_messages.map(
              (turn) =>
                `${turn.role === "assistant" ? "Answer" : "Question"}: ${turn.content ?? ""}`,
            ),
          ]
        : []),
      ...(transcripts.length > 0
        ? [
            "",
            "Transcript:",
            ...transcripts.map(
              (line) => `${line.speaker ?? "Unknown"}: ${line.text ?? ""}`,
            ),
          ]
        : []),
    ].join("\n");
    if (offset >= full.length) {
      return {
        content: `Offset ${offset} is past the end: this conversation is ${full.length} characters long.`,
        isError: true,
      };
    }
    const limit = offset + READ_PAGE_CHARS;
    const lineEnd = full.lastIndexOf("\n", limit);
    const end =
      limit >= full.length
        ? full.length
        : lineEnd > offset + READ_PAGE_CHARS / 2
          ? lineEnd
          : limit;
    const page = full.slice(offset, end);
    return {
      content: [
        ...(offset > 0 ? [`[continued from character ${offset}]`] : []),
        page,
        ...(end < full.length
          ? [
              `[truncated: characters ${offset} to ${end} of ${full.length} shown. Call read_conversation with offset ${end} to read on.]`,
            ]
          : []),
      ].join("\n"),
      isError: false,
    };
  };

  return {
    search,
    read,
    titleOf: (input: unknown): string => {
      const parsed = ReadInputSchema.safeParse(input);
      if (!parsed.success) return "Untitled";
      const session = mine.list().find(({ id }) => id === parsed.data.id);
      return session?.title ?? "Untitled";
    },
    run: ({
      name,
      input,
      currentChatId,
    }: {
      name: string;
      input: unknown;
      currentChatId: AskChatId | null;
    }): ToolOutcome => {
      if (name === searchConversationsTool.name) {
        const parsed = SearchInputSchema.safeParse(input);
        if (!parsed.success) {
          return { content: z.prettifyError(parsed.error), isError: true };
        }
        const result = search({ query: parsed.data.query, currentChatId });
        return { content: JSON.stringify(result), isError: false };
      }
      if (name === readConversationTool.name) {
        const parsed = ReadInputSchema.safeParse(input);
        if (!parsed.success) {
          return { content: z.prettifyError(parsed.error), isError: true };
        }
        return read(parsed.data);
      }
      return { content: `Unknown tool ${name}.`, isError: true };
    },
  };
}

export type ConversationTools = ReturnType<typeof createConversationTools>;
