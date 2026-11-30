"use client";

import { useRouter } from "next/navigation";
import { isServedByDesktop } from "@/lib/api/auth";
import { getUserProfile } from "@/lib/api/user";
import { RefreshCw, User, Check } from "lucide-react";
import { useState, useEffect, useCallback } from "react";

export default function SyncPage() {
  const router = useRouter();
  const [isLoading] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isElectronMode, setIsElectronMode] = useState(false);
  const [syncStatus, setSyncStatus] = useState<
    "idle" | "syncing" | "success" | "error"
  >("idle");
  const [errorMessage, setErrorMessage] = useState("");

  const handleSyncWithDesktop = useCallback(async () => {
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
    } finally {
      setIsSyncing(false);
    }
  }, [router]);

  useEffect(() => {
    const checkElectronMode = async () => {
      try {
        if (await isServedByDesktop()) {
          setIsElectronMode(true);
          void handleSyncWithDesktop();
        }
        // oxlint-disable-next-line no-empty -- the desktop API did not answer, so this is a plain browser page and there is nothing to report
      } catch {}
    };

    void checkElectronMode();
  }, [handleSyncWithDesktop]);

  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center">
      <div className="text-center mb-8">
        <h1 className="text-3xl font-bold text-foreground">
          Welcome to Whisper
        </h1>
        {isElectronMode ? (
          <>
            <p className="text-muted-foreground mt-2">
              Sync with your authenticated desktop app account.
            </p>
            <p className="text-sm text-accent-text mt-1 font-medium">
              🖥️ Desktop app detected
            </p>
          </>
        ) : (
          <>
            <p className="text-muted-foreground mt-2">
              Sign in with your account to sync your data across all devices.
            </p>
            <p className="text-sm text-muted-foreground mt-1">
              Local mode will run if you don&apos;t sign in.
            </p>
          </>
        )}
      </div>

      <div className="w-full max-w-sm">
        <div className="bg-card p-8 rounded-lg shadow-md border border-border">
          {isElectronMode ? (
            <>
              <button
                onClick={() => void handleSyncWithDesktop()}
                disabled={isSyncing}
                className={`w-full flex items-center justify-center gap-3 py-3 px-4 border rounded-md shadow-xs text-sm font-medium focus:outline-hidden focus:ring-2 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed ${
                  syncStatus === "success"
                    ? "border-tint-green-border text-tint-green-foreground bg-tint-green"
                    : syncStatus === "error"
                      ? "border-tint-red-border text-tint-red-foreground bg-tint-red"
                      : "border-tint-blue-border text-tint-blue-foreground bg-tint-blue hover:bg-tint-blue-hover focus:ring-ring"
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
                <div className="mt-3 p-3 bg-tint-red border border-tint-red-border rounded-md">
                  <p className="text-sm text-tint-red-foreground">
                    {errorMessage}
                  </p>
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
              className="w-full flex items-center justify-center gap-3 py-3 px-4 border border-input rounded-md shadow-xs text-sm font-medium text-foreground bg-card hover:bg-muted focus:outline-hidden focus:ring-2 focus:ring-offset-2 focus:ring-ring disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <User className="h-5 w-5" />
              <span>
                {isLoading ? "Redirecting..." : "Sign in with Account"}
              </span>
            </button>
          )}

          <div className="mt-4 text-center text-sm text-muted-foreground">
            Desktop app required for access. Please sync your session.
          </div>
        </div>

        <p className="text-center text-xs text-muted-foreground mt-6">
          By using this app, you agree to our Terms of Service and Privacy
          Policy.
        </p>
      </div>
    </div>
  );
}
