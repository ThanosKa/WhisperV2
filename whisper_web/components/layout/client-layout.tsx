"use client";

import { useState } from "react";
import { useMountEffect } from "@/hooks/use-mount-effect";
import { Sidebar } from "@/components/layout/sidebar";
import { SearchPopup } from "@/components/layout/search-popup";
import { SignInProvider, SignedInOnly } from "@/lib/signed-in-user";
import { AppToaster } from "@/components/shared/app-toaster";
import { usePathname } from "next/navigation";

export function ClientLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isAuthBypass = pathname.replace(/\/$/, "") === "/login";
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);

  useMountEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setIsSearchOpen(true);
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  });

  return (
    <SignInProvider>
      <div className="flex h-screen">
        <Sidebar
          isCollapsed={isSidebarCollapsed}
          onToggle={setIsSidebarCollapsed}
          onSearchClick={() => setIsSearchOpen(true)}
        />
        <main className="flex-1 overflow-auto bg-surface">
          {isAuthBypass ? children : <SignedInOnly>{children}</SignedInOnly>}
        </main>

        <SearchPopup
          isOpen={isSearchOpen}
          onClose={() => setIsSearchOpen(false)}
        />
        <AppToaster />
      </div>
    </SignInProvider>
  );
}
