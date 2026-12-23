import { z } from "zod";
import { SessionIdSchema } from "./session-id";
import type { ResolvedPreset } from "./preset";
import {
  AskChatIdSchema,
  type AskChatSummary,
  type AskScreenshot,
  type AskState,
} from "./ask-thread";
import {
  AiChoiceSchema,
  type AgentFailureCode,
  type AiSettings,
  type AiSettingsResult,
} from "./agent-contract";
import type { Credits } from "./credits";
import {
  RectangleSchema,
  StrandedSessionInfoSchema,
  type DisplayList,
  type ListenResult,
  type Outcome,
  type PermissionResult,
  type Rectangle,
  type SignInStart,
  type StrandedSessionInfo,
  type SystemPermissions,
  SystemSettingsPaneSchema,
  type UserState,
} from "./ipc-types";
import { SESSION_TITLE_MAX_LENGTH } from "./session-title";

const result = <T>() => z.custom<T>();

const none = z.undefined();
const noArgs = z.tuple([]);
export const ListenActionSchema = z.enum([
  "start",
  "pause",
  "resume",
  "finish",
]);
export type ListenAction = z.infer<typeof ListenActionSchema>;
export const HeaderKindSchema = z.enum(["main", "auth", "permission"]);
export type HeaderKind = z.infer<typeof HeaderKindSchema>;
export const ListenStateSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("beforeSession") }),
  z.object({ status: z.literal("inSession"), resumed: z.boolean() }),
  z.object({ status: z.literal("paused") }),
]);
export type ListenState = z.infer<typeof ListenStateSchema>;
export const TranscriptionStopSchema = z.enum([
  "out_of_credits",
  "daily_limit",
]);
export type TranscriptionStop = z.infer<typeof TranscriptionStopSchema>;
export const RecoveryActionSchema = z.enum(["resume", "finalize"]);
export type RecoveryAction = z.infer<typeof RecoveryActionSchema>;
const audioContent = z.object({ data: z.string(), mimeType: z.string() });
const strandedSessionInfo = StrandedSessionInfoSchema.loose();
const windowHeight = z.object({ height: z.number() });
const panelContent = z.object({ height: z.number(), menuRoom: z.number() });
export type PanelContent = z.infer<typeof panelContent>;
export type PanelFit = { tallest: number };

const invoke = {
  "settings:get-app-version": { payload: none, result: result<string>() },
  "settings:get-error-reports": { payload: none, result: result<boolean>() },
  "settings:set-error-reports": {
    payload: z.object({ enabled: z.boolean() }),
    result: result<boolean>(),
  },
  "settings:get-transparency": { payload: none, result: result<number>() },
  "settings:set-transparency": {
    payload: z.object({ transparency: z.number() }),
    result: result<number>(),
  },
  "settings:open-data-folder": { payload: none, result: result<Outcome>() },
  "shortcuts:toggle-all-windows-visibility": {
    payload: none,
    result: result<void>(),
  },
  "app:quit-application": { payload: none, result: result<void>() },
  "settings:check-for-updates": { payload: none, result: result<Outcome>() },
  "settings:install-update": { payload: none, result: result<Outcome>() },

  "permissions:check": {
    payload: none,
    result: result<SystemPermissions>(),
  },
  "permissions:request-microphone": {
    payload: none,
    result: result<PermissionResult>(),
  },
  "permissions:open-system-preferences": {
    payload: z.object({ pane: SystemSettingsPaneSchema }),
    result: result<PermissionResult>(),
  },

  "auth:get-current-user": { payload: none, result: result<UserState>() },
  "auth:start-webapp-auth": { payload: none, result: result<SignInStart>() },
  "settings:sign-out": { payload: none, result: result<{ success: true }>() },

  "ask:send-question": {
    payload: z.object({
      text: z.string(),
      useScreenCapture: z.boolean().optional(),
    }),
    result: result<Outcome>(),
  },
  "ask:ask-again": {
    payload: z.object({
      turnId: z.number().int(),
      text: z.string(),
    }),
    result: result<Outcome>(),
  },
  "listen:send-question-from-summary": {
    payload: z.object({ text: z.string() }),
    result: result<Outcome>(),
  },
  "ask:toggle": { payload: none, result: result<void>() },
  "ask:set-use-screen-capture": {
    payload: z.object({ useScreenCapture: z.boolean() }),
    result: result<void>(),
  },
  "ask:close": { payload: none, result: result<{ success: true }>() },
  "ask:interrupt-stream": { payload: none, result: result<void>() },
  "ask:new-chat": { payload: none, result: result<void>() },
  "ask:use-model": {
    payload: AiChoiceSchema.pick({ model: true }),
    result: result<void>(),
  },
  "ask:list-chats": {
    payload: z.object({ query: z.string() }),
    result: result<AskChatSummary[]>(),
  },
  "ask:open-chat": {
    payload: z.object({ chatId: AskChatIdSchema }),
    result: result<Outcome>(),
  },
  "ask:rename-chat": {
    payload: z.object({
      chatId: AskChatIdSchema,
      title: z.string().trim().min(1).max(SESSION_TITLE_MAX_LENGTH),
    }),
    result: result<Outcome>(),
  },
  "ask:delete-chat": {
    payload: z.object({ chatId: AskChatIdSchema }),
    result: result<Outcome>(),
  },
  "settings:get-ai": { payload: none, result: result<AiSettingsResult>() },
  "settings:set-ai": {
    payload: z.object({ ask: AiChoiceSchema, listen: AiChoiceSchema }),
    result: result<AiSettingsResult>(),
  },
  "settings:get-credits": { payload: none, result: result<Credits | null>() },

  "audio:send-mic-audio": {
    payload: audioContent,
    result: result<ListenResult>(),
  },
  "audio:send-system-audio": {
    payload: audioContent,
    result: result<ListenResult>(),
  },
  "audio:start-macos-system-audio": {
    payload: none,
    result: result<ListenResult>(),
  },
  "audio:stop-macos-system-audio": {
    payload: none,
    result: result<ListenResult>(),
  },
  "audio:is-session-active": { payload: none, result: result<boolean>() },
  "listen:change-session": {
    payload: z.object({ action: ListenActionSchema }),
    result: result<Outcome>(),
  },
  "listen:list-analysis-presets": {
    payload: none,
    result: result<ResolvedPreset[]>(),
  },
  "listen:get-analysis-preset": {
    payload: none,
    result: result<{ presetId: string | null }>(),
  },
  "listen:set-analysis-preset": {
    payload: z.object({ presetId: z.string().nullable() }),
    result: result<Outcome>(),
  },
  "recovery:handle-action": {
    payload: z.object({
      action: RecoveryActionSchema,
      sessionId: SessionIdSchema,
    }),
    result: result<ListenResult>(),
  },
  "listen:get-stranded-session": {
    payload: none,
    result: result<StrandedSessionInfo | null>(),
  },

  "settings:toggle-content-protection": {
    payload: none,
    result: result<boolean>(),
  },
  "settings:get-content-protection-status": {
    payload: none,
    result: result<boolean>(),
  },
  "header:resize": {
    payload: z.object({ width: z.number(), height: z.number() }),
    result: result<void>(),
  },
  "header:get-position": { payload: none, result: result<Rectangle>() },
  "header:move-to": {
    payload: z.object({ x: z.number(), y: z.number() }),
    result: result<void>(),
  },
  "settings:move-window-step": {
    payload: z.object({ direction: z.enum(["left", "right", "up", "down"]) }),
    result: result<void>(),
  },
  "listen:adjust-window-height": {
    payload: panelContent,
    result: result<PanelFit>(),
  },
  "ask:adjust-window-height": {
    payload: panelContent,
    result: result<PanelFit>(),
  },
  "listen:set-window-visibility": {
    payload: z.object({ visible: z.boolean() }),
    result: result<Outcome>(),
  },
  "listen:is-window-visible": { payload: none, result: result<boolean>() },
  "settings:get-displays": { payload: none, result: result<DisplayList>() },
  "settings:move-to-display": {
    payload: z.object({ displayId: z.number() }),
    result: result<Outcome>(),
  },
  "settings:show-permission-onboarding": {
    payload: none,
    result: result<Outcome>(),
  },
  "recovery:show-toast": {
    payload: z.object({
      sessionInfo: strandedSessionInfo,
      headerBounds: RectangleSchema.optional(),
    }),
    result: result<{ success: true }>(),
  },
  "recovery:hide-toast": { payload: none, result: result<void>() },
  "settings:open-personalize-page": { payload: none, result: result<void>() },
  "app:open-external": { payload: z.string(), result: result<void>() },
};

const send = {
  "settings:adjust-window-height": { payload: windowHeight },
  "settings:show": { payload: none },
  "settings:hide": { payload: none },
  "screenshot:show": {
    payload: z.object({
      base64Data: z.string(),
      position: z.object({ x: z.number(), y: z.number() }).optional(),
    }),
  },
  "screenshot:hide": { payload: none },
  "screenshot:cancel-hide": { payload: none },
  "plan:set-visible": {
    payload: z.object({ visible: z.boolean() }),
  },
  "plan:hide": { payload: none },
  "plan:cancel-hide": { payload: none },
  "header:notify-state": { payload: z.object({ state: HeaderKindSchema }) },
  "auth:notify-started": { payload: none },
};

const updateInfo = z.object({
  version: z.string(),
  releaseDate: z.string(),
  releaseName: z.string().nullable().optional(),
});

const event = {
  "auth:user-state-changed": { args: z.tuple([result<UserState>()]) },
  "auth:failed": { args: z.tuple([z.object({ message: z.string() })]) },
  "auth:notify-started": { args: noArgs },
  "settings:show-permission-onboarding": { args: noArgs },

  "listen:state-changed": { args: z.tuple([ListenStateSchema]) },
  "listen:window-visibility": { args: z.tuple([z.boolean()]) },
  "listen:stranded-session-detected": { args: z.tuple([strandedSessionInfo]) },
  "listen:transcription-stopped": {
    args: z.tuple([TranscriptionStopSchema]),
  },
  "listen:analysis-failed": { args: z.tuple([result<AgentFailureCode>()]) },
  "listen:sync-conversation-history": {
    args: z.tuple([z.object({ lines: z.number() })]),
  },
  "listen:stt-update": {
    args: z.tuple([
      z.union([
        z.object({
          speaker: z.string(),
          text: z.string(),
          isPartial: z.boolean(),
          isFinal: z.boolean(),
          timestamp: z.number(),
        }),
        z.object({
          speaker: z.string().nullable(),
          text: z.string().nullable(),
          isPartial: z.literal(false),
          isFinal: z.literal(true),
        }),
      ]),
    ]),
  },
  "listen:insights": {
    args: z.tuple([z.looseObject({ presetId: z.string().nullable() })]),
  },
  "listen:change-capture-state": {
    args: z.tuple([z.object({ status: z.enum(["start", "stop"]) })]),
  },
  "audio:system-audio-data": {
    args: z.tuple([z.object({ data: z.string() })]),
  },
  "listen:presets-updated": {
    args: z.tuple([
      z.object({
        action: z.string(),
        presetId: z.string(),
        title: z.string().optional(),
      }),
    ]),
  },

  "ask:state-update": { args: z.tuple([result<AskState>()]) },
  "ask:screenshot": { args: z.tuple([result<AskScreenshot>()]) },
  "ask:chats-changed": { args: noArgs },
  "credits:changed": { args: z.tuple([result<Credits | null>()]) },
  "settings:ai-changed": { args: z.tuple([result<AiSettings>()]) },
  "settings:transparency-changed": { args: z.tuple([z.number()]) },
  "screenshot:data": { args: z.tuple([z.string()]) },

  "recovery:show-toast": { args: z.tuple([strandedSessionInfo]) },

  "app:update-available": {
    args: z.tuple([updateInfo.extend({ releaseUrl: z.string().optional() })]),
  },
  "app:update-downloaded": {
    args: z.tuple([
      z.object({
        version: z.string().optional(),
        releaseDate: z.string().optional(),
        releaseName: z.string().nullish(),
      }),
    ]),
  },
  "app:update-not-available": {
    args: z.tuple([z.object({ currentVersion: z.string() })]),
  },
  "app:update-error": { args: z.tuple([z.object({ error: z.string() })]) },
};

export const ipcChannels = { invoke, send, event };

export type InvokeChannel = keyof typeof invoke;
export type SendChannel = keyof typeof send;
export type EventChannel = keyof typeof event;

export type InvokePayload = {
  [C in InvokeChannel]: z.input<(typeof invoke)[C]["payload"]>;
};
export type InvokeParsedPayload = {
  [C in InvokeChannel]: z.output<(typeof invoke)[C]["payload"]>;
};
export type InvokeResult = {
  [C in InvokeChannel]: z.output<(typeof invoke)[C]["result"]>;
};
export type SendPayload = {
  [C in SendChannel]: z.input<(typeof send)[C]["payload"]>;
};
export type SendParsedPayload = {
  [C in SendChannel]: z.output<(typeof send)[C]["payload"]>;
};
export type EventArgs = {
  [C in EventChannel]: z.output<(typeof event)[C]["args"]>;
};

export const invokePayloadSchemas: {
  [C in InvokeChannel]: {
    payload: z.ZodType<InvokeParsedPayload[C], InvokePayload[C]>;
  };
} = invoke;
export const sendPayloadSchemas: {
  [C in SendChannel]: {
    payload: z.ZodType<SendParsedPayload[C], SendPayload[C]>;
  };
} = send;
export const eventArgSchemas: {
  [C in EventChannel]: { args: z.ZodType<EventArgs[C]> };
} = event;
