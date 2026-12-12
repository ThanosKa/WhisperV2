import { z } from "zod";
import type { Plan } from "./plan";
import { SessionIdSchema } from "./session-id";

export type Outcome<Success extends object = Record<never, never>> =
  | ({ success: true } & Success)
  | { success: false; error: string };

export type UserState = {
  isLoggedIn: boolean;
  currentUser: {
    uid: string;
    displayName?: string | null | undefined;
    email?: string | null | undefined;
    plan: Plan | null;
  } | null;
};

export type SignInStart = Outcome<{ sessionUuid: string }>;

export type MediaAccessStatus =
  | "not-determined"
  | "granted"
  | "denied"
  | "restricted"
  | "unknown";

export type SystemPermissions = {
  microphone: MediaAccessStatus;
  screen: MediaAccessStatus;
  needsSetup: boolean;
  error?: string;
};

export const SystemSettingsPaneSchema = z.enum([
  "screen-recording",
  "microphone",
]);
export type SystemSettingsPane = z.infer<typeof SystemSettingsPaneSchema>;

export type PermissionResult =
  | Outcome<{ status?: "granted" }>
  | { success: false; status: "denied" };

export type ScreenshotData = { base64: string; timestamp: number };

export const StrandedSessionInfoSchema = z.object({
  id: SessionIdSchema,
  title: z.string(),
  started_at: z.number().nullable(),
});
export type StrandedSessionInfo = z.infer<typeof StrandedSessionInfoSchema>;

export type ListenResult = Outcome<{ error?: null }>;

export const RectangleSchema = z.object({
  x: z.number(),
  y: z.number(),
  width: z.number(),
  height: z.number(),
});
export type Rectangle = z.infer<typeof RectangleSchema>;

export type DisplayList = {
  currentDisplayId: number | null;
  displays: {
    id: number;
    name: string;
    isPrimary: boolean;
    bounds: Rectangle;
    workArea: Rectangle;
    scaleFactor: number;
  }[];
};
