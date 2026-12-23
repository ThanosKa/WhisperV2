import { z } from "zod";
import type {
  AgentContentBlock,
  AgentProgress,
  ConversationToolCall,
} from "@/shared/agent-contract";
import type { AskStep } from "@/shared/ask-thread";

type WebTool = Extract<AgentProgress, { event: "server_tool" }>["data"]["name"];

type LoggedStep = { toolUseId: string | null; step: AskStep };

const WebToolUseSchema = z.object({
  type: z.literal("server_tool_use"),
  id: z.string(),
  name: z.enum(["web_search", "web_fetch"]),
  input: z.object({
    query: z.string().optional(),
    url: z.string().optional(),
  }),
});

const FailedResultSchema = z.object({
  tool_use_id: z.string(),
  content: z.object({ type: z.string().endsWith("_error") }),
});

const SearchInputSchema = z.object({ query: z.string() });

function webStep({ name, at }: { name: WebTool; at: number }): AskStep {
  switch (name) {
    case "web_search":
      return { kind: "web_search", query: null, at, failed: false };
    case "web_fetch":
      return { kind: "web_fetch", url: null, at, failed: false };
    default: {
      const _exhaustive: never = name;
      return _exhaustive;
    }
  }
}

function conversationStep({
  call,
  title,
  at,
  failed,
}: {
  call: ConversationToolCall;
  title: string;
  at: number;
  failed: boolean;
}): AskStep {
  switch (call.name) {
    case "search_conversations": {
      const input = SearchInputSchema.safeParse(call.input);
      const query = input.success ? input.data.query : null;
      return { kind: "search_conversations", query, at, failed };
    }
    case "read_conversation":
      return { kind: "read_conversation", title, at, failed };
    default: {
      const _exhaustive: never = call.name;
      return _exhaustive;
    }
  }
}

export function createStepLog() {
  let logged: LoggedStep[] = [];
  let running: AskStep | null = null;

  const settle = () => {
    if (running === null) return;
    logged.push({ toolUseId: null, step: running });
    running = null;
  };

  const fillIn = ({ block }: { block: AgentContentBlock }) => {
    const use = WebToolUseSchema.safeParse(block);
    if (use.success) {
      const { id, name, input } = use.data;
      const open = logged.find(
        ({ toolUseId, step }) => toolUseId === null && step.kind === name,
      );
      if (open === undefined) return;
      open.toolUseId = id;
      if (open.step.kind === "web_search")
        open.step = { ...open.step, query: input.query ?? null };
      if (open.step.kind === "web_fetch")
        open.step = { ...open.step, url: input.url ?? null };
      return;
    }
    const result = FailedResultSchema.safeParse(block);
    if (!result.success) return;
    logged = logged.map((entry) =>
      entry.toolUseId === result.data.tool_use_id
        ? { ...entry, step: { ...entry.step, failed: true } }
        : entry,
    );
  };

  return {
    steps: (): AskStep[] => logged.map(({ step }) => step),
    webToolStarted: ({ name, at }: { name: WebTool; at: number }) => {
      settle();
      running = webStep({ name, at });
    },
    settle,
    roundEnded: ({ content }: { content: AgentContentBlock[] }) => {
      settle();
      for (const block of content) fillIn({ block });
    },
    conversationToolRan: (ran: {
      call: ConversationToolCall;
      title: string;
      at: number;
      failed: boolean;
    }) => {
      logged.push({ toolUseId: ran.call.id, step: conversationStep(ran) });
    },
  };
}
