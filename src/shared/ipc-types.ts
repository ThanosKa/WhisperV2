import { z } from "zod";
import { SessionIdSchema } from "./session-id";

export type Outcome<Success extends object = Record<never, never>> =
  | ({ success: true } & Success)
  | { success: false; error: string };

export type UserState = {
  currentUserMode: "unauthenticated" | "webapp";
  hasCurrentUser: boolean;
  currentUserId: string | null;
  isLoggedIn: boolean;
  currentUser: {
    uid: string;
    displayName?: string | null | undefined;
    email?: string | null | undefined;
    plan?: string | null | undefined;
    apiQuota?: Record<string, unknown> | null | undefined;
    sttQuota?: Record<string, unknown> | null | undefined;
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

export type PermissionResult =
  | Outcome<{ status?: "granted" }>
  | { success: false; status: "denied" };

export const KEYBIND_ACTIONS = [
  "moveUp",
  "moveDown",
  "moveLeft",
  "moveRight",
  "toggleVisibility",
  "toggleClickThrough",
  "nextStep",
  "manualScreenshot",
] as const;
export type KeybindAction = (typeof KEYBIND_ACTIONS)[number];
export type Keybinds = Record<KeybindAction, string>;

export type ScreenshotData = { base64: string; timestamp: number };

export type AskState = {
  isVisible: boolean;
  isLoading: boolean;
  isStreaming: boolean;
  currentQuestion: string;
  currentResponse: string;
  showTextInput: boolean;
  interrupted: boolean;
  screenshotData: ScreenshotData | null;
  useScreenCapture: boolean;
  isSearching: boolean;
  searchCompleted: boolean;
  searchQuery: string | null;
  citations: unknown;
};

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
