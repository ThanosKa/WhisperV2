import type Database from "better-sqlite3";
import { z } from "zod";
import { nowSeconds } from "@/main/db/now-seconds";
import {
  DEFAULT_PRESETS,
  defaultPresetOf,
} from "@/main/presets/default-presets";
import type { ResolvedPreset } from "@/shared/preset";

export type PresetChanges = {
  title?: string | undefined;
  prompt?: string | undefined;
  append_text?: string | null | undefined;
};

const AppendRowSchema = z.object({
  preset_id: z.string(),
  append_text: z.string().nullable(),
});

export function createPresetRepository({ db }: { db: Database.Database }) {
  function appendTexts({
    userId,
  }: {
    userId: string | null;
  }): Map<string, string> {
    if (userId === null) return new Map();
    const rows = z
      .array(AppendRowSchema)
      .parse(
        db
          .prepare(
            "SELECT preset_id, append_text FROM preset_append_overrides WHERE uid = ?",
          )
          .all(userId),
      );
    return new Map(rows.map((row) => [row.preset_id, row.append_text ?? ""]));
  }

  function getPresets({ userId }: { userId: string | null }): ResolvedPreset[] {
    const appended = appendTexts({ userId });
    return DEFAULT_PRESETS.map(({ id, title, prompt }) => ({
      id,
      uid: "",
      title,
      prompt,
      is_default: 1,
      created_at: null,
      sync_state: null,
      append_text: appended.get(id) ?? "",
    }));
  }

  function update({
    id,
    changes,
    userId,
  }: {
    id: string;
    changes: PresetChanges;
    userId: string | null;
  }): { changes: number } {
    const preset = defaultPresetOf({ presetId: id });
    if (preset === undefined) throw new Error("Preset not found");
    if (changes.prompt !== undefined && changes.prompt !== preset.prompt) {
      throw new Error("Cannot modify prompt for default presets");
    }
    if (changes.append_text === undefined) return { changes: 1 };
    if (userId === null) throw new Error("Not signed in");

    if (changes.append_text) {
      db.prepare(
        `INSERT INTO preset_append_overrides (preset_id, uid, append_text, updated_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(preset_id, uid) DO UPDATE SET append_text = excluded.append_text, updated_at = excluded.updated_at`,
      ).run(id, userId, changes.append_text, nowSeconds());
    } else {
      db.prepare(
        "DELETE FROM preset_append_overrides WHERE preset_id = ? AND uid = ?",
      ).run(id, userId);
    }
    return { changes: 1 };
  }

  return { getPresets, update };
}
