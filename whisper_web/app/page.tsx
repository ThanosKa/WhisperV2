"use client";

import { useRouter } from "next/navigation";
import { isServedByDesktop } from "@/lib/api/auth";
import { useMountEffect } from "@/hooks/use-mount-effect";
import { useAuth } from "@/lib/auth";
import type { UserProfile } from "@/lib/api/types";

function RedirectHome({
  user,
  mode,
}: {
  user: UserProfile | null;
  mode: "local" | "webapp" | null;
}) {
  const router = useRouter();

  useMountEffect(() => {
    const checkAuthAndRedirect = async () => {
      const isElectronMode = await isServedByDesktop();

      if (isElectronMode) {
        if (user && user.uid !== "default_user" && mode === "webapp") {
          router.push("/personalize");
        } else {
          router.push("/login");
        }
      } else {
        router.push("/personalize");
      }
    };

    void checkAuthAndRedirect();
  });

  return null;
}

export default function Home() {
  const { user, isLoading, mode } = useAuth();

  return (
    <div className="min-h-screen bg-canvas flex items-center justify-center">
      {!isLoading && <RedirectHome user={user} mode={mode} />}
      <div className="text-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-ink-muted mx-auto"></div>
        <p className="mt-4 text-ink-muted">Loading...</p>
      </div>
    </div>
  );
}
