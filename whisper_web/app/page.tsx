"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { isServedByDesktop } from "@/lib/api/auth";
import { useAuth } from "@/lib/auth";

export default function Home() {
  const router = useRouter();
  const { user, isLoading, mode } = useAuth();
  const [hasChecked, setHasChecked] = useState(false);

  useEffect(() => {
    if (isLoading || hasChecked) return;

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

      setHasChecked(true);
    };

    void checkAuthAndRedirect();
  }, [user, isLoading, mode, router, hasChecked]);

  return (
    <div className="min-h-screen bg-background flex items-center justify-center">
      <div className="text-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-muted-foreground mx-auto"></div>
        <p className="mt-4 text-muted-foreground">Loading...</p>
      </div>
    </div>
  );
}
