import type { SystemPermissions } from "@/shared/ipc-types";

export type PermissionStep = "permissions" | "commands";

export type Grants = Pick<SystemPermissions, "microphone" | "screen">;

export function allGranted({ microphone, screen }: Grants): boolean {
  return microphone === "granted" && screen === "granted";
}

export type PrimaryAction = "next" | "login" | "continue";

export function primaryButton({
  step,
  isLoggedIn,
  allGranted,
}: {
  step: PermissionStep;
  isLoggedIn: boolean;
  allGranted: boolean;
}): {
  label: "Next" | "Login" | "Continue";
  disabled: boolean;
  action: PrimaryAction;
} {
  switch (step) {
    case "permissions":
      return { label: "Next", disabled: false, action: "next" };
    case "commands":
      if (!isLoggedIn)
        return { label: "Login", disabled: false, action: "login" };
      return { label: "Continue", disabled: !allGranted, action: "continue" };
  }
}

export type PermissionName = keyof Grants;

export type PermissionRowState =
  | "not-asked"
  | "requesting"
  | "granted"
  | "denied";

export function permissionRowState({
  permission,
  grants,
  requesting,
}: {
  permission: PermissionName;
  grants: Grants;
  requesting: boolean;
}): PermissionRowState {
  const status = grants[permission];
  if (status === "granted") return "granted";
  if (requesting) return "requesting";
  if (
    permission === "microphone" &&
    (status === "denied" || status === "restricted")
  )
    return "denied";
  return "not-asked";
}

export type PermissionMark = "pending" | "running" | "done" | "error";

export type PermissionRowAction = "request" | "open";

export type PermissionRowView = {
  mark: PermissionMark;
  description: string;
  button: {
    label: "Request..." | "Open" | "Granted";
    action: PermissionRowAction | null;
  };
};

const DESCRIPTIONS: Record<PermissionName, string> = {
  microphone: "Let Whisper hear audio for transcription.",
  screen: "Let Whisper see your screen content.",
};

const DENIED =
  "Access denied. macOS asks only once: turn it on in System Settings.";

export function permissionRowView({
  permission,
  state,
}: {
  permission: PermissionName;
  state: PermissionRowState;
}): PermissionRowView {
  const description = DESCRIPTIONS[permission];
  const first =
    permission === "microphone"
      ? ({ label: "Request...", action: "request" } as const)
      : ({ label: "Open", action: "open" } as const);
  switch (state) {
    case "not-asked":
      return { mark: "pending", description, button: first };
    case "requesting":
      return {
        mark: "running",
        description,
        button: { label: first.label, action: null },
      };
    case "granted":
      return {
        mark: "done",
        description,
        button: { label: "Granted", action: null },
      };
    case "denied":
      return {
        mark: "error",
        description: DENIED,
        button: { label: "Open", action: "open" },
      };
  }
}
