import { z } from "zod";

const UserProfileSchema = z.object({
  uid: z.string(),
  display_name: z.string().catch(""),
  email: z.string().catch(""),
  plan: z.string().optional().catch(undefined),
});

export type UserProfile = z.infer<typeof UserProfileSchema>;

export const getUserInfo = (): UserProfile | null => {
  if (typeof window === "undefined") return null;

  const storedUserInfo = localStorage.getItem("whisper_user");
  if (!storedUserInfo) return null;
  let stored: unknown;
  try {
    stored = JSON.parse(storedUserInfo);
  } catch {
    localStorage.removeItem("whisper_user");
    return null;
  }
  const profile = UserProfileSchema.safeParse(stored);
  return profile.success ? profile.data : null;
};

export const setUserInfo = ({
  userInfo,
  skipEvents = false,
}: {
  userInfo: UserProfile | null;
  skipEvents?: boolean;
}) => {
  if (typeof window === "undefined") return;

  if (userInfo) {
    localStorage.setItem("whisper_user", JSON.stringify(userInfo));
  } else {
    localStorage.removeItem("whisper_user");
  }

  if (!skipEvents) {
    window.dispatchEvent(new Event("userInfoChanged"));
  }
};
