import { logger } from "@/main/logger/logger";
import type { AgentFailure } from "@/shared/agent-contract";
import {
  NO_CONTENT,
  type AnswerContent,
  type AskAnswer,
  type FinishedAnswer,
} from "@/shared/ask-thread";
import type { Outcome } from "@/shared/ipc-types";
import type { AnswerSoFar, AskLoopEnd } from "./ask-loop";

const log = logger.child({ module: "AskTurn" });

const STOPPED: Outcome = { success: false, error: "The answer was stopped." };

const NOT_ANSWERED: AgentFailure = {
  code: "rejected",
  message: "Whisper could not answer this question.",
};

export function startTurn({
  turnId,
  show,
  onEnd,
}: {
  turnId: number;
  show: (answer: AskAnswer) => void;
  onEnd: (answer: FinishedAnswer) => void;
}) {
  const controller = new AbortController();
  let content: AnswerContent = NO_CONTENT;
  let ended = false;

  function end(answer: FinishedAnswer) {
    if (ended) return;
    ended = true;
    show(answer);
    onEnd(answer);
  }

  const interrupt = () => end({ ...content, kind: "interrupted" });

  return {
    signal: controller.signal,

    progress: ({ activity, ...soFar }: AnswerSoFar) => {
      if (ended) return;
      content = soFar;
      show({ ...soFar, kind: "streaming", activity });
    },

    stop({ reason }: { reason: string }) {
      if (ended) return;
      log.info({ turnId, reason }, "Ask question stopped");
      controller.abort(reason);
      interrupt();
    },

    async settle(answering: Promise<AskLoopEnd>): Promise<Outcome> {
      const result = await answering.catch((err: unknown): AskLoopEnd => {
        log.error({ err, turnId }, "Ask question broke off");
        return { kind: "failed", failure: NOT_ANSWERED, content };
      });
      switch (result.kind) {
        case "cancelled":
          interrupt();
          return STOPPED;
        case "stopped":
          interrupt();
          return { success: true };
        case "failed": {
          if (ended) return STOPPED;
          const { code, message } = result.failure;
          log.warn({ turnId, code }, "Ask failed");
          end({ ...result.content, kind: "failed", code, error: message });
          return { success: false, error: message };
        }
        case "answered":
          end({ ...result.content, kind: "done" });
          return { success: true };
        default: {
          const _exhaustive: never = result;
          return _exhaustive;
        }
      }
    },
  };
}

export type Turn = ReturnType<typeof startTurn>;
