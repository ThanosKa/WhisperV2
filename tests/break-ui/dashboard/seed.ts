import { existsSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import { join, relative, resolve, sep } from "node:path";
import { parseArgs } from "node:util";
import Database from "better-sqlite3";
import { createAskChats } from "@/main/db/ask-chats";
import { LATEST_VERSION } from "@/main/db/database";
import { deleteConversations } from "@/main/db/delete-conversations";
import {
  DATA_SETS,
  dashboardFixture,
  MODEL,
  SECONDS_PER_TURN,
  type DashboardFixture,
  type DataSet,
  type SeededConversation,
} from "./fixture";

const USAGE =
  "Use: pnpm run seed:dashboard --db <path to a whisper.db> --user <account id> [--data demo|worst|empty|one|many]";

type AskSeed = SeededConversation & { conversation: { kind: "ask" } };

const isAsk = (seeded: SeededConversation): seeded is AskSeed =>
  seeded.conversation.kind === "ask";

const insertRows = ({
  db,
  table,
  rows,
}: {
  db: Database.Database;
  table: string;
  rows: readonly object[];
}): void => {
  const [first] = rows;
  if (first === undefined) return;
  const columns = Object.keys(first);
  const insert = db.prepare(
    `INSERT INTO ${table} (${columns.join(", ")}) VALUES (${columns.map((column) => `@${column}`).join(", ")})`,
  );
  for (const row of rows) insert.run(row);
};

const writeChat = ({
  db,
  seeded: { conversation, session },
}: {
  db: Database.Database;
  seeded: AskSeed;
}): string => {
  let at = session.started_at ?? 0;
  const chats = createAskChats({ db, now: () => at });
  const chat = chats.start({
    sessionId: session.id,
    title: session.title ?? conversation.turns[0]?.question ?? "",
    model: MODEL,
    effort: "medium",
    promptVersion: "ask-v2",
    intent: null,
  });
  for (const { question, answer } of conversation.turns) {
    const number = chats.startTurn({ chatId: chat.id, question });
    chats.append({
      chatId: chat.id,
      message: { role: "user", content: [{ type: "text", text: question }] },
    });
    if (answer.kind !== "none") {
      if (answer.text !== "")
        chats.append({
          chatId: chat.id,
          message: {
            role: "assistant",
            content: [{ type: "text", text: answer.text }],
          },
        });
      chats.finishTurn({
        chatId: chat.id,
        number,
        answer: {
          kind: answer.kind,
          text: answer.text,
          thinking: "",
          thinkingMs: null,
          steps: [],
          citations: [],
        },
        summarizedBefore: false,
      });
    }
    at += SECONDS_PER_TURN;
  }
  return chat.id;
};

export function seedDatabase({
  db,
  fixture: { user, conversations, presetTexts },
  now,
}: {
  db: Database.Database;
  fixture: DashboardFixture;
  now: number;
}): void {
  const version = db.pragma("user_version", { simple: true });
  if (version !== LATEST_VERSION)
    throw new Error(
      `This database has version ${String(version)}, the app writes version ${LATEST_VERSION}. Open it once with this app, then try again.`,
    );

  deleteConversations({ db, ids: conversations.map((one) => one.session.id) });
  db.transaction(() => {
    for (const seeded of conversations) {
      const { session, content } = seeded;
      insertRows({
        db,
        table: "sessions",
        rows: [{ ...session, ended_at: session.ended_at ?? now }],
      });
      const chat_id = isAsk(seeded) ? writeChat({ db, seeded }) : null;
      insertRows({ db, table: "transcripts", rows: content.transcripts });
      insertRows({
        db,
        table: "ai_messages",
        rows: content.ai_messages.map((message) => ({ ...message, chat_id })),
      });
      insertRows({
        db,
        table: "summaries",
        rows: content.summary ? [content.summary] : [],
      });
      insertRows({
        db,
        table: "session_insights",
        rows: (content.insights ?? []).map(
          ({ payload: _payload, ...row }) => row,
        ),
      });
    }
    const keepPreset = db.prepare(
      "INSERT OR IGNORE INTO preset_append_overrides (preset_id, uid, append_text, updated_at) VALUES (?, ?, ?, ?)",
    );
    for (const [presetId, text] of Object.entries(presetTexts))
      keepPreset.run(presetId, user.uid, text, now);
  })();
}

const appDataFolders = (): string[] =>
  [
    join(homedir(), "Library/Application Support"),
    process.env.APPDATA ?? join(homedir(), "AppData/Roaming"),
    process.env.XDG_CONFIG_HOME ?? join(homedir(), ".config"),
  ].map((folder) => (existsSync(folder) ? realpathSync(folder) : folder));

export const isRealAppData = (file: string): boolean =>
  appDataFolders().some((folder) =>
    /^whisper/i.test(relative(folder, file).split(sep)[0] ?? ""),
  );

const dataSetOf = (name: string): DataSet => {
  const found = DATA_SETS.find((dataSet) => dataSet === name);
  if (found === undefined) throw new Error(`Unknown data "${name}".\n${USAGE}`);
  return found;
};

export function main({ args }: { args: string[] }): void {
  const { values } = parseArgs({
    args,
    options: {
      db: { type: "string" },
      user: { type: "string" },
      data: { type: "string", default: "worst" },
    },
  });
  if (!values.db || !values.user) throw new Error(USAGE);
  const dataSet = dataSetOf(values.data);
  const path = resolve(process.env.INIT_CWD ?? process.cwd(), values.db);
  if (!existsSync(path)) throw new Error(`No database at ${path}.`);
  const file = realpathSync(path);
  if (isRealAppData(file))
    throw new Error(
      `${file} is the installed app's own data. Copy it somewhere else and seed the copy.`,
    );

  const now = Math.floor(Date.now() / 1000);
  const fixture = dashboardFixture({ dataSet, uid: values.user, now });
  const db = new Database(file, { fileMustExist: true, timeout: 5000 });
  try {
    seedDatabase({ db, fixture, now });
  } finally {
    db.close();
  }
  console.log(
    `Wrote ${fixture.conversations.length} made-up conversations into ${file} for ${values.user}.`,
  );
}
