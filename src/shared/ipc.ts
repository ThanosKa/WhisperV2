import { z } from "zod";
import { MeterSchema } from "./plan";
import { SessionIdSchema } from "./session-id";
import type { ResolvedPreset } from "./preset";
import type { AskScreenshot, AskState } from "./ask-thread";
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
  type UserState,
} from "./ipc-types";

const result = <T>() => z.custom<T>();

const none = z.tuple([]);
export const ListenButtonTextSchema = z.enum([
  "Listen",
  "Stop",
  "Resume",
  "Done",
]);
export type ListenButtonText = z.infer<typeof ListenButtonTextSchema>;
export const RecoveryActionSchema = z.enum(["resume", "finalize"]);
export type RecoveryAction = z.infer<typeof RecoveryActionSchema>;
const audioContent = z.object({ data: z.string(), mimeType: z.string() });
const strandedSessionInfo = StrandedSessionInfoSchema.loose();

const invoke = {
  "settings:get-app-version": { args: none, result: result<string>() },
  "settings:open-data-folder": { args: none, result: result<Outcome>() },
  "shortcuts:toggle-all-windows-visibility": {
    args: none,
    result: result<void>(),
  },
  "app:quit-application": { args: none, result: result<void>() },
  "settings:check-for-updates": { args: none, result: result<Outcome>() },
  "settings:install-update": { args: none, result: result<Outcome>() },

  "permissions:check": {
    args: none,
    result: result<SystemPermissions>(),
  },
  "permissions:request-microphone": {
    args: none,
    result: result<PermissionResult>(),
  },
  "permissions:open-system-preferences": {
    args: z.tuple([z.string()]),
    result: result<PermissionResult>(),
  },

  "auth:get-current-user": { args: none, result: result<UserState>() },
  "auth:start-webapp-auth": { args: none, result: result<SignInStart>() },
  "settings:sign-out": { args: none, result: result<{ success: true }>() },

  "ask:send-question": {
    args: z.tuple([z.string(), z.boolean().optional(), z.boolean().optional()]),
    result: result<Outcome>(),
  },
  "listen:send-question-from-summary": {
    args: z.tuple([z.string()]),
    result: result<Outcome>(),
  },
  "ask:toggle": { args: none, result: result<void>() },
  "ask:set-use-screen-capture": {
    args: z.tuple([z.boolean()]),
    result: result<void>(),
  },
  "ask:close": { args: none, result: result<{ success: true }>() },
  "ask:interrupt-stream": { args: none, result: result<void>() },

  "audio:send-mic-audio": {
    args: z.tuple([audioContent]),
    result: result<ListenResult>(),
  },
  "audio:send-system-audio": {
    args: z.tuple([audioContent]),
    result: result<{ success: true }>(),
  },
  "audio:start-macos-system-audio": {
    args: none,
    result: result<ListenResult>(),
  },
  "audio:stop-macos-system-audio": {
    args: none,
    result: result<ListenResult>(),
  },
  "audio:is-session-active": { args: none, result: result<boolean>() },
  "listen:change-session": {
    args: z.tuple([ListenButtonTextSchema]),
    result: result<Outcome>(),
  },
  "listen:list-analysis-presets": {
    args: none,
    result: result<ResolvedPreset[]>(),
  },
  "listen:get-analysis-preset": {
    args: none,
    result: result<{ presetId: string | null }>(),
  },
  "listen:set-analysis-preset": {
    args: z.tuple([z.object({ presetId: z.string().nullable() })]),
    result: result<Outcome>(),
  },
  "recovery:handle-action": {
    args: z.tuple([RecoveryActionSchema, SessionIdSchema]),
    result: result<ListenResult>(),
  },
  "listen:get-stranded-session": {
    args: none,
    result: result<StrandedSessionInfo | null>(),
  },

  "settings:toggle-content-protection": {
    args: none,
    result: result<boolean>(),
  },
  "settings:get-content-protection-status": {
    args: none,
    result: result<boolean>(),
  },
  "header:resize": {
    args: z.tuple([z.object({ width: z.number(), height: z.number() })]),
    result: result<void>(),
  },
  "header:get-position": { args: none, result: result<Rectangle>() },
  "header:move-to": {
    args: z.tuple([z.number(), z.number()]),
    result: result<void>(),
  },
  "settings:move-window-step": {
    args: z.tuple([z.enum(["left", "right", "up", "down"])]),
    result: result<void>(),
  },
  "adjust-window-height": {
    args: z.tuple([z.object({ winName: z.string(), height: z.number() })]),
    result: result<void>(),
  },
  "listen:set-window-visibility": {
    args: z.tuple([z.object({ name: z.string(), visible: z.boolean() })]),
    result: result<Outcome>(),
  },
  "listen:is-window-visible": {
    args: z.tuple([z.string()]),
    result: result<boolean>(),
  },
  "settings:get-displays": { args: none, result: result<DisplayList>() },
  "settings:move-to-display": {
    args: z.tuple([z.number()]),
    result: result<Outcome>(),
  },
  "settings:show-permission-onboarding": {
    args: none,
    result: result<Outcome>(),
  },
  "recovery:show-toast": {
    args: z.tuple([strandedSessionInfo, RectangleSchema.optional()]),
    result: result<{ success: true }>(),
  },
  "settings:open-personalize-page": { args: none, result: result<void>() },
  "app:open-external": { args: z.tuple([z.string()]), result: result<void>() },
};

const send = {
  "settings:show": { args: none },
  "settings:hide": { args: none },
  "screenshot:show": {
    args: z.tuple([
      z.object({
        base64Data: z.string(),
        position: z.object({ x: z.number(), y: z.number() }).optional(),
      }),
    ]),
  },
  "screenshot:hide": { args: none },
  "screenshot:cancel-hide": { args: none },
  "plan:set-visible": {
    args: z.tuple([z.object({ visible: z.boolean() })]),
  },
  "plan:hide": { args: none },
  "plan:cancel-hide": { args: none },
  "header:notify-state": { args: z.tuple([z.string()]) },
  "auth:notify-started": { args: none },
};

const updateInfo = z.object({
  version: z.string(),
  releaseDate: z.string(),
  releaseName: z.string().nullable().optional(),
});

const event = {
  "auth:user-state-changed": { args: z.tuple([result<UserState>()]) },
  "auth:failed": { args: z.tuple([z.object({ message: z.string() })]) },
  "auth:notify-started": { args: none },
  "settings:show-permission-onboarding": { args: none },

  "listen:change-session-result": {
    args: z.tuple([
      z.union([
        z.object({ success: z.literal(true), nextStatus: z.string() }),
        z.object({
          success: z.literal(false),
          nextStatus: z.string().optional(),
          error: z.string().optional(),
        }),
      ]),
    ]),
  },
  "listen:window-visibility": { args: z.tuple([z.boolean()]) },
  "listen:stranded-session-detected": { args: z.tuple([strandedSessionInfo]) },
  "stt:quota-exceeded": {
    args: z.tuple([z.object({ resetAt: z.string().nullable() })]),
  },
  "listen:session-state-changed": {
    args: z.tuple([z.object({ isActive: z.boolean(), mode: z.string() })]),
  },
  "listen:sync-conversation-history": {
    args: z.tuple([
      z.union([
        z.array(z.string()),
        z.array(
          z.object({
            speaker: z.string().nullable(),
            text: z.string().nullable(),
          }),
        ),
      ]),
    ]),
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
  "listen:force-height-recalc": { args: none },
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
  "quota:update": {
    args: z.tuple([MeterSchema]),
  },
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

export type InvokeArgs = {
  [C in InvokeChannel]: z.input<(typeof invoke)[C]["args"]>;
};
export type InvokeParsedArgs = {
  [C in InvokeChannel]: z.output<(typeof invoke)[C]["args"]>;
};
export type InvokeResult = {
  [C in InvokeChannel]: z.output<(typeof invoke)[C]["result"]>;
};
export type SendArgs = {
  [C in SendChannel]: z.input<(typeof send)[C]["args"]>;
};
export type SendParsedArgs = {
  [C in SendChannel]: z.output<(typeof send)[C]["args"]>;
};
export type EventArgs = {
  [C in EventChannel]: z.output<(typeof event)[C]["args"]>;
};

export const invokeArgSchemas: {
  [C in InvokeChannel]: { args: z.ZodType<InvokeParsedArgs[C], InvokeArgs[C]> };
} = invoke;
export const sendArgSchemas: {
  [C in SendChannel]: { args: z.ZodType<SendParsedArgs[C], SendArgs[C]> };
} = send;
export const eventArgSchemas: {
  [C in EventChannel]: { args: z.ZodType<EventArgs[C]> };
} = event;
