"use client";

import { RefreshCw } from "lucide-react";
import { LoadingScreen } from "@/components/shared/loading-screen";
import { CouldNotReachDesktop, GoTo, useSignIn } from "@/lib/signed-in-user";

function Welcome({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-canvas flex flex-col items-center justify-center">
      <div className="text-center mb-8">
        <h1 className="text-3xl font-bold text-ink">Welcome to Whisper</h1>
      </div>
      <div className="w-full max-w-sm">
        <div className="bg-surface p-8 rounded-lg shadow-md border border-line">
          {children}
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  const { state, checkAgain } = useSignIn();
  switch (state.kind) {
    case "checking":
      return <LoadingScreen />;
    case "signedIn":
      return <GoTo href="/settings" />;
    case "failed":
      return <CouldNotReachDesktop onRetry={checkAgain} />;
    case "signedOut":
      return (
        <Welcome>
          <p className="text-sm text-ink-muted text-center">
            Sign in to the Whisper desktop app, then check again.
          </p>
          <button
            onClick={checkAgain}
            className="mt-4 w-full flex items-center justify-center gap-3 py-3 px-4 border border-info-border rounded-md text-sm font-medium text-info-strong bg-info-wash hover:bg-info-tint"
          >
            <RefreshCw className="h-5 w-5" />
            <span>Check again</span>
          </button>
        </Welcome>
      );
    case "noDesktop":
      return (
        <Welcome>
          <p className="text-sm text-ink-muted text-center">
            Open the Whisper desktop app to see your dashboard.
          </p>
        </Welcome>
      );
    default: {
      const _exhaustive: never = state;
      return _exhaustive;
    }
  }
}
