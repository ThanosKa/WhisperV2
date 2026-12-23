import { z } from "zod";
import type { AgentClient, AgentProgress } from "@/main/agent/agent-client";
import type { AskChats, AskInstructions } from "@/main/db/ask-chats";
import { logger } from "@/main/logger/logger";
import {
  type AgentContentBlock,
  type AgentFailure,
  type AgentMessage,
  type AgentQuestion,
  type AgentRequest,
  type AiChoice,
  type ConversationToolCall,
  type Effort,
  type PromptVersion,
} from "@/shared/agent-contract";
import {
  CitationSchema,
  NO_CONTENT,
  type AnswerContent,
  type AskActivity,
  type AskChatId,
  type Citation,
  type ContextSize,
} from "@/shared/ask-thread";
import { createStepLog } from "./ask-steps";
import type { ConversationTools } from "./conversation-tools";

const log = logger.child({ module: "AskLoop" });

export const COMPACT_AT_TOKENS = 150_000;
const COMPACT_AT_TOKENS_HAIKU = 95_000;
const TOKENS_PER_IMAGE = 1_600;

const compactionThreshold = ({ model }: AiChoice): number =>
  model === "claude-haiku-5-5" ? COMPACT_AT_TOKENS_HAIKU : COMPACT_AT_TOKENS;

function inferredTokens(messages: AgentMessage[]): number {
  let images = 0;
  const counted = JSON.stringify(messages, (key, value: unknown) => {
    if (key === "type" && value === "image") images += 1;
    return key === "data" || key === "signature" ? undefined : value;
  });
  return (
    Math.ceil(Buffer.byteLength(counted, "utf8") / 3) +
    images * TOKENS_PER_IMAGE
  );
}

export const contextSize = ({
  ai,
  messages,
}: {
  ai: AiChoice;
  messages: AgentMessage[];
}): ContextSize => ({
  tokens: inferredTokens(messages),
  limit: compactionThreshold(ai),
});

export function effortInForce({
  ai,
  messages,
}: {
  ai: AiChoice;
  messages: AgentMessage[];
}): Effort {
  const changes = messages.flatMap((message) =>
    message.role === "user" && message.effort !== undefined
      ? [message.effort]
      : [],
  );
  return changes.at(-1) ?? ai.effort;
}

const SUMMARIZING: AskActivity = { kind: "summarizing" };

const CUT_OFF: AgentFailure = {
  code: "cut_off",
  message: "The answer reached its length limit and stopped early.",
};

const PAUSED_WITHOUT_PROGRESS: AgentFailure = {
  code: "bad_response",
  message: "The answer paused without going on.",
};

const WebCitationSchema = z.object({
  url: CitationSchema.shape.url,
  title: z.string().nullish(),
});

function citedIn(content: AgentContentBlock[]): Citation[] {
  return content.flatMap((block) => {
    if (block.type !== "text" || !Array.isArray(block.citations)) return [];
    return block.citations.flatMap((raw: unknown) => {
      const parsed = WebCitationSchema.safeParse(raw);
      if (!parsed.success) return [];
      const { url, title } = parsed.data;
      return [{ url, title: title || new URL(url).hostname }];
    });
  });
}

function addCitations({
  known,
  content,
}: {
  known: Citation[];
  content: AgentContentBlock[];
}): Citation[] {
  const seen = new Set(known.map(({ url }) => url));
  const added = citedIn(content).filter(({ url }) => {
    if (seen.has(url)) return false;
    seen.add(url);
    return true;
  });
  return added.length === 0 ? known : [...known, ...added];
}

export type AskLoopChat = {
  readonly id: AskChatId;
  readonly promptVersion: PromptVersion;
  ai: AiChoice;
  readonly tools: ConversationTools;
  containerId: string | null;
};

export type AnswerSoFar = AnswerContent & { activity: AskActivity | null };

export type AskLoopEnd =
  | { kind: "cancelled" }
  | { kind: "stopped"; content: AnswerContent }
  | { kind: "failed"; failure: AgentFailure; content: AnswerContent }
  | { kind: "answered"; content: AnswerContent };

type Compaction =
  | { kind: "compacted" }
  | { kind: "no_summary" }
  | { kind: "failed"; failure: AgentFailure }
  | { kind: "aborted" };

export function createAskLoop({
  agent,
  askChats,
}: {
  agent: Pick<AgentClient, "call">;
  askChats: Pick<AskChats, "toSend" | "append" | "keepRequest">;
}) {
  const requestFor = ({
    chat,
    instructions,
    messages,
    compact,
  }: {
    chat: AskLoopChat;
    instructions: AskInstructions;
    messages: AgentMessage[];
    compact: boolean;
  }): AgentRequest => ({
    conversationId: chat.id,
    kind: "ask",
    presetId: instructions.presetId,
    role: instructions.role,
    model: chat.ai.model,
    effort: chat.ai.effort,
    promptVersion: chat.promptVersion,
    messages,
    containerId: chat.containerId,
    ...(compact ? { compact: true } : {}),
  });

  const keepRequest = ({
    chat,
    instructions,
  }: {
    chat: AskLoopChat;
    instructions: AskInstructions;
  }): void =>
    askChats.keepRequest({
      chatId: chat.id,
      effort: chat.ai.effort,
      instructions,
      containerId: chat.containerId,
    });

  async function compact({
    chat,
    instructions,
    signal,
  }: {
    chat: AskLoopChat;
    instructions: AskInstructions;
    signal: AbortSignal;
  }): Promise<Compaction> {
    const messages = askChats.toSend(chat.id);
    log.info(
      { chatId: chat.id, messages: messages.length },
      "Compacting Ask chat",
    );
    const result = await agent.call({
      request: requestFor({ chat, instructions, messages, compact: true }),
      signal,
    });
    switch (result.kind) {
      case "aborted":
      case "failed":
        return result;
      case "tool_call":
      case "done": {
        chat.containerId = result.containerId;
        keepRequest({ chat, instructions });
        const summarized = result.assistantContent.some(
          ({ type }) => type === "compaction",
        );
        if (!summarized) {
          log.warn({ chatId: chat.id }, "Compaction returned no summary");
          return { kind: "no_summary" };
        }
        askChats.append({
          chatId: chat.id,
          message: { role: "assistant", content: result.assistantContent },
        });
        return { kind: "compacted" };
      }
      default: {
        const _exhaustive: never = result;
        return _exhaustive;
      }
    }
  }

  function runTools({
    chat,
    calls,
    onRan,
  }: {
    chat: AskLoopChat;
    calls: ConversationToolCall[];
    onRan: (ran: { call: ConversationToolCall; failed: boolean }) => void;
  }): AgentContentBlock[] {
    return calls.map((call) => {
      const outcome = chat.tools.run({
        name: call.name,
        input: call.input,
        currentChatId: chat.id,
      });
      onRan({ call, failed: outcome.isError });
      return {
        type: "tool_result",
        tool_use_id: call.id,
        content: outcome.content,
        is_error: outcome.isError,
      };
    });
  }

  function appendQuestion({
    chat,
    question,
    effort,
  }: {
    chat: AskLoopChat;
    question: AgentQuestion;
    effort: Effort;
  }) {
    const earlier = askChats.toSend(chat.id);
    if (earlier.length === 0) chat.ai = { ...chat.ai, effort };
    const changed =
      effort !== effortInForce({ ai: chat.ai, messages: earlier });
    askChats.append({
      chatId: chat.id,
      message: changed ? { ...question, effort } : question,
    });
  }

  async function answer({
    chat,
    model,
    instructions,
    effort,
    composeQuestion,
    signal,
    onProgress,
    onSummarized,
  }: {
    chat: AskLoopChat;
    model: AiChoice["model"];
    instructions: AskInstructions;
    effort: Effort;
    composeQuestion: () => AgentQuestion;
    signal: AbortSignal;
    onProgress: (soFar: AnswerSoFar) => void;
    onSummarized: () => void;
  }): Promise<AskLoopEnd> {
    chat.ai = { ...chat.ai, model };
    const earlier = askChats.toSend(chat.id);
    const size = contextSize({ ai: chat.ai, messages: earlier });
    if (earlier.length > 0 && size.tokens > size.limit) {
      onProgress({ ...NO_CONTENT, activity: SUMMARIZING });
      const compaction = await compact({ chat, instructions, signal });
      if (compaction.kind === "compacted") onSummarized();
      if (compaction.kind === "aborted") return { kind: "cancelled" };
      if (compaction.kind === "failed")
        return {
          kind: "failed",
          failure: compaction.failure,
          content: NO_CONTENT,
        };
    }

    const question = composeQuestion();
    appendQuestion({ chat, question, effort });
    keepRequest({ chat, instructions });

    const {
      thinkingMs: _notYet,
      steps: _noSteps,
      ...soFar
    }: AnswerContent = NO_CONTENT;
    const stepLog = createStepLog();
    let startsParagraph = false;
    let activity: AskActivity | null = null;
    let roundText = "";
    let blockThinking = "";
    let thinkingSince: number | null = null;
    let thoughtMs = 0;
    const endThinking = () => {
      if (thinkingSince === null) return;
      thoughtMs += Date.now() - thinkingSince;
      thinkingSince = null;
    };
    const thinkingMs = (): number | null =>
      soFar.thinking !== "" && (thinkingSince === null || thoughtMs > 0)
        ? thoughtMs
        : null;
    const content = (): AnswerContent => ({
      ...soFar,
      thinkingMs: thinkingMs(),
      steps: stepLog.steps(),
    });
    const report = () => onProgress({ ...content(), activity });
    const failed = (failure: AgentFailure): AskLoopEnd => ({
      kind: "failed",
      failure,
      content: content(),
    });

    const onEvent = (event: AgentProgress) => {
      stepLog.settle();
      switch (event.event) {
        case "text":
          endThinking();
          if (startsParagraph && soFar.text !== "") soFar.text += "\n\n";
          startsParagraph = false;
          roundText += event.data.delta;
          soFar.text += event.data.delta;
          activity = null;
          break;
        case "thinking":
          endThinking();
          thinkingSince = Date.now();
          blockThinking = "";
          activity = { kind: "thinking" };
          break;
        case "thinking_delta":
          if (blockThinking === "" && soFar.thinking !== "")
            soFar.thinking = `${soFar.thinking.trimEnd()}\n\n`;
          blockThinking += event.data.delta;
          soFar.thinking += event.data.delta;
          break;
        case "server_tool":
          endThinking();
          startsParagraph = true;
          stepLog.webToolStarted({
            name: event.data.name,
            at: soFar.text.length,
          });
          activity = { kind: event.data.name };
          break;
        default: {
          const _exhaustive: never = event;
          return _exhaustive;
        }
      }
      report();
    };

    report();
    let compactedForContext = false;
    while (true) {
      roundText = "";
      startsParagraph = true;
      const result = await agent.call({
        request: requestFor({
          chat,
          instructions,
          messages: askChats.toSend(chat.id),
          compact: false,
        }),
        signal,
        onEvent,
      });
      if (result.kind !== "aborted") endThinking();
      switch (result.kind) {
        case "aborted":
          log.info({ chatId: chat.id }, "Ask answer stopped");
          return { kind: "stopped", content: content() };
        case "failed": {
          const retryAfterCompaction =
            result.failure.code === "context_full" &&
            !compactedForContext &&
            soFar.text === "";
          if (!retryAfterCompaction) {
            const keepsText =
              !signal.aborted &&
              result.failure.code !== "refusal" &&
              roundText !== "";
            if (keepsText)
              askChats.append({
                chatId: chat.id,
                message: {
                  role: "assistant",
                  content: [{ type: "text", text: roundText }],
                },
              });
            return failed(result.failure);
          }
          compactedForContext = true;
          activity = SUMMARIZING;
          report();
          const compaction = await compact({ chat, instructions, signal });
          activity = null;
          switch (compaction.kind) {
            case "aborted":
              return { kind: "stopped", content: content() };
            case "failed":
              return failed(compaction.failure);
            case "no_summary":
              return failed(result.failure);
            case "compacted":
              onSummarized();
              appendQuestion({ chat, question, effort });
              log.info({ chatId: chat.id }, "Ask retried after compaction");
              break;
            default: {
              const _exhaustive: never = compaction;
              return _exhaustive;
            }
          }
          break;
        }
        case "tool_call": {
          chat.containerId = result.containerId;
          keepRequest({ chat, instructions });
          soFar.citations = addCitations({
            known: soFar.citations,
            content: result.assistantContent,
          });
          stepLog.roundEnded({ content: result.assistantContent });
          const results = runTools({
            chat,
            calls: result.calls,
            onRan: ({ call, failed: toolFailed }) =>
              stepLog.conversationToolRan({
                call,
                title: chat.tools.titleOf(call.input),
                at: soFar.text.length,
                failed: toolFailed,
              }),
          });
          askChats.append({
            chatId: chat.id,
            message: { role: "assistant", content: result.assistantContent },
          });
          askChats.append({
            chatId: chat.id,
            message: { role: "user", content: results },
          });
          const last = result.calls.at(-1);
          activity =
            last?.name === "read_conversation"
              ? {
                  kind: "reading_conversation",
                  title: chat.tools.titleOf(last.input),
                }
              : { kind: "searching_conversations" };
          log.info(
            { chatId: chat.id, tools: result.calls.map(({ name }) => name) },
            "Ask tools ran",
          );
          report();
          break;
        }
        case "done": {
          chat.containerId = result.containerId;
          keepRequest({ chat, instructions });
          stepLog.roundEnded({ content: result.assistantContent });
          soFar.citations = addCitations({
            known: soFar.citations,
            content: result.assistantContent,
          });
          if (result.assistantContent.length > 0)
            askChats.append({
              chatId: chat.id,
              message: { role: "assistant", content: result.assistantContent },
            });
          if (result.stopReason === "max_tokens") return failed(CUT_OFF);
          if (result.stopReason !== "pause_turn") {
            log.info(
              { chatId: chat.id, stopReason: result.stopReason },
              "Ask answered",
            );
            return {
              kind: "answered",
              content: content(),
            };
          }
          if (result.assistantContent.length === 0)
            return failed(PAUSED_WITHOUT_PROGRESS);
          report();
          break;
        }
        default: {
          const _exhaustive: never = result;
          return _exhaustive;
        }
      }
    }
  }

  return { answer };
}

export type AskLoop = ReturnType<typeof createAskLoop>;
