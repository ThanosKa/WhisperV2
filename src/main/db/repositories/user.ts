import type Database from "better-sqlite3";
import { z } from "zod";
import { logger } from "@/main/logger/logger";
import { errorMessage } from "@/main/logger/errors";
import { nowSeconds } from "@/main/db/now-seconds";

const log = logger.child({ module: "UserRepository" });

export const UserRowSchema = z.object({
  uid: z.string(),
  display_name: z.string(),
  email: z.string(),
  created_at: z.number().nullable(),
  auto_update_enabled: z.number().nullable(),
});

export type UserRow = z.infer<typeof UserRowSchema>;

export type NewUser = {
  uid: string;
  displayName?: string | null | undefined;
  email?: string | null | undefined;
};

export type CloudPlan = {
  uid: string;
  displayName?: string | null | undefined;
  email?: string | null | undefined;
  plan?: string | null | undefined;
  apiQuota?: unknown;
};

export function mergeCloudPlan<Row extends UserRow>({
  row,
  cloud,
}: {
  row: Row | null | undefined;
  cloud: CloudPlan | null | undefined;
}) {
  if (!cloud || !cloud.plan) return row;
  if (row)
    return { ...row, plan: cloud.plan, apiQuota: cloud.apiQuota || null };
  return {
    uid: cloud.uid,
    display_name: cloud.displayName || "",
    email: cloud.email || "",
    plan: cloud.plan,
    apiQuota: cloud.apiQuota || null,
  };
}

export function createUserRepository({ db }: { db: Database.Database }) {
  function findOrCreate(
    user: NewUser | null | undefined,
  ): UserRow | null | undefined {
    if (!user || !user.uid) {
      throw new Error("User object and uid are required");
    }

    const { uid, displayName, email } = user;
    const now = nowSeconds();

    const safeDisplayName = displayName || "User";
    const safeEmail = email || "no-email@example.com";

    const query = `
            INSERT INTO users (uid, display_name, email, created_at)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(uid) DO UPDATE SET
                display_name=excluded.display_name,
                email=excluded.email
        `;

    try {
      db.prepare(query).run(uid, safeDisplayName, safeEmail, now);
      const result = getById({ userId: uid });
      return result;
    } catch (err) {
      log.error({ err }, "Failed to find or create user");
      throw new Error(
        `Failed to create user in database: ${errorMessage(err)}`,
      );
    }
  }

  function getById({
    userId: uid,
  }: {
    userId: string | null | undefined;
  }): UserRow | null | undefined {
    if (!uid) return null;

    const row = db.prepare("SELECT * FROM users WHERE uid = ?").get(uid);
    const result = row === undefined ? undefined : UserRowSchema.parse(row);
    return result;
  }

  return { findOrCreate, getById };
}
