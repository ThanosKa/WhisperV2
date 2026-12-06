import { describe, expect, test } from "vitest";
import type { EventArgs } from "@/shared/ipc-channels";
import {
  emptyTranscript,
  quotaNoticeText,
  speakerSide,
  transcriptReducer,
  transcriptText,
  type TranscriptAction,
  type TranscriptState,
} from "@/renderer/listen/transcript-state";

type SttUpdate = EventArgs["listen:stt-update"][0];

const utterance = ({
  speaker,
  text,
  kind,
}: {
  speaker: string;
  text: string;
  kind: "partial" | "final";
}): TranscriptAction => ({
  kind: "update",
  update: {
    speaker,
    text,
    isPartial: kind === "partial",
    isFinal: kind === "final",
    timestamp: 1,
  },
});

const RESET_AT = "2026-12-07T00:00:00.000Z";

const run = ({ actions }: { actions: TranscriptAction[] }): TranscriptState =>
  actions.reduce(
    (state, action) => transcriptReducer({ state, action }),
    emptyTranscript,
  );

describe("the transcript", () => {
  test("a partial line is replaced by the next one from the same speaker, then closed by the final one", () => {
    const state = run({
      actions: [
        utterance({ speaker: "Them", text: "Hel", kind: "partial" }),
        utterance({ speaker: "Them", text: "Hello the", kind: "partial" }),
        utterance({ speaker: "Them", text: "Hello there", kind: "final" }),
      ],
    });

    expect(state.messages).toEqual([
      {
        id: 0,
        speaker: "Them",
        text: "Hello there",
        isPartial: false,
        isFinal: true,
      },
    ]);
  });

  test("each speaker has their own open line, and a final with no open line is a new line", () => {
    const state = run({
      actions: [
        utterance({ speaker: "Them", text: "So", kind: "partial" }),
        utterance({ speaker: "Me", text: "Yes", kind: "partial" }),
        utterance({ speaker: "Them", text: "So we agree", kind: "final" }),
        utterance({ speaker: "Them", text: "Great", kind: "final" }),
      ],
    });

    expect(
      state.messages.map(({ id, speaker, text, isFinal }) => ({
        id,
        speaker,
        text,
        isFinal,
      })),
    ).toEqual([
      { id: 0, speaker: "Them", text: "So we agree", isFinal: true },
      { id: 1, speaker: "Me", text: "Yes", isFinal: false },
      { id: 2, speaker: "Them", text: "Great", isFinal: true },
    ]);
  });

  test("removes the Soniox markers, and skips a line with nothing left", () => {
    const state = run({
      actions: [
        utterance({ speaker: "Them", text: "Hello <end>", kind: "final" }),
        utterance({ speaker: "Them", text: "<noise>", kind: "final" }),
        utterance({ speaker: "Them", text: "  <laughter>  ", kind: "final" }),
        utterance({ speaker: "Me", text: "a <NOISE> b", kind: "final" }),
      ],
    });

    expect(state.messages.map((message) => message.text)).toEqual([
      "Hello",
      "a  b",
    ]);
    expect(state.updates).toBe(2);
  });

  test("a stored row with no text is skipped; one with no speaker is Them", () => {
    const rows: SttUpdate[] = [
      { speaker: "Me", text: null, isPartial: false, isFinal: true },
      { speaker: null, text: "From before", isPartial: false, isFinal: true },
    ];
    const state = run({
      actions: rows.map((update) => ({ kind: "update", update })),
    });

    expect(state.messages).toEqual([
      {
        id: 0,
        speaker: "Them",
        text: "From before",
        isPartial: false,
        isFinal: true,
      },
    ]);
  });

  test("a reset empties the lines and the quota notice, and the ids keep counting", () => {
    const state = run({
      actions: [
        utterance({ speaker: "Me", text: "One", kind: "final" }),
        { kind: "quota-exceeded", resetAt: RESET_AT },
        { kind: "reset" },
        utterance({ speaker: "Me", text: "Two", kind: "final" }),
      ],
    });

    expect(state.quota).toEqual({ kind: "available" });
    expect(state.messages).toEqual([
      { id: 1, speaker: "Me", text: "Two", isPartial: false, isFinal: true },
    ]);
  });

  test("the quota notice stays until a reset", () => {
    const state = run({
      actions: [
        { kind: "quota-exceeded", resetAt: RESET_AT },
        utterance({ speaker: "Me", text: "One", kind: "final" }),
      ],
    });

    expect(state.quota).toEqual({ kind: "exceeded", resetAt: RESET_AT });
  });

  test("the quota notice says when listening time comes back", () => {
    const state = run({
      actions: [{ kind: "quota-exceeded", resetAt: RESET_AT }],
    });

    expect(state.quota).toEqual({ kind: "exceeded", resetAt: RESET_AT });
    expect(
      quotaNoticeText({ resetAt: RESET_AT, locale: "en-US", timeZone: "UTC" }),
    ).toBe("You've used your daily listening time. It resets at 12:00 AM.");
    expect(
      quotaNoticeText({
        resetAt: RESET_AT,
        locale: "en-GB",
        timeZone: "Europe/Athens",
      }),
    ).toBe("You've used your daily listening time. It resets at 2:00.");
  });

  test("without a reset time the quota notice gives no time", () => {
    expect(quotaNoticeText({ resetAt: null })).toBe(
      "You've used your daily listening time.",
    );
  });

  test('the copied transcript is one "Speaker: text" line per message', () => {
    const state = run({
      actions: [
        utterance({ speaker: "Them", text: "Hello", kind: "final" }),
        utterance({ speaker: "Me", text: "Hi", kind: "final" }),
      ],
    });

    expect(transcriptText({ messages: state.messages })).toBe(
      "Them: Hello\nMe: Hi",
    );
    expect(transcriptText({ messages: [] })).toBe("");
  });

  test("Me is on the right, everyone else on the left", () => {
    expect(speakerSide({ speaker: "Me" })).toBe("me");
    expect(speakerSide({ speaker: "me" })).toBe("me");
    expect(speakerSide({ speaker: "Them" })).toBe("them");
  });
});
