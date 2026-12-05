import { describe, expect, it } from "vitest";
import {
  deleteSession,
  getConversationStats,
  getMeetingsPage,
} from "@/lib/api/conversations";
import { getUserInfo } from "@/lib/api/user-info";
import { desktop } from "@/__tests__/support/desktop";
import { fixtureState } from "@/__tests__/support/fixture";

describe("the stored user", () => {
  it.each([
    { stored: "not json", kept: null },
    {
      stored: JSON.stringify({ email: "no-uid@example.com" }),
      kept: JSON.stringify({ email: "no-uid@example.com" }),
    },
  ])(
    "is no user when it is $stored, and is dropped only when it is not JSON",
    ({ stored, kept }) => {
      localStorage.setItem("whisper_user", stored);

      expect(getUserInfo()).toBeNull();
      expect(localStorage.getItem("whisper_user")).toBe(kept);
    },
  );
});

describe("api on the fixture desktop", () => {
  it("pages the fixture meetings ten at a time", async () => {
    Object.assign(desktop, fixtureState());

    const page = await getMeetingsPage({ offset: 0, limit: 10 });

    expect(page.items).toHaveLength(10);
    expect(page.nextOffset).toBe(10);
    expect(page.total).toBe(13);
  });

  it("adds up the fixture meeting time and the questions asked in it", async () => {
    Object.assign(desktop, fixtureState());

    expect(await getConversationStats()).toEqual({
      totalMeetingSeconds: 34_894,
      totalQuestions: 65,
    });
  });

  it("removes a deleted session from the fixture sessions", async () => {
    Object.assign(desktop, fixtureState());

    await deleteSession("sess-2");

    expect(
      (await getMeetingsPage({ offset: 0, limit: 50 })).items.map(
        (session) => session.id,
      ),
    ).not.toContain("sess-2");
  });
});
