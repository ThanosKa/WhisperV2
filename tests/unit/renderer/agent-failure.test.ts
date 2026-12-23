import { describe, expect, test } from "vitest";
import type { AgentFailureCode } from "@/shared/agent-contract";
import {
  FAILURE_ACTION_LABELS,
  askFailureNotice,
  listenFailureNotice,
  modelsFailureText,
} from "@/renderer/shared/agent-failure";
import { listenNotice } from "@/renderer/listen/listen-state";

const ALL_CODES: AgentFailureCode[] = [
  "out_of_credits",
  "model_not_allowed",
  "refusal",
  "loop_cap",
  "context_full",
  "upstream",
  "signed_out",
  "rejected",
  "network",
  "bad_response",
  "cut_off",
];

describe("a failed Ask answer", () => {
  test("says what happened and offers the one action that fixes it", () => {
    const shown = (code: AgentFailureCode) => {
      const notice = askFailureNotice(code);
      return {
        text: notice.text,
        button:
          notice.action === null ? null : FAILURE_ACTION_LABELS[notice.action],
      };
    };

    expect(shown("out_of_credits")).toEqual({
      text: "You're out of Credits.",
      button: "Buy Credits",
    });
    expect(shown("model_not_allowed")).toEqual({
      text: "This model needs a paid plan.",
      button: "Upgrade",
    });
    expect(shown("context_full")).toEqual({
      text: "This chat is too long. Start a new chat to keep going.",
      button: "New chat",
    });
    expect(shown("signed_out")).toEqual({
      text: "Sign in to use Whisper.",
      button: "Sign in",
    });
    expect(shown("refusal")).toEqual({
      text: "The model declined to answer. Try asking another way.",
      button: null,
    });
    expect(shown("loop_cap")).toEqual({
      text: "This took too many steps. Try a narrower question.",
      button: null,
    });
    expect(shown("upstream")).toEqual({
      text: "The AI service had a problem. Send your question again.",
      button: "Retry",
    });
    expect(shown("network")).toEqual({
      text: "Whisper could not reach the server. Send your question again.",
      button: "Retry",
    });
    expect(shown("rejected")).toEqual({
      text: "Whisper could not get an answer. Send your question again.",
      button: "Retry",
    });
    expect(shown("bad_response")).toEqual({
      text: "Whisper could not get an answer. Send your question again.",
      button: "Retry",
    });
    expect(shown("cut_off")).toEqual({
      text: "The answer reached its length limit and stopped early. Ask Whisper to continue.",
      button: null,
    });
  });

  test("never counts questions left or promises unlimited use", () => {
    for (const code of ALL_CODES)
      expect(askFailureNotice(code).text).not.toMatch(
        /questions? left|unlimited/i,
      );
  });
});

describe("a failed Listen insight", () => {
  test("a call too long for insights keeps the transcript and offers no new chat", () => {
    expect(listenFailureNotice("context_full")).toEqual({
      text: "This call is too long for live insights. Your transcript is still saved.",
      action: null,
    });
  });

  test("Credits, plan and sign-in failures say the same as in Ask, with the same action", () => {
    for (const code of [
      "out_of_credits",
      "model_not_allowed",
      "signed_out",
    ] as const)
      expect(listenFailureNotice(code)).toEqual(askFailureNotice(code));
  });

  test("a passing failure says the insights try again, since Listen has no question to resend", () => {
    for (const code of [
      "refusal",
      "loop_cap",
      "upstream",
      "network",
      "rejected",
      "bad_response",
      "cut_off",
    ] as const)
      expect(listenFailureNotice(code)).toEqual({
        text: "Live insights could not update. Whisper tries again as the call goes on.",
        action: null,
      });
  });
});

describe("the Listen window's notice", () => {
  test("out of Credits for transcription wins over a failed insight, with Buy Credits", () => {
    expect(
      listenNotice({ stopped: "out_of_credits", failure: "upstream" }),
    ).toEqual({
      text: "Transcription stopped: out of Credits",
      action: "buy_credits",
    });
  });

  test("today's transcription limit says so, with no Buy Credits", () => {
    expect(listenNotice({ stopped: "daily_limit", failure: null })).toEqual({
      text: "Transcription stopped: you reached today's transcription limit. It resets tomorrow.",
      action: null,
    });
  });

  test("shows a failed insight, or nothing when all is well", () => {
    expect(listenNotice({ stopped: null, failure: "network" })).toEqual(
      listenFailureNotice("network"),
    );
    expect(listenNotice({ stopped: null, failure: null })).toBeNull();
  });
});

describe("the models that did not load", () => {
  test("in Listen, never talks about a question, since none was sent", () => {
    const inListen = (code: AgentFailureCode) =>
      modelsFailureText({ use: "listen", code });

    expect(inListen("network")).toBe("Whisper could not reach the server.");
    expect(inListen("upstream")).toBe("Whisper could not load the AI models.");
    expect(inListen("signed_out")).toBe("Sign in to use Whisper.");
    for (const code of ALL_CODES)
      expect(inListen(code)).not.toMatch(/question|answer|chat/i);
  });

  test("in Ask, says what a failed answer says", () => {
    for (const code of ALL_CODES)
      expect(modelsFailureText({ use: "ask", code })).toBe(
        askFailureNotice(code).text,
      );
  });
});
