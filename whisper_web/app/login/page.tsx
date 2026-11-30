"use client";

import { useRouter } from "next/navigation";
import { isServedByDesktop } from "@/lib/api/auth";
import { getUserProfile } from "@/lib/api/user";
import { RefreshCw, User, Check } from "lucide-react";
import { useState, useEffectEvent } from "react";
import { useMountEffect } from "@/hooks/use-mount-effect";

export default function SyncPage() {
  const router = useRouter();
  const [isLoading] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isElectronMode, setIsElectronMode] = useState(false);
  const [syncStatus, setSyncStatus] = useState<
    "idle" | "syncing" | "success" | "error"
  >("idle");
  const [errorMessage, setErrorMessage] = useState("");

  const handleSyncWithDesktop = async () => {
    setIsSyncing(true);
    setSyncStatus("syncing");
    setErrorMessage("");

    try {
      try {
        const user = await getUserProfile();

        const userProfile = {
          uid: user.uid,
          display_name: user.display_name,
          email: user.email,
        };

        localStorage.setItem("whisper_user", JSON.stringify(userProfile));
        window.dispatchEvent(new Event("userInfoChanged"));

        setSyncStatus("success");

        setTimeout(() => {
          router.push("/settings");
        }, 1000);
      } catch {
        setSyncStatus("error");
        setErrorMessage(
          "Desktop app user not found. Please ensure you are logged in to the desktop app.",
        );
      }
    } catch {
      setSyncStatus("error");
      setErrorMessage(
        "Unable to connect to desktop app. Please ensure the desktop app is running.",
      );
    }
    setIsSyncing(false);
  };

  const syncOnLoad = useEffectEvent(() => {
    void handleSyncWithDesktop();
  });

  useMountEffect(() => {
    const checkElectronMode = async () => {
      try {
        if (await isServedByDesktop()) {
          setIsElectronMode(true);
          syncOnLoad();
        }
        // oxlint-disable-next-line no-empty -- the desktop API did not answer, so this is a plain browser page and there is nothing to report
      } catch {}
    };

    void checkElectronMode();
  });

  return (
    <div className="min-h-screen bg-canvas flex flex-col items-center justify-center">
      <div className="text-center mb-8">
        <h1 className="text-3xl font-bold text-ink">Welcome to Whisper</h1>
        {isElectronMode ? (
          <>
            <p className="text-ink-muted mt-2">
              Sync with your authenticated desktop app account.
            </p>
            <p className="text-sm text-info mt-1 font-medium">
              🖥️ Desktop app detected
            </p>
          </>
        ) : (
          <>
            <p className="text-ink-muted mt-2">
              Sign in with your account to sync your data across all devices.
            </p>
            <p className="text-sm text-ink-subtle mt-1">
              Local mode will run if you don&apos;t sign in.
            </p>
          </>
        )}
      </div>

      <div className="w-full max-w-sm">
        <div className="bg-surface p-8 rounded-lg shadow-md border border-line">
          {isElectronMode ? (
            <>
              <button
                onClick={() => void handleSyncWithDesktop()}
                disabled={isSyncing}
                className={`w-full flex items-center justify-center gap-3 py-3 px-4 border rounded-md shadow-xs text-sm font-medium focus:outline-hidden focus:ring-2 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed ${
                  syncStatus === "success"
                    ? "border-positive-border text-positive-strong bg-positive-wash"
                    : syncStatus === "error"
                      ? "border-negative-border text-negative-strong bg-negative-wash"
                      : "border-info-border text-info-strong bg-info-wash hover:bg-info-tint focus:ring-info-accent"
                }`}
              >
                {syncStatus === "syncing" ? (
                  <RefreshCw className="h-5 w-5 animate-spin" />
                ) : syncStatus === "success" ? (
                  <Check className="h-5 w-5" />
                ) : (
                  <User className="h-5 w-5" />
                )}
                <span>
                  {syncStatus === "syncing"
                    ? "Syncing with Desktop App..."
                    : syncStatus === "success"
                      ? "Sync Complete!"
                      : syncStatus === "error"
                        ? "Retry Sync"
                        : "Sync with Desktop App"}
                </span>
              </button>

              {syncStatus === "error" && (
                <div className="mt-3 p-3 bg-negative-wash border border-negative-border-soft rounded-md">
                  <p className="text-sm text-negative-strong">{errorMessage}</p>
                </div>
              )}
            </>
          ) : (
            <button
              onClick={() => {
                const signInUrl = new URL(
                  "/auth/sign-in",
                  process.env.API_BASE_URL || "http://localhost:3000",
                );
                signInUrl.searchParams.set("mode", "electron");
                window.location.href = signInUrl.toString();
              }}
              disabled={isLoading}
              className="w-full flex items-center justify-center gap-3 py-3 px-4 border border-line-strong rounded-md shadow-xs text-sm font-medium text-ink-secondary bg-surface hover:bg-canvas focus:outline-hidden focus:ring-2 focus:ring-offset-2 focus:ring-info-accent disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <User className="h-5 w-5" />
              <span>
                {isLoading ? "Redirecting..." : "Sign in with Account"}
              </span>
            </button>
          )}

          <div className="mt-4 text-center text-sm text-ink-subtle">
            Desktop app required for access. Please sync your session.
          </div>
        </div>

        <p className="text-center text-xs text-ink-subtle mt-6">
          By using this app, you agree to our Terms of Service and Privacy
          Policy.
        </p>
      </div>
    </div>
  );
}
