import type {
  AgentContentBlock,
  AgentErrorCode,
  ConversationToolCall,
  CreditsAfterCall,
  WebToolName,
} from "@/shared/agent-contract";

export const CREDITS: CreditsAfterCall = {
  creditsCharged: 2,
  chargedMc: 2000,
  balance: 98,
  balanceMc: 98000,
};

export const SERVER_MESSAGES: Record<AgentErrorCode, string> = {
  out_of_credits: "Not enough Credits for this request.",
  refusal: "The model declined to answer this request.",
  loop_cap: "This answer used too many tool rounds. Ask again to continue.",
  upstream: "The AI service failed. Try again.",
  context_full: "This conversation is too long. Start a new one.",
  model_not_allowed: "This model needs a paid plan.",
};

export const sse = ({ event, data }: { event: string; data: unknown }) =>
  `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;

export const textEvent = (delta: string) =>
  sse({ event: "text", data: { delta } });

export const thinkingEvent = () => sse({ event: "thinking", data: {} });

export const thinkingDeltaEvent = (delta: string) =>
  sse({ event: "thinking_delta", data: { delta } });

export const serverToolEvent = (name: WebToolName) =>
  sse({ event: "server_tool", data: { name } });

export const toolCallEvent = ({
  calls,
  before = [],
  containerId = null,
}: {
  calls: ConversationToolCall[];
  before?: AgentContentBlock[];
  containerId?: string | null;
}) =>
  sse({
    event: "tool_call",
    data: {
      assistantContent: [
        ...before,
        ...calls.map(({ id, name, input }) => ({
          type: "tool_use",
          id,
          name,
          input,
        })),
      ],
      calls,
      containerId,
      ...CREDITS,
    },
  });

export const doneEvent = ({
  assistantContent,
  stopReason = "end_turn",
  containerId = null,
}: {
  assistantContent: AgentContentBlock[];
  stopReason?: string;
  containerId?: string | null;
}) =>
  sse({
    event: "done",
    data: { stopReason, assistantContent, containerId, ...CREDITS },
  });

export const errorEvent = (
  code: AgentErrorCode,
  { charged }: { charged?: CreditsAfterCall } = {},
) =>
  sse({
    event: "error",
    data: { code, message: SERVER_MESSAGES[code], ...charged },
  });

export const answer = (...pieces: string[]): string[] => [
  ...pieces.map(textEvent),
  doneEvent({ assistantContent: [{ type: "text", text: pieces.join("") }] }),
];

export const COMPACTION_BLOCK: AgentContentBlock = {
  type: "compaction",
  content: "Summary of the chat so far.",
};

export const compacted = (): string[] => [
  doneEvent({ assistantContent: [COMPACTION_BLOCK], stopReason: "compaction" }),
];
