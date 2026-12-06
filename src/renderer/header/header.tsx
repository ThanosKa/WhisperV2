import { useRef, useState } from "react";
import { useIpcEvent } from "@/renderer/shared/hooks/use-ipc-event";
import { useMountEffect } from "@/renderer/shared/hooks/use-mount-effect";
import type { HeaderKind } from "@/shared/ipc-channels";
import type { UserState } from "@/shared/ipc-types";
import { SignInBar } from "./sign-in-bar";
import {
  HEADER_WINDOW_SIZES,
  headerKindFor,
  type HeaderView,
  type PermissionCheck,
} from "./header-state";
import { DragHandle, ControlBar } from "./control-bar";
import { Onboarding } from "./onboarding";

export function HeaderWindow() {
  const [view, setView] = useState<HeaderView | null>(null);
  const shownKind = useRef<HeaderKind | null>(null);

  const show = (next: HeaderView) => {
    if (shownKind.current === next.kind) return;
    shownKind.current = next.kind;
    setView(next);
    window.api.header.notifyState({ state: next.kind });
  };

  const resize = (kind: HeaderKind) =>
    window.api.header.resize(HEADER_WINDOW_SIZES[kind]).catch(() => undefined);

  const showAuth = async ({ startLogin }: { startLogin: boolean }) => {
    await resize("auth");
    show({ kind: "auth", startLogin });
  };

  const showMain = async () => {
    try {
      const userState = await window.api.auth.getCurrentUser();
      if (!userState.isLoggedIn) return;
    } catch {
      return;
    }
    await resize("main");
    show({ kind: "main" });
  };

  const showPermission = async ({ force }: { force: boolean }) => {
    if (!force && shownKind.current === "permission") return;
    await resize("permission");
    show({ kind: "permission" });
  };

  const showFor = async (userState: UserState) => {
    if (!userState.isLoggedIn) return showAuth({ startLogin: false });
    const permissions = await window.api.permissions.check().then(
      (answer): PermissionCheck => ({ kind: "checked", permissions: answer }),
      (): PermissionCheck => ({ kind: "failed" }),
    );
    switch (headerKindFor({ userState, permissions })) {
      case "auth":
        return showAuth({ startLogin: false });
      case "main":
        return showMain();
      case "permission":
        return showPermission({ force: false });
    }
  };

  const continueFromPermission = async () => {
    await showMain();
  };

  useIpcEvent({
    channel: "auth:user-state-changed",
    listener: (userState) => void showFor(userState),
  });
  useIpcEvent({
    channel: "settings:show-permission-onboarding",
    listener: () => void showPermission({ force: true }),
  });

  useMountEffect(() => {
    window.api.auth
      .getCurrentUser()
      .then(showFor)
      .catch(() => undefined);
  });

  return (
    <div className="flex items-center gap-2 font-sans outline-none">
      {view !== null && (
        <ShownHeader
          view={view}
          onContinue={continueFromPermission}
          onLogin={() => void showAuth({ startLogin: true })}
        />
      )}
    </div>
  );
}

function ShownHeader({
  view,
  onContinue,
  onLogin,
}: {
  view: HeaderView;
  onContinue: () => Promise<void>;
  onLogin: () => void;
}) {
  switch (view.kind) {
    case "main":
      return (
        <>
          <ControlBar />
          <DragHandle />
        </>
      );
    case "auth":
      return <SignInBar startLogin={view.startLogin} />;
    case "permission":
      return (
        <Onboarding
          onContinue={() => void onContinue().catch(() => undefined)}
          onLogin={onLogin}
        />
      );
  }
}
