import type Database from "better-sqlite3";
import { z } from "zod";
import { ResolvedPresetSchema, type ResolvedPreset } from "@/shared/preset";
import { DEFAULT_USER_ID } from "@/main/db/default-user";
import { logger } from "@/main/logger/logger";

const log = logger.child({ module: "SettingsRepository" });

export function createSettingsRepository({ db }: { db: Database.Database }) {
  function getPresets({
    userId: uid,
  }: {
    userId: string | null;
  }): ResolvedPreset[] {
    const targetUid = uid || DEFAULT_USER_ID;
    const includeCustomPresets = !!uid;

    const query = `
            SELECT
                p.id,
                p.uid,
                p.title,
                p.prompt,
                p.is_default,
                p.created_at,
                p.sync_state,
                CASE
                    WHEN p.is_default = 1 THEN COALESCE(o.append_text, '')
                    ELSE COALESCE(p.append_text, '')
                END AS append_text
            FROM prompt_presets p
            LEFT JOIN preset_append_overrides o
                ON p.id = o.preset_id AND o.uid = ?
            WHERE p.is_default = 1${includeCustomPresets ? " OR p.uid = ?" : ""}
            ORDER BY p.is_default DESC, p.title ASC
        `;

    try {
      const params = uid ? [targetUid, uid] : [targetUid];
      return z
        .array(ResolvedPresetSchema)
        .parse(db.prepare(query).all(...params));
    } catch (err) {
      log.error({ err, uid }, "Failed to get presets");
      throw err;
    }
  }

  return { getPresets };
}
