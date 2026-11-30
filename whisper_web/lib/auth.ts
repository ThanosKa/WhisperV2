import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useMountEffect } from "@/hooks/use-mount-effect";
import { isServedByDesktop } from "./api/auth";
import { getUserProfile } from "./api/user";
import { getUserInfo, setUserInfo } from "./api/user-info";
import type { UserProfile } from "./api/types";

type AuthState = {
  user: UserProfile | null;
  isLoading: boolean;
  mode: "local" | "webapp" | null;
};

async function readStoredAuth(): Promise<UserProfile | null> {
  try {
    if (await isServedByDesktop()) {
      const apiUser = await getUserProfile();
      if (apiUser && apiUser.uid) {
        const profile: UserProfile = {
          uid: apiUser.uid,
          display_name: apiUser.display_name,
          email: apiUser.email,
          plan: "plan" in apiUser ? apiUser.plan : undefined,
        };
        setUserInfo({ userInfo: profile, skipEvents: true });
        return profile;
      }
      return null;
    }
    const profile = getUserInfo();
    if (profile && profile.uid && profile.uid !== "default_user") {
      return profile;
    }
    return null;
  } catch {
    return null;
  }
}

const useAuthState = ({
  redirectWhenSignedOut,
}: {
  redirectWhenSignedOut: boolean;
}): AuthState => {
  const router = useRouter();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [mode, setMode] = useState<AuthState["mode"]>(null);
  const lastSyncTimeRef = useRef(0);

  useMountEffect(() => {
    const checkStoredAuth = async () => {
      const profile = await readStoredAuth();
      if (profile) {
        setMode("webapp");
        setUser(profile);
      } else {
        setMode(null);
        setUser(null);
        setUserInfo({ userInfo: null });
        if (redirectWhenSignedOut) router.push("/login");
      }
      setIsLoading(false);
    };

    void checkStoredAuth();

    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === "whisper_user") {
        void checkStoredAuth();
      }
    };

    const handleUserInfoChanged = () => {
      const now = Date.now();
      if (now - lastSyncTimeRef.current < 100) {
        return;
      }
      lastSyncTimeRef.current = now;
      void checkStoredAuth();
    };

    window.addEventListener("storage", handleStorageChange);
    window.addEventListener("userInfoChanged", handleUserInfoChanged);

    return () => {
      window.removeEventListener("storage", handleStorageChange);
      window.removeEventListener("userInfoChanged", handleUserInfoChanged);
    };
  });

  return { user, isLoading, mode };
};

export const useAuth = (): AuthState =>
  useAuthState({ redirectWhenSignedOut: false });

export const useRedirectIfNotAuth = () =>
  useAuthState({ redirectWhenSignedOut: true }).user;
