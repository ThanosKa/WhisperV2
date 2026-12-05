"use client";

import { createContext, use, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { InferResponseType } from "hono/client";
import { useMountEffect } from "@/hooks/use-mount-effect";
import { client } from "@/lib/api/client";

type Me = InferResponseType<typeof client.api.me.$get, 200>;
export type SignedInUser = Extract<Me, { kind: "signedIn" }>["user"];

export type SignInState =
  | { kind: "checking" }
  | { kind: "signedIn"; user: SignedInUser }
  | { kind: "signedOut" }
  | { kind: "noDesktop" }
  | { kind: "failed" };

type Checked = Exclude<SignInState, { kind: "checking" }>;

export async function readSignInState(): Promise<Checked> {
  try {
    const response = await client.api.me.$get();
    const status: number = response.status;
    if (status === 404) return { kind: "noDesktop" };
    if (!response.ok) return { kind: "failed" };
    return await response.json();
  } catch {
    return { kind: "failed" };
  }
}

const SignInContext = createContext<{
  state: SignInState;
  checkAgain: () => void;
} | null>(null);
const SignedInUserContext = createContext<SignedInUser | null>(null);

export function SignInProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SignInState>({ kind: "checking" });
  const check = () => {
    void readSignInState().then(setState);
  };
  useMountEffect(check);
  const checkAgain = () => {
    setState({ kind: "checking" });
    check();
  };
  return (
    <SignInContext value={{ state, checkAgain }}>{children}</SignInContext>
  );
}

export function useSignIn() {
  const value = use(SignInContext);
  if (!value) throw new Error("useSignIn outside SignInProvider");
  return value;
}

export function useSignedInUser(): SignedInUser {
  const user = use(SignedInUserContext);
  if (!user) throw new Error("useSignedInUser outside a signed-in page");
  return user;
}

export function GoTo({ href }: { href: string }) {
  const router = useRouter();
  useMountEffect(() => router.replace(href));
  return <LoadingScreen />;
}

export function LoadingScreen() {
  return (
    <div className="min-h-screen bg-canvas flex items-center justify-center">
      <div className="text-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-ink-muted mx-auto"></div>
        <p className="mt-4 text-ink-muted">Loading...</p>
      </div>
    </div>
  );
}

export function CouldNotReachDesktop({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="min-h-screen bg-canvas flex items-center justify-center">
      <div className="text-center">
        <p className="text-ink">Could not reach the Whisper desktop app.</p>
        <button className="mt-4 text-info-strong underline" onClick={onRetry}>
          Try again
        </button>
      </div>
    </div>
  );
}

export function SignedInOnly({ children }: { children: ReactNode }) {
  const { state, checkAgain } = useSignIn();
  switch (state.kind) {
    case "checking":
      return <LoadingScreen />;
    case "signedIn":
      return (
        <SignedInUserContext value={state.user}>{children}</SignedInUserContext>
      );
    case "signedOut":
    case "noDesktop":
      return <GoTo href="/login" />;
    case "failed":
      return <CouldNotReachDesktop onRetry={checkAgain} />;
    default: {
      const _exhaustive: never = state;
      return _exhaustive;
    }
  }
}
