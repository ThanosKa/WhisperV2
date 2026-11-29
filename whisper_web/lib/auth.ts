import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { isServedByDesktop } from "./api/auth";
import { getUserProfile } from "./api/user";
import { getUserInfo, setUserInfo } from "./api/user-info";
import type { UserProfile } from "./api/types";
// Removed Firebase imports - using webapp authentication

type AuthState = {
  user: UserProfile | null;
  isLoading: boolean;
  mode: "local" | "webapp" | null;
};

export const useAuth = (): AuthState => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [mode, setMode] = useState<AuthState["mode"]>(null);
  const lastSyncTimeRef = useRef(0); // Debounce mechanism shared across events

  useEffect(() => {
    // Check both localStorage and API for user info
    const checkStoredAuth = async () => {
      try {
        // Detect electron mode: the desktop app serves the API on this origin
        const isElectronMode = await isServedByDesktop();

        if (isElectronMode) {
          // In Electron mode, SERVER IS AUTHORITATIVE
          try {
            const apiUser = await getUserProfile();
            if (apiUser && apiUser.uid) {
              const profile: UserProfile = {
                uid: apiUser.uid,
                display_name: apiUser.display_name,
                email: apiUser.email,
                plan: "plan" in apiUser ? apiUser.plan : undefined,
              };
              // Overwrite localStorage to ensure headers match server user
              setUserInfo({ userInfo: profile, skipEvents: true });
              setMode("webapp");
              setUser(profile);
              setIsLoading(false);
              return;
            }
          } catch {
            // Treat as logged out in Electron mode
            setMode(null);
            setUser(null);
            setUserInfo({ userInfo: null });
            setIsLoading(false);
            return;
          }
        } else {
          // Web mode: Check localStorage for webapp authentication
          const profile = getUserInfo();
          if (profile) {
            if (profile.uid && profile.uid !== "default_user") {
              setMode("webapp");
              setUser(profile);
              setIsLoading(false);
              return;
            }
          }
        }

        // Remain unauthenticated; protected routes will redirect
        setMode(null);
        setUser(null);
        setUserInfo({ userInfo: null });
      } catch {
        setMode(null);
        setUser(null);
        setUserInfo({ userInfo: null });
      }
      setIsLoading(false);
    };

    checkStoredAuth();

    // Listen for storage changes (e.g., from authentication in another tab)
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === "whisper_user") {
        checkStoredAuth();
      }
    };

    const handleUserInfoChanged = () => {
      const now = Date.now();
      // Debounce: Only trigger if at least 100ms have passed since last sync
      if (now - lastSyncTimeRef.current < 100) {
        return;
      }
      lastSyncTimeRef.current = now;
      checkStoredAuth();
    };

    window.addEventListener("storage", handleStorageChange);
    window.addEventListener("userInfoChanged", handleUserInfoChanged);

    return () => {
      window.removeEventListener("storage", handleStorageChange);
      window.removeEventListener("userInfoChanged", handleUserInfoChanged);
    };
  }, []);

  return { user, isLoading, mode };
};

export const useRedirectIfNotAuth = () => {
  const { user, isLoading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading && (!user || !user.uid)) {
      router.push("/login");
    }
  }, [user, isLoading, router]);

  return user;
};
