import { z } from "zod";
import { userIdOf, type ReadCurrentUser } from "@/main/auth/current-user";
import type { Repositories } from "@/main/db/create-repositories";
import type { ListenAgent } from "@/main/agent/listen-agent";
import { logger } from "@/main/logger/logger";
import type { Presets } from "@/main/presets/presets";
import type { SessionId } from "@/shared/session-id";

const log = logger.child({ module: "SessionSummary" });

const MeetingSummarySchema = z.object({
  title: z.string().nullish(),
  summary: z.string().nullish(),
  key_topics: z.unknown().optional(),
  action_items: z.unknown().optional(),
});

type MeetingSummary = z.infer<typeof MeetingSummarySchema>;

type Answer =
  | { kind: "summary"; summary: MeetingSummary; text: string }
  | { kind: "unreadable"; text: string }
  | { kind: "none" };

export type SessionSummaryDependencies = {
  listenAgent: Pick<ListenAgent, "answer">;
  presets: Pick<Presets, "current">;
  repositories: {
    session: Pick<Repositories["session"], "getById" | "updateTitle">;
    conversations: Pick<Repositories["conversations"], "record" | "of">;
  };
  currentUser: ReadCurrentUser;
};

export type SessionSummary = ReturnType<typeof createSessionSummary>;

function parseAnswer({ text }: { text: string }): Answer {
  const json = text.match(/```(?:json)?\s*(\{[\s\S]*?\})\s*```/i)?.[1] ?? text;
  try {
    return {
      kind: "summary",
      summary: MeetingSummarySchema.parse(JSON.parse(json)),
      text,
    };
  } catch {
    return { kind: "unreadable", text };
  }
}

export function createSessionSummary({
  listenAgent,
  presets,
  repositories,
  currentUser,
}: SessionSummaryDependencies) {
  async function ask({
    sessionId,
    transcript,
  }: {
    sessionId: SessionId;
    transcript: string;
  }): Promise<Answer> {
    try {
      const owner = repositories.session.getById(sessionId)?.uid;
      if (owner !== userIdOf(currentUser())) {
        log.info({ sessionId }, "No summary asked: the account has changed");
        return { kind: "none" };
      }
      const reply = await listenAgent.answer({
        kind: "summary",
        presetId: "comprehensive_summary",
        personalization: presets.current().personalization,
        transcript,
      });
      if (reply.kind === "failed") {
        log.warn(
          { sessionId, code: reply.failure.code },
          "Meeting summary could not be made",
        );
        return { kind: "none" };
      }
      const answer = parseAnswer({ text: reply.text.trim() });
      if (answer.kind === "unreadable")
        log.warn({ sessionId }, "Meeting summary answer is not JSON");
      return answer;
    } catch (err) {
      log.warn({ err, sessionId }, "Meeting summary could not be made");
      return { kind: "none" };
    }
  }

  function saveLatestRound({
    sessionId,
    text,
  }: {
    sessionId: SessionId;
    text: string;
  }): boolean {
    const latest = repositories.conversations.of(sessionId).insights().at(-1);
    if (!latest) return false;
    repositories.conversations.record.summary({
      sessionId,
      tldr: "Key points from the last live analysis.",
      text,
      bullet_json: JSON.stringify(latest.payload.summary),
      action_json: JSON.stringify([]),
      model: "latest_insights",
    });
    log.info(
      { sessionId, round: latest.analysis_round },
      "Latest analysis round saved as the session summary",
    );
    return true;
  }

  function rename({
    sessionId,
    title,
  }: {
    sessionId: SessionId;
    title: string | null | undefined;
  }): void {
    if (!title || title === "Meeting Summary") return;
    try {
      repositories.session.updateTitle({ id: sessionId, title });
      log.info({ sessionId, title }, "Session title updated");
    } catch (err) {
      log.warn({ err, sessionId }, "Could not update session title");
    }
  }

  return {
    async write({ sessionId }: { sessionId: SessionId }): Promise<void> {
      try {
        const transcripts = repositories.conversations
          .of(sessionId)
          .transcripts();
        const transcript = transcripts
          .map((t) => `${t.speaker || "Unknown"}: ${t.text || ""}`.trim())
          .join("\n");
        if (!transcript.trim()) {
          log.info({ sessionId }, "No transcript, no session summary");
          return;
        }

        const answer = await ask({ sessionId, transcript });
        switch (answer.kind) {
          case "summary":
            repositories.conversations.record.summary({
              sessionId,
              tldr: answer.summary.summary ?? null,
              text: answer.text,
              bullet_json: JSON.stringify(answer.summary.key_topics || []),
              action_json: JSON.stringify(answer.summary.action_items || []),
              model: "comprehensive_summary",
            });
            log.info({ sessionId }, "Meeting summary saved");
            rename({ sessionId, title: answer.summary.title });
            return;
          case "unreadable":
            if (saveLatestRound({ sessionId, text: answer.text })) return;
            repositories.conversations.record.summary({
              sessionId,
              tldr: `Meeting transcript analysis completed. ${transcripts.length} conversation ${transcripts.length === 1 ? "turn" : "turns"} recorded.`,
              text: answer.text,
              bullet_json: JSON.stringify(["Meeting recorded"]),
              action_json: JSON.stringify([]),
              model: "comprehensive_summary",
            });
            log.info({ sessionId }, "Placeholder session summary saved");
            return;
          case "none":
            saveLatestRound({ sessionId, text: "" });
            return;
        }
      } catch (err) {
        log.warn({ err, sessionId }, "Failed to save the session summary");
      }
    },
  };
}
