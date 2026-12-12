"use client";

import type { ReactNode } from "react";
import { RefreshCw } from "lucide-react";
import { AuthShell } from "@whisper/ui/components/auth-forms";
import { Button } from "@whisper/ui/components/button";
import { BrandMark } from "@/components/layout/brand-mark";
import { LoadingScreen } from "@/components/shared/loading-screen";
import { CouldNotReachDesktop, GoTo, useSignIn } from "@/lib/signed-in-user";

function Welcome({
  message,
  children,
}: {
  message: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-6">
      <AuthShell
        logo={
          <span className="flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-primary">
            <BrandMark className="size-5" />
          </span>
        }
        title="Welcome to Whisper"
        description={message}
      >
        {children}
      </AuthShell>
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
        <Welcome message="Sign in to the Whisper desktop app, then check again.">
          <Button
            variant="primary"
            size="lg"
            className="w-full"
            onClick={checkAgain}
          >
            <RefreshCw aria-hidden data-icon="inline-start" />
            Check again
          </Button>
        </Welcome>
      );
    case "noDesktop":
      return (
        <Welcome message="Open the Whisper desktop app to see your dashboard." />
      );
    default: {
      const _exhaustive: never = state;
      return _exhaustive;
    }
  }
}
