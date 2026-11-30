"use client";

import { useRouter } from "next/navigation";
import { isServedByDesktop } from "@/lib/api/auth";
import { useMountEffect } from "@/hooks/use-mount-effect";
import { useAuth } from "@/lib/auth";
import type { UserProfile } from "@/lib/api/types";

type AuthGuardProps = {
  children: React.ReactNode;
  requireAuth?: boolean;
  redirectTo?: string;
};

function RedirectIfUnauthorized({
  user,
  requireAuth,
  redirectTo,
}: {
  user: UserProfile | null;
  requireAuth: boolean;
  redirectTo: string;
}) {
  const router = useRouter();

  useMountEffect(() => {
    const checkAuth = async () => {
      const isElectronMode = await isServedByDesktop();

      if (isElectronMode && user?.uid === "default_user" && requireAuth) {
        router.push(redirectTo);
        return;
      }

      if (requireAuth && (!user || !user.uid)) {
        router.push(redirectTo);
        return;
      }
    };

    void checkAuth();
  });

  return null;
}

export function AuthGuard({
  children,
  requireAuth = false,
  redirectTo = "/login",
}: AuthGuardProps) {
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
      <RedirectIfUnauthorized
        key={`${user?.uid ?? ""}|${mode ?? ""}|${requireAuth}|${redirectTo}`}
        user={user}
        requireAuth={requireAuth}
        redirectTo={redirectTo}
      />
      {children}
    </>
  );
}
