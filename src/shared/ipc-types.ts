import { z } from "zod";
import { SessionIdSchema } from "./session-id";

/** A result on the `success` literal: the success branch carries its own fields, a failure its error. */
export type Outcome<Success extends object = Record<never, never>> =
  | ({ success: true } & Success)
  | { success: false; error: string };

/**
 * The user state the windows show (the header, Settings, the plan tooltip): the answer to
 * `get-current-user` and the payload of `user-state-changed`, with the plan and quotas from the
 * signed-in profile.
 */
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

/** Step 1 of sign-in: the WhisperAPP session the browser was opened on. */
export type SignInStart = Outcome<{ sessionUuid: string }>;

/** macOS's answer for one privacy permission (Electron's `systemPreferences.getMediaAccessStatus`). */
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

/** A denied microphone is a failure without an error message. */
export type PermissionResult =
  | Outcome<{ status?: "granted" }>
  | { success: false; status: "denied" };

/** The user-facing shortcuts, in the order they are registered. */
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
/** Each shortcut's accelerator (`settings:getCurrentShortcuts`). */
export type Keybinds = Record<KeybindAction, string>;

export type ScreenshotData = { base64: string; timestamp: number };

/** What the Ask window renders (sent as `ask:stateUpdate`). */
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

/** A session the app quit during, as the header and the recovery toast show it. */
export const StrandedSessionInfoSchema = z.object({
  id: SessionIdSchema,
  title: z.string(),
  started_at: z.number().nullable(),
});
export type StrandedSessionInfo = z.infer<typeof StrandedSessionInfoSchema>;

/** Listen's handlers: some answer success with `error: null`, which the wire keeps. */
export type ListenResult = Outcome<{ error?: null }>;

export const RectangleSchema = z.object({
  x: z.number(),
  y: z.number(),
  width: z.number(),
  height: z.number(),
});
export type Rectangle = z.infer<typeof RectangleSchema>;

/** The displays the Settings window lists, and the one the app is on (`get-displays`). */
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
