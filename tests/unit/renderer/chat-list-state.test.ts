import { describe, expect, test } from "vitest";
import {
  focusAfterDelete,
  foundText,
  groupChats,
  movedTo,
  rowMoveOf,
} from "@/renderer/ask/chat-list-state";
import { AskChatIdSchema, type AskChatSummary } from "@/shared/ask-thread";

const chat = ({
  id,
  at = new Date(2026, 2, 29, 12),
}: {
  id: string;
  at?: Date;
}): AskChatSummary => ({
  id: AskChatIdSchema.parse(id),
  title: id,
  lastActivityAt: Math.floor(at.getTime() / 1000),
});

const NOW = new Date(2026, 2, 30, 0, 30);

describe("the groups of the chat list", () => {
  test("split at local midnight, in the order the chats came", () => {
    const groups = groupChats({
      now: NOW,
      chats: [
        chat({ id: "just now", at: new Date(2026, 2, 30, 0, 10) }),
        chat({ id: "before midnight", at: new Date(2026, 2, 29, 23, 59) }),
        chat({ id: "first minute", at: new Date(2026, 2, 29, 0, 0) }),
        chat({ id: "older", at: new Date(2026, 2, 28, 23, 59) }),
        chat({ id: "last year", at: new Date(2025, 6, 1) }),
      ],
    });

    expect(
      groups.map(({ label, chats }) => [label, chats.map(({ id }) => id)]),
    ).toEqual([
      ["Today", ["just now"]],
      ["Yesterday", ["before midnight", "first minute"]],
      ["Earlier", ["older", "last year"]],
    ]);
  });

  test("leave out a group with no chats, and are none without chats", () => {
    expect(
      groupChats({
        now: NOW,
        chats: [chat({ id: "a", at: new Date(2026, 0, 1) })],
      }).map(({ label }) => label),
    ).toEqual(["Earlier"]);
    expect(groupChats({ now: NOW, chats: [] })).toEqual([]);
  });

  test("count a chat from a clock that ran ahead as today", () => {
    expect(
      groupChats({
        now: NOW,
        chats: [chat({ id: "a", at: new Date(2026, 3, 2) })],
      }).map(({ label }) => label),
    ).toEqual(["Today"]);
  });
});

describe("moving through the rows", () => {
  const chats = ["a", "b", "c"].map((id) => chat({ id }));
  const from = (id: string) => ({ chats, from: AskChatIdSchema.parse(id) });

  test("the arrows, Home and End move, and other keys do not", () => {
    expect(
      ["ArrowDown", "ArrowUp", "Home", "End", "Enter", "constructor"].map(
        (key) => rowMoveOf({ key }),
      ),
    ).toEqual(["next", "previous", "first", "last", undefined, undefined]);
  });

  test("stops at both ends", () => {
    expect(movedTo({ ...from("a"), move: "next" })).toBe("b");
    expect(movedTo({ ...from("c"), move: "next" })).toBeUndefined();
    expect(movedTo({ ...from("a"), move: "previous" })).toBeUndefined();
    expect(movedTo({ ...from("b"), move: "first" })).toBe("a");
    expect(movedTo({ ...from("b"), move: "last" })).toBe("c");
  });

  test("a deleted row hands focus to the next one, the last to the one before", () => {
    const deleted = (id: string) => ({
      chats,
      deleted: AskChatIdSchema.parse(id),
    });
    expect(focusAfterDelete(deleted("a"))).toBe("b");
    expect(focusAfterDelete(deleted("c"))).toBe("b");
    expect(
      focusAfterDelete({
        chats: [chat({ id: "a" })],
        deleted: AskChatIdSchema.parse("a"),
      }),
    ).toBeUndefined();
  });
});

test("a search says how many chats it found, and an empty field nothing", () => {
  expect(foundText({ query: "  ", count: 4 })).toBe("");
  expect(foundText({ query: "x", count: 0 })).toBe("No chats found");
  expect(foundText({ query: "x", count: 1 })).toBe("1 chat found");
  expect(foundText({ query: "x", count: 12 })).toBe("12 chats found");
});
