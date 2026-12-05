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
