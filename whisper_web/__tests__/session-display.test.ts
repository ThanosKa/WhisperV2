import { describe, expect, it } from "vitest";
import { sessionDisplay } from "@/components/activity/session-display";

const STARTED_AT = 1_768_478_400;

describe("sessionDisplay", () => {
  it.each([
    { title: "**Stopped** answers", shown: "Stopped answers" },
    { title: "What does `useMemo` do?", shown: "What does useMemo do?" },
    { title: "## Plan for *Monday*", shown: "Plan for Monday" },
    { title: "~~Old~~ [pricing](https://a.example)", shown: "Old pricing" },
    { title: "2*3*4 or 5 * 3 * 2?", shown: "2*3*4 or 5 * 3 * 2?" },
    { title: "Rename *.ts to *.tsx", shown: "Rename *.ts to *.tsx" },
    { title: "What is __init__?", shown: "What is __init__?" },
    { title: "Center a <div> in C#", shown: "Center a <div> in C#" },
  ])("shows the title $title as $shown", ({ title, shown }) => {
    expect(
      sessionDisplay({ session_type: "ask", title, started_at: STARTED_AT })
        .title,
    ).toBe(shown);
  });

  it.each([
    { session_type: "listen", label: "Meeting" },
    { session_type: "ask", label: "Question" },
    { session_type: null, label: "Question" },
    { session_type: "something new", label: "Question" },
  ])("labels a $session_type session $label", ({ session_type, label }) => {
    expect(
      sessionDisplay({ session_type, title: null, started_at: STARTED_AT })
        .label,
    ).toBe(label);
  });

  it.each([
    { title: "Team Sync", started_at: STARTED_AT, shown: "Team Sync" },
    {
      title: null,
      started_at: STARTED_AT,
      shown: `Meeting - ${new Date(STARTED_AT * 1000).toLocaleDateString("en-US", { dateStyle: "medium" })}`,
    },
    {
      title: "",
      started_at: STARTED_AT,
      shown: `Meeting - ${new Date(STARTED_AT * 1000).toLocaleDateString("en-US", { dateStyle: "medium" })}`,
    },
    {
      title: "   ",
      started_at: STARTED_AT,
      shown: `Meeting - ${new Date(STARTED_AT * 1000).toLocaleDateString("en-US", { dateStyle: "medium" })}`,
    },
    { title: null, started_at: null, shown: "Meeting" },
  ])(
    "titles a meeting with title $title started at $started_at as $shown",
    ({ title, started_at, shown }) => {
      expect(
        sessionDisplay({ session_type: "listen", title, started_at }).title,
      ).toBe(shown);
    },
  );

  it("shows the start as a short date and time, without seconds", () => {
    expect(
      sessionDisplay({
        session_type: "listen",
        title: null,
        started_at: STARTED_AT,
      }).started?.dateTime,
    ).toMatch(/^[A-Z][a-z]{2} \d{1,2}, \d{4}, \d{1,2}:\d{2}\s[AP]M$/);
  });

  it("has no start time for a session that has none", () => {
    expect(
      sessionDisplay({ session_type: "listen", title: null, started_at: null })
        .started,
    ).toBeNull();
  });
});
