"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { isServedByDesktop } from "@/lib/api/auth";
import { useAuth } from "@/lib/auth";

type AuthGuardProps = {
  children: React.ReactNode;
  requireAuth?: boolean;
  redirectTo?: string;
};

export function AuthGuard({
  children,
  requireAuth = false,
  redirectTo = "/login",
}: AuthGuardProps) {
  const { user, isLoading, mode } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (isLoading) return;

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
  }, [user, isLoading, mode, requireAuth, redirectTo, router]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto"></div>
          <p className="mt-4 text-muted-foreground">Loading...</p>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
