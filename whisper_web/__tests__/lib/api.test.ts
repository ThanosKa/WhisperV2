import { describe, expect, it } from "vitest";
import { deleteSession, getMeetingsPage } from "@/lib/api/conversations";
import { getUserInfo } from "@/lib/api/user-info";
import {
  desktop,
  makeMeeting,
  makeQuestion,
} from "@/__tests__/support/desktop";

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

describe("api on the desktop", () => {
  const seedMeetings = (count: number) => {
    desktop.sessions = [
      ...Array.from({ length: count }, (_, i) =>
        makeMeeting({
          id: `meeting-${i + 1}`,
          title: `Meeting ${i + 1}`,
          hoursAgo: i + 1,
        }),
      ),
      makeQuestion({ id: "question-1", title: "Question" }),
    ];
  };

  it("pages the meetings ten at a time", async () => {
    seedMeetings(13);

    const page = await getMeetingsPage({ offset: 0, limit: 10 });

    expect(page.items).toHaveLength(10);
    expect(page.nextOffset).toBe(10);
    expect(page.total).toBe(13);
  });

  it("removes a deleted session from the meetings", async () => {
    seedMeetings(3);

    await deleteSession("meeting-2");

    expect(
      (await getMeetingsPage({ offset: 0, limit: 50 })).items.map(
        (session) => session.id,
      ),
    ).toEqual(["meeting-1", "meeting-3"]);
  });
});
