import type Store from "electron-store";
import { z } from "zod";
import { userIdOf, type ReadCurrentUser } from "@/main/auth/current-user";
import type { createPresetRepository } from "@/main/db/repositories/preset";
import { errorMessage } from "@/main/logger/errors";
import { logger } from "@/main/logger/logger";
import { shortId } from "@/main/logger/short-id";
import type { Windows, WindowName } from "@/main/window/window-manager";
import type { Outcome } from "@/shared/ipc-types";
import type { ResolvedPreset } from "@/shared/preset";
import {
  DEFAULT_PRESET_ID,
  DEFAULT_PRESETS,
  defaultPresetOf,
  profileOf,
  type AnalysisProfile,
  type DefaultPresetId,
} from "./default-presets";

const log = logger.child({ module: "Presets" });

export type PresetsDependencies = {
  repository: Pick<ReturnType<typeof createPresetRepository>, "getPresets">;
  store: Pick<Store<Record<string, unknown>>, "get" | "set">;
  currentUser: ReadCurrentUser;
  windows: Pick<Windows, "send" | "isOpen" | "isVisible">;
};

export type Presets = ReturnType<typeof createPresets>;

export type CurrentPreset = {
  id: DefaultPresetId;
  profile: AnalysisProfile;
  role: string;
  personalization: string;
};

export function presetInUse({
  id,
  personalization,
}: {
  id: DefaultPresetId;
  personalization: string;
}): CurrentPreset {
  const facts = personalization.trim();
  const text = defaultPresetOf({ presetId: id })?.prompt ?? "";
  return {
    id,
    profile: profileOf({ presetId: id }),
    role: facts === "" ? text : `${text} ${facts}`,
    personalization: facts,
  };
}

const NOTIFIED_WINDOWS: WindowName[] = ["settings", "listen"];
const NOTICE_DEBOUNCE_MS = 300;

const StoredUserSchema = z.record(z.string(), z.unknown()).catch({});
const SelectionSchema = z.object({
  analysisPresetId: z
    .literal(DEFAULT_PRESETS.map((preset) => preset.id))
    .catch(DEFAULT_PRESET_ID),
});

const userKey = (uid: string | null) =>
  uid ? `users.${uid}` : "users.default";

export function createPresets({
  repository,
  store,
  currentUser,
  windows,
}: PresetsDependencies) {
  let pendingNotice: ReturnType<typeof setTimeout> | undefined;
  const chosenThisRun = new Map<string, string | null>();

  const uid = () => userIdOf(currentUser());

  function list(): ResolvedPreset[] {
    try {
      return repository.getPresets({ userId: uid() });
    } catch (error) {
      const userId = uid();
      log.error(
        { err: error, uid: userId === null ? null : shortId(userId) },
        "Error getting presets",
      );
      return [];
    }
  }

  const storedUser = () => StoredUserSchema.parse(store.get(userKey(uid())));

  function selected(): DefaultPresetId {
    const chosen = chosenThisRun.get(userKey(uid()));
    if (chosen !== undefined)
      return SelectionSchema.parse({ analysisPresetId: chosen })
        .analysisPresetId;
    try {
      return SelectionSchema.parse(storedUser()).analysisPresetId;
    } catch (error) {
      log.error({ err: error }, "Error reading the chosen Preset");
      return DEFAULT_PRESET_ID;
    }
  }

  function current(): CurrentPreset {
    const id = selected();
    const saved = list().find((preset) => preset.id === id);
    return presetInUse({ id, personalization: saved?.append_text ?? "" });
  }

  function select({ presetId }: { presetId: string | null }): Outcome {
    chosenThisRun.set(userKey(uid()), presetId);
    try {
      store.set(userKey(uid()), {
        ...storedUser(),
        analysisPresetId: presetId,
      });
      return { success: true };
    } catch (error) {
      log.error({ err: error, presetId }, "Error saving the analysis preset");
      return { success: false, error: errorMessage(error) };
    }
  }

  function notifyPresetUpdate({
    action,
    presetId,
    title = null,
  }: {
    action: string;
    presetId: string;
    title?: string | null;
  }) {
    const notice: { action: string; presetId: string; title?: string } = {
      action,
      presetId,
    };
    if (title) notice.title = title;
    if (pendingNotice !== undefined) clearTimeout(pendingNotice);
    pendingNotice = setTimeout(() => {
      pendingNotice = undefined;
      const targets = NOTIFIED_WINDOWS.filter(
        (window) =>
          windows.isOpen({ window }) &&
          (window === "settings" || windows.isVisible({ window })),
      );
      log.info({ windows: targets.length }, "Sending listen:presets-updated");
      for (const window of targets)
        windows.send({
          window,
          channel: "listen:presets-updated",
          args: [notice],
        });
    }, NOTICE_DEBOUNCE_MS);
  }

  return { list, selected, current, select, notifyPresetUpdate };
}
