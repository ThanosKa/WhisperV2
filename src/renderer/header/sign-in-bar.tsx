import { useEffectEvent, useState, useRef } from "react";
import { useIpcEvent } from "@/renderer/shared/hooks/use-ipc-event";
import { useMountEffect } from "@/renderer/shared/hooks/use-mount-effect";
import { Button } from "@whisper/ui/components/button";
import { cn } from "@whisper/ui/lib/cn";
import { ResetLoginIcon } from "./header-icons";
import { CAPSULE, ROUND_GLASS } from "./header-styles";

const LOGIN_DOT_DELAYS_S = [-0.32, -0.16, 0];

export function SignInBar({ startLogin }: { startLogin: boolean }) {
  const [loggingIn, setLoggingInState] = useState(false);
  const loggingInRef = useRef(false);
  const setLoggingIn = (value: boolean) => {
    loggingInRef.current = value;
    setLoggingInState(value);
  };
  const [refreshShown, setRefreshShown] = useState(false);

  const login = async () => {
    if (loggingInRef.current) return;
    setLoggingIn(true);
    window.api.auth.notifyStarted();
    try {
      await window.api.auth.startWebappAuth();
    } catch {
      setLoggingIn(false);
    }
  };

  const reset = () => {
    setLoggingIn(false);
    setRefreshShown(false);
  };

  useIpcEvent({
    channel: "auth:user-state-changed",
    listener: (userState) => {
      if (!userState.isLoggedIn) return;
      setLoggingIn(false);
      setRefreshShown(false);
    },
  });
  useIpcEvent({
    channel: "auth:failed",
    listener: () => {
      setLoggingIn(false);
      setRefreshShown(false);
    },
  });
  useIpcEvent({
    channel: "auth:notify-started",
    listener: () => setRefreshShown(true),
  });

  const startedOnMount = useRef(false);
  const startLoginOnMount = useEffectEvent(() => {
    if (!startLogin || startedOnMount.current) return;
    startedOnMount.current = true;
    void login();
    setRefreshShown(true);
  });
  useMountEffect(() => startLoginOnMount());

  return (
    <>
      <div className="flex p-0.5">
        <div data-glass="shell" className={cn(CAPSULE, "px-2.5")}>
          <Button
            variant="ghost"
            size="sm"
            className="rounded-full"
            onClick={() => void login()}
            disabled={loggingIn}
          >
            Open browser to login
            {loggingIn && (
              <span aria-hidden className="flex items-center gap-1.25">
                {LOGIN_DOT_DELAYS_S.map((delay) => (
                  <span
                    key={delay}
                    className="size-1.5 animate-login-pulse rounded-full bg-foreground"
                    style={{ animationDelay: `${delay}s` }}
                  />
                ))}
              </span>
            )}
          </Button>
        </div>
      </div>
      {refreshShown && (
        <div data-glass="shell" className={ROUND_GLASS}>
          <Button
            variant="ghost"
            size="icon-sm"
            className="rounded-full [-webkit-app-region:no-drag]"
            aria-label="Reset login"
            onClick={reset}
          >
            <ResetLoginIcon className="text-foreground" />
          </Button>
        </div>
      )}
    </>
  );
}
