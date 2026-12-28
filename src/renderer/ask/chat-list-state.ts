import type { AskChatId, AskChatSummary } from "@/shared/ask-thread";

export type ChatGroup = {
  label: "Today" | "Yesterday" | "Earlier";
  chats: AskChatSummary[];
};

const daysAgo = ({ now, days }: { now: Date; days: number }): number =>
  new Date(now.getFullYear(), now.getMonth(), now.getDate() - days).getTime();

export function groupChats({
  chats,
  now,
}: {
  chats: AskChatSummary[];
  now: Date;
}): ChatGroup[] {
  const today = daysAgo({ now, days: 0 });
  const yesterday = daysAgo({ now, days: 1 });
  const labelOf = ({ lastActivityAt }: AskChatSummary): ChatGroup["label"] => {
    const activeAt = lastActivityAt * 1000;
    if (activeAt >= today) return "Today";
    return activeAt >= yesterday ? "Yesterday" : "Earlier";
  };
  const labels: ChatGroup["label"][] = ["Today", "Yesterday", "Earlier"];
  return labels
    .map((label) => ({
      label,
      chats: chats.filter((chat) => labelOf(chat) === label),
    }))
    .filter((group) => group.chats.length > 0);
}

export type RowMove = "next" | "previous" | "first" | "last";

const ROW_MOVES = new Map<string, RowMove>([
  ["ArrowDown", "next"],
  ["ArrowUp", "previous"],
  ["Home", "first"],
  ["End", "last"],
]);

export const rowMoveOf = ({ key }: { key: string }): RowMove | undefined =>
  ROW_MOVES.get(key);

export function movedTo({
  chats,
  from,
  move,
}: {
  chats: AskChatSummary[];
  from: AskChatId;
  move: RowMove;
}): AskChatId | undefined {
  const at = chats.findIndex(({ id }) => id === from);
  switch (move) {
    case "next":
      return chats[at + 1]?.id;
    case "previous":
      return chats[at - 1]?.id;
    case "first":
      return chats[0]?.id;
    case "last":
      return chats.at(-1)?.id;
    default: {
      const _exhaustive: never = move;
      return _exhaustive;
    }
  }
}

export const focusAfterDelete = ({
  chats,
  deleted,
}: {
  chats: AskChatSummary[];
  deleted: AskChatId;
}): AskChatId | undefined =>
  movedTo({ chats, from: deleted, move: "next" }) ??
  movedTo({ chats, from: deleted, move: "previous" });

export function foundText({
  query,
  count,
}: {
  query: string;
  count: number;
}): string {
  if (query.trim() === "") return "";
  if (count === 0) return "No chats found";
  return count === 1 ? "1 chat found" : `${count} chats found`;
}
