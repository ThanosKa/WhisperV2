import { z } from "zod";

export const AI_MODEL_IDS = [
  "claude-fable-5-2",
  "claude-opus-5-6",
  "claude-sonnet-5-6",
  "claude-haiku-5-5",
] as const;
export type AiModelId = (typeof AI_MODEL_IDS)[number];

export const AI_MODELS = {
  "claude-fable-5-2": {
    label: "Fable 5.2",
    description: "The most capable model, for the hardest questions.",
  },
  "claude-opus-5-6": {
    label: "Opus 5.6",
    description: "Deep reasoning for complex questions and long calls.",
  },
  "claude-sonnet-5-6": {
    label: "Sonnet 5.6",
    description: "Strong answers at a balanced speed and cost.",
  },
  "claude-haiku-5-5": {
    label: "Haiku 5.5",
    description: "The fastest and cheapest, for quick help during a call.",
  },
} as const satisfies Record<AiModelId, { label: string; description: string }>;

export const EFFORTS = ["low", "medium", "high", "xhigh", "max"] as const;
export type Effort = (typeof EFFORTS)[number];

export const EFFORT_LABELS = {
  low: "Low",
  medium: "Medium (Recommended)",
  high: "High",
  xhigh: "Extra high",
  max: "Max",
} as const satisfies Record<Effort, string>;

export const AiChoiceSchema = z.object({
  model: z.enum(AI_MODEL_IDS),
  effort: z.enum(EFFORTS),
});
export type AiChoice = z.infer<typeof AiChoiceSchema>;

export const AiSettingsSchema = z.object({
  ask: AiChoiceSchema,
  listen: AiChoiceSchema,
  allowedModels: z.array(z.enum(AI_MODEL_IDS)),
});
export type AiSettings = z.infer<typeof AiSettingsSchema>;

export type AiSettingsChange = Pick<AiSettings, "ask" | "listen">;

export const AGENT_KINDS = ["ask", "listen_analysis", "summary"] as const;
export type AgentKind = (typeof AGENT_KINDS)[number];

export const PROMPT_VERSIONS = [
  "ask-v1",
  "ask-v2",
  "listen_analysis-v1",
  "listen_analysis-v2",
  "summary-v1",
  "summary-v2",
] as const;
export type PromptVersion = (typeof PROMPT_VERSIONS)[number];

export const PROMPT_VERSION_OF = {
  ask: "ask-v2",
  listen_analysis: "listen_analysis-v2",
  summary: "summary-v2",
} as const satisfies Record<AgentKind, PromptVersion>;

export const CONVERSATION_TOOL_NAMES = [
  "search_conversations",
  "read_conversation",
] as const;

export const WEB_TOOL_NAMES = ["web_search", "web_fetch"] as const;
export type WebToolName = (typeof WEB_TOOL_NAMES)[number];

export const AGENT_ERROR_CODES = [
  "out_of_credits",
  "refusal",
  "loop_cap",
  "upstream",
  "context_full",
  "model_not_allowed",
] as const;
export type AgentErrorCode = (typeof AGENT_ERROR_CODES)[number];

export const DONE_STOP_REASONS = [
  "end_turn",
  "max_tokens",
  "stop_sequence",
  "pause_turn",
  "compaction",
] as const;

export type AgentContentBlock = { type: string; [key: string]: unknown };

export type AgentQuestion = {
  role: "user";
  content: string | AgentContentBlock[];
  effort?: Effort;
};

export type AgentMessage =
  | AgentQuestion
  | { role: "assistant"; content: string | AgentContentBlock[] };

export type AgentRequest = {
  conversationId: string;
  kind: AgentKind;
  presetId: string | null;
  role?: string | null;
  personalization?: string;
  model: AiModelId;
  effort: Effort;
  promptVersion: PromptVersion;
  messages: AgentMessage[];
  containerId?: string | null;
  compact?: boolean;
};

const ContentBlockSchema = z.custom<AgentContentBlock>(
  (value) => z.object({ type: z.string() }).loose().safeParse(value).success,
);

const CreditsAfterCallSchema = z.object({
  creditsCharged: z.number(),
  chargedMc: z.number(),
  balance: z.number(),
  balanceMc: z.number(),
});
export type CreditsAfterCall = z.infer<typeof CreditsAfterCallSchema>;

const ConversationToolCallSchema = z.object({
  id: z.string(),
  name: z.enum(CONVERSATION_TOOL_NAMES),
  input: z.unknown(),
});
export type ConversationToolCall = z.infer<typeof ConversationToolCallSchema>;

const ToolCallDataSchema = CreditsAfterCallSchema.extend({
  assistantContent: z.array(ContentBlockSchema),
  calls: z.array(ConversationToolCallSchema).min(1),
  containerId: z.string().nullable(),
});

const DoneDataSchema = CreditsAfterCallSchema.extend({
  stopReason: z.enum(DONE_STOP_REASONS),
  assistantContent: z.array(ContentBlockSchema),
  containerId: z.string().nullable(),
});

const ErrorBaseSchema = z.object({
  code: z.enum(AGENT_ERROR_CODES),
  message: z.string(),
});

const ErrorDataSchema = z.union([
  CreditsAfterCallSchema.extend(ErrorBaseSchema.shape),
  ErrorBaseSchema,
]);

export const AgentEventSchema = z.discriminatedUnion("event", [
  z.object({
    event: z.literal("text"),
    data: z.object({ delta: z.string() }),
  }),
  z.object({ event: z.literal("thinking"), data: z.object({}) }),
  z.object({
    event: z.literal("thinking_delta"),
    data: z.object({ delta: z.string() }),
  }),
  z.object({
    event: z.literal("server_tool"),
    data: z.object({ name: z.enum(WEB_TOOL_NAMES) }),
  }),
  z.object({ event: z.literal("tool_call"), data: ToolCallDataSchema }),
  z.object({ event: z.literal("done"), data: DoneDataSchema }),
  z.object({ event: z.literal("error"), data: ErrorDataSchema }),
]);
export type AgentEvent = z.infer<typeof AgentEventSchema>;

export const AGENT_EVENT_NAMES = [
  "text",
  "thinking",
  "thinking_delta",
  "server_tool",
  "tool_call",
  "done",
  "error",
] as const satisfies readonly AgentEvent["event"][];

export const AGENT_FAILURE_CODES = [
  ...AGENT_ERROR_CODES,
  "signed_out",
  "rejected",
  "network",
  "bad_response",
  "cut_off",
] as const;
export type AgentFailureCode = (typeof AGENT_FAILURE_CODES)[number];

export type AgentFailure = { code: AgentFailureCode; message: string };

export type AiSettingsResult =
  | { kind: "loaded"; settings: AiSettings }
  | { kind: "failed"; failure: AgentFailure };
