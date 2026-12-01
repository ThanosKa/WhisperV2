import type {
  MediaAccessStatus,
  PermissionResult,
  SystemPermissions,
} from "@/shared/ipc-types";

export type PermissionStep = "permissions" | "commands";

export type Grants = Pick<SystemPermissions, "microphone" | "screen">;

export function allGranted({ microphone, screen }: Grants): boolean {
  return microphone === "granted" && screen === "granted";
}

export type PrimaryAction =
  | "next"
  | "login"
  | "continue"
  | "back-to-permissions";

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
      return allGranted
        ? { label: "Continue", disabled: false, action: "continue" }
        : { label: "Continue", disabled: true, action: "back-to-permissions" };
  }
}

export function needsRequest({
  status,
}: {
  status: MediaAccessStatus;
}): boolean {
  return status !== "granted";
}

export function microphoneGranted({
  result,
}: {
  result: PermissionResult;
}): boolean {
  return result.success;
}
