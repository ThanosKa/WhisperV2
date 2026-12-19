import type { ListenAgent } from "@/main/agent/listen-agent";
import type { TuningConfig } from "@/main/config/config";
import type { Repositories } from "@/main/db/create-repositories";
import type { InsightPayload } from "@/main/db/conversations";
import { errorMessage } from "@/main/logger/errors";
import { logger } from "@/main/logger/logger";
import { profileOf } from "@/main/presets/default-presets";
import type { Presets } from "@/main/presets/presets";
import type { Windows } from "@/main/window/window-manager";
import type { AudioStream } from "@/shared/audio-stream";
import type { Outcome } from "@/shared/ipc-types";
import type { SessionId } from "@/shared/session-id";
import { FIXED_PROMPTS } from "@/shared/summary-prompts";
import {
  nextAnalysis,
  readAnswer,
  withoutReply,
  type Analysis,
} from "./analysis-answer";

const log = logger.child({ module: "LiveAnalysis" });

const SHORTEST_LINE = 5;
const LINES_PER_ROUND = 30;
const ROUNDS_REMEMBERED = 10;
const SMART_MIN_LINES = 3;
const MEETING_PROFILE = "meeting_analysis";

export type PresetChoice = {
  presetId: string | null;
  profile: string;
  role: string;
};

export type InsightsServiceDependencies = {
  listenAgent: Pick<ListenAgent, "answer">;
  sessions: Pick<Repositories["session"], "touch">;
  conversations: Pick<Repositories["conversations"], "record" | "of">;
  presets: Pick<Presets, "list">;
  windows: Pick<Windows, "send">;
  triggers: Pick<
    TuningConfig,
    "analysisStep" | "recapStep" | "smartTrigger" | "questionRound"
  >;
  now: () => number;
};

export type InsightsService = ReturnType<typeof createInsightsService>;

type Transcript = { speaker: string | null; text: string | null };

type Meeting = {
  sessionId: SessionId | null;
  lines: string[];
  analysedUpTo: number;
  round: number;
  shownRound: number;
  lastRoundAt: number | null;
  latest: Analysis | null;
  asked: Analysis[];
};

const noPreset: PresetChoice = {
  presetId: null,
  profile: MEETING_PROFILE,
  role: "",
};

const joinInstructions = (parts: readonly string[]): string =>
  parts
    .map((part) => part.trim())
    .filter((part) => part !== "")
    .join(" ");

const QUESTION_END = /[?;\u037E\uFF1F]$/u;

const roughTokens = (text: string): number => Math.ceil(text.length / 4);

const hasRecap = (analysis: Analysis): boolean =>
  analysis.actions.some(
    (action) => action.toLowerCase() === FIXED_PROMPTS.recap.toLowerCase(),
  );

export function createInsightsService({
  listenAgent,
  sessions,
  conversations,
  presets,
  windows,
  triggers,
  now,
}: InsightsServiceDependencies) {
  let meeting: Meeting = meetingFor({ sessionId: null, lines: [] });
  let choice: PresetChoice = noPreset;

  function meetingFor({
    sessionId,
    lines,
  }: {
    sessionId: SessionId | null;
    lines: string[];
  }): Meeting {
    const savedRounds =
      sessionId === null
        ? []
        : conversations
            .of(sessionId)
            .insights()
            .map((insight) => insight.analysis_round);
    return {
      sessionId,
      lines,
      analysedUpTo: lines.length,
      round: Math.max(0, ...savedRounds),
      shownRound: 0,
      lastRoundAt: null,
      latest: null,
      asked: [],
    };
  }

  function show(analysis: Analysis): void {
    windows.send({
      window: "listen",
      channel: "listen:insights",
      args: [{ ...analysis, presetId: choice.presetId }],
    });
  }

  function startsQuestionRound({
    at,
    stream,
    said,
  }: {
    at: Meeting;
    stream: AudioStream;
    said: string;
  }): boolean {
    const { minWords, minSecondsApart } = triggers.questionRound;
    return (
      stream === "them" &&
      QUESTION_END.test(said) &&
      said.split(/\s+/).length >= minWords &&
      (at.lastRoundAt === null ||
        now() - at.lastRoundAt >= minSecondsApart * 1000)
    );
  }

  function roundIsDue(at: Meeting): boolean {
    const smart = triggers.smartTrigger;
    if (!smart.enabled) {
      const every = triggers.analysisStep || 5;
      return at.lines.length >= every && at.lines.length % every === 0;
    }
    const fresh = at.lines.slice(at.analysedUpTo);
    if (fresh.length < SMART_MIN_LINES) return false;
    const text = fresh.join(" ");
    return (
      roughTokens(text) >= (smart.minTokenCount ?? 12) ||
      text.length >= (smart.minCharCount ?? 50) ||
      fresh.length >= (smart.maxWaitUtterances ?? 5)
    );
  }

  async function answerFor({
    at,
    fresh,
    round,
    question,
  }: {
    at: Meeting;
    fresh: string[];
    round: number;
    question: string | null;
  }): Promise<Analysis | null> {
    const { sessionId } = at;
    try {
      if (sessionId !== null) sessions.touch(sessionId);
      const answer = await listenAgent.answer({
        kind: "listen_analysis",
        presetId: choice.profile,
        role: choice.role,
        previousItems: at.asked.flatMap((analysis) => analysis.actions),
        transcript: fresh.slice(-LINES_PER_ROUND).join("\n"),
        question,
      });
      if (answer.kind === "failed") {
        log.warn(
          { sessionId, round, code: answer.failure.code },
          "Analysis round failed",
        );
        windows.send({
          window: "listen",
          channel: "listen:analysis-failed",
          args: [answer.failure.code],
        });
        return at.latest && withoutReply(at.latest);
      }
      const reading = readAnswer(answer.text);
      if (reading.kind === "unreadable")
        log.warn(
          { sessionId, round, reason: reading.reason },
          "Analysis answer was not the expected JSON",
        );
      const analysis = nextAnalysis({ reading, latest: at.latest });
      if (round > at.shownRound) at.latest = analysis;
      at.asked = [...at.asked, analysis].slice(-ROUNDS_REMEMBERED);
      return analysis;
    } catch (err) {
      log.error({ err, sessionId, round }, "Analysis round broke");
      return at.latest && withoutReply(at.latest);
    }
  }

  function save({
    at,
    round,
    analysis,
  }: {
    at: Meeting;
    round: number;
    analysis: Analysis;
  }): void {
    if (at.sessionId === null) return;
    try {
      conversations.record.insights({
        sessionId: at.sessionId,
        analysisRound: round,
        payload: {
          summary: analysis.summary,
          actions: analysis.actions,
          followUps: analysis.followUps,
          sections: analysis.sections ?? [],
          ...(analysis.reply === undefined ? {} : { reply: analysis.reply }),
        },
      });
    } catch (err) {
      log.error(
        { err, sessionId: at.sessionId, round },
        "Analysis round not saved",
      );
    }
  }

  function withRecap({
    at,
    analysis,
  }: {
    at: Meeting;
    analysis: Analysis;
  }): Analysis {
    if (at.lines.length < (triggers.recapStep || 15) || hasRecap(analysis))
      return analysis;
    const recapped = {
      ...analysis,
      actions: [FIXED_PROMPTS.recap, ...analysis.actions],
    };
    at.asked = at.asked.map((asked) => (asked === analysis ? recapped : asked));
    if (at.latest === analysis) at.latest = recapped;
    return recapped;
  }

  async function runRound({
    at,
    question,
  }: {
    at: Meeting;
    question: string | null;
  }): Promise<void> {
    const fresh = at.lines.slice(at.analysedUpTo);
    at.analysedUpTo = at.lines.length;
    at.round += 1;
    at.lastRoundAt = now();
    const round = at.round;
    log.info(
      { sessionId: at.sessionId, round, lines: fresh.length },
      "Analysis round started",
    );

    const analysis = await answerFor({ at, fresh, round, question });
    if (analysis === null) return;
    save({ at, round, analysis });
    if (round < at.shownRound) {
      log.info(
        { sessionId: at.sessionId, round, shownRound: at.shownRound },
        "Analysis round answered after a newer one; saved, not shown",
      );
      return;
    }
    at.shownRound = round;
    if (at !== meeting) {
      log.info(
        { sessionId: at.sessionId, round },
        "Analysis round ended after its meeting was left; saved, not shown",
      );
      return;
    }
    show(withRecap({ at, analysis }));
  }

  return {
    start({ sessionId }: { sessionId: SessionId }): void {
      meeting = meetingFor({ sessionId, lines: [] });
    },

    resume({
      sessionId,
      transcripts,
      latest,
    }: {
      sessionId: SessionId;
      transcripts: readonly Transcript[];
      latest: InsightPayload | null;
    }): void {
      meeting = {
        ...meetingFor({
          sessionId,
          lines: transcripts.map(
            ({ speaker, text }) =>
              `${(speaker ?? "").toLowerCase()}: ${(text ?? "").trim()}`,
          ),
        }),
        latest,
      };
      log.info(
        { sessionId, lines: meeting.lines.length, restored: latest !== null },
        "Live analysis resumed",
      );
    },

    clear(): void {
      meeting = {
        ...meeting,
        lines: [],
        analysedUpTo: 0,
        latest: null,
        asked: [],
      };
    },

    async hear({
      stream,
      text,
    }: {
      stream: AudioStream;
      text: string;
    }): Promise<void> {
      const said = text.trim();
      if (said.length < SHORTEST_LINE) return;
      const at = meeting;
      at.lines.push(`${stream}: ${said}`);
      if (at.lines.length === 1)
        show({ summary: [], actions: [], followUps: [] });
      if (startsQuestionRound({ at, stream, said }))
        await runRound({ at, question: `${stream}: ${said}` });
      else if (roundIsDue(at)) await runRound({ at, question: null });
    },

    usePreset({ presetId }: { presetId: string | null }): Outcome {
      try {
        const preset = presetId
          ? presets.list().find((candidate) => candidate.id === presetId)
          : undefined;
        if (preset === undefined) {
          if (presetId)
            log.warn(
              { presetId },
              "Analysis preset not found, using the meeting profile",
            );
          choice = noPreset;
          return { success: false, error: "preset_not_found" };
        }
        choice = {
          presetId: preset.id,
          profile: `${profileOf({ presetId: preset.id })}_analysis`,
          role: joinInstructions([preset.prompt, preset.append_text]),
        };
        return { success: true };
      } catch (err) {
        log.warn({ err, presetId }, "Analysis preset not applied");
        choice = { ...choice, role: "" };
        return { success: false, error: errorMessage(err) };
      }
    },

    preset(): PresetChoice {
      return choice;
    },

    lines(): string[] {
      return [...meeting.lines];
    },

    latest(): Analysis | null {
      return meeting.latest;
    },
  };
}
