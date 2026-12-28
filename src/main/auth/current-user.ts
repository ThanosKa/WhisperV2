import { z } from "zod";

export const UserProfileSchema = z.object({
  uid: z
    .string()
    .min(1)
    .refine((uid) => uid !== "undefined" && uid !== "null", {
      message: "uid is not a user id",
    }),
  email: z.string().nullish(),
  displayName: z.string().nullish(),
  plan: z.string().nullish(),
});

export type UserProfile = z.infer<typeof UserProfileSchema>;

export type CurrentUser =
  | { kind: "signedOut" }
  | { kind: "signedIn"; profile: UserProfile; sessionUuid: string };

export type ReadCurrentUser = () => CurrentUser;

export const userIdOf = (user: CurrentUser): string | null =>
  user.kind === "signedIn" ? user.profile.uid : null;
