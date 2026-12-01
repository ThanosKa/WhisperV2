import type { SystemPermissions, UserState } from "@/shared/ipc-types";

export type HeaderKind = "main" | "auth" | "permission";

export type HeaderView =
  | { kind: "main" }
  | { kind: "auth"; startLogin: boolean }
  | { kind: "permission" };

export const HEADER_WINDOW_SIZES = {
  main: { width: 600, height: 50 },
  auth: { width: 260, height: 50 },
  permission: { width: 950, height: 750 },
} as const satisfies Record<HeaderKind, { width: number; height: number }>;

export type PermissionCheck =
  | { kind: "checked"; permissions: SystemPermissions }
  | { kind: "failed" };

export function headerKindFor({
  userState,
  permissions,
}: {
  userState: UserState;
  permissions: PermissionCheck;
}): HeaderKind {
  if (!userState.isLoggedIn) return "auth";
  switch (permissions.kind) {
    case "checked":
      return permissions.permissions.needsSetup ? "permission" : "main";
    case "failed":
      return "permission";
  }
}
