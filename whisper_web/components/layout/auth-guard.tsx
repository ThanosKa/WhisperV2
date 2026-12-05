"use client";

import { useRouter } from "next/navigation";
import { useMountEffect } from "@/hooks/use-mount-effect";
import { useAuth } from "@/lib/auth";
import type { UserProfile } from "@/lib/api/types";

function RedirectIfSignedOut({ user }: { user: UserProfile | null }) {
  const router = useRouter();

  useMountEffect(() => {
    if (!user?.uid) router.push("/login");
  });

  return null;
}

export function AuthGuard({ children }: { children: React.ReactNode }) {
  const { user, isLoading, mode } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-info mx-auto"></div>
          <p className="mt-4 text-ink-muted">Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <>
      <RedirectIfSignedOut
        key={`${user?.uid ?? ""}|${mode ?? ""}`}
        user={user}
      />
      {children}
    </>
  );
}
