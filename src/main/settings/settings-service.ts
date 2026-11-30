import type Store from "electron-store";
import { z } from "zod";
import { userIdOf, type ReadCurrentUser } from "@/main/db/current-user";
import type { Windows, WindowName } from "@/main/window/window-manager";
import { errorMessage } from "@/main/logger/errors";
import { logger } from "@/main/logger/logger";
import type { EventArgs } from "@/shared/ipc";
import type { Keybinds, Outcome } from "@/shared/ipc-types";
import type { ResolvedPreset } from "@/shared/preset";
import type { createSettingsRepository } from "./settings-repository";

const log = logger.child({ module: "SettingsService" });

export type SettingsServiceDependencies = {
  store: Pick<Store<Record<string, unknown>>, "get" | "set">;
  repository: ReturnType<typeof createSettingsRepository>;
  currentUser: ReadCurrentUser;
  windows: Pick<Windows, "send" | "isOpen" | "isVisible">;
};

export type SettingsService = ReturnType<typeof createSettingsService>;

const StoredSettingsSchema = z.record(z.string(), z.unknown());

const NOTIFIED_WINDOWS: WindowName[] = ["settings", "listen"];
const NOTICE_DEBOUNCE_MS = 300;

type SettingsEvent = "settings-updated" | "presets-updated";

const DEFAULT_KEYBINDS = {
  moveUp: "Cmd+Up",
  moveDown: "Cmd+Down",
  moveLeft: "Cmd+Left",
  moveRight: "Cmd+Right",
  toggleVisibility: "Cmd+\\",
  toggleClickThrough: "Cmd+M",
  nextStep: "Cmd+Enter",
  manualScreenshot: "Cmd+Shift+S",
} satisfies Keybinds;

const DEFAULT_ANALYSIS_PRESET_ID = "meetings";

function getDefaultSettings() {
  return {
    profile: "school",
    language: "en",
    screenshotInterval: "5000",
    imageQuality: "0.8",
    layoutMode: "stacked",
    keybinds: DEFAULT_KEYBINDS,
    throttleTokens: 500,
    maxTokens: 2000,
    throttlePercent: 80,
    backgroundTransparency: 0.5,
    fontSize: 14,
    contentProtection: true,
    analysisPresetId: DEFAULT_ANALYSIS_PRESET_ID,
  };
}

const SettingsSchema = z.looseObject({
  analysisPresetId: z.string().nullable().catch(DEFAULT_ANALYSIS_PRESET_ID),
});

export type Settings = z.infer<typeof SettingsSchema>;

const userSettingsKey = (uid: string | null) =>
  uid ? `users.${uid}` : "users.default";

export function createSettingsService({
  store,
  repository,
  currentUser,
  windows,
}: SettingsServiceDependencies) {
  const pendingNotices = new Map<
    SettingsEvent,
    ReturnType<typeof setTimeout>
  >();

  const windowsToNotify = (): WindowName[] =>
    NOTIFIED_WINDOWS.filter(
      (window) =>
        windows.isOpen({ window }) &&
        (window === "settings" || windows.isVisible({ window })),
    );

  function sendNow<C extends SettingsEvent>({
    event,
    args,
  }: {
    event: C;
    args: EventArgs[C];
  }) {
    const targets = windowsToNotify();
    if (targets.length === 0) {
      log.info({ event }, "No relevant windows found for event");
      return;
    }
    log.info(
      { event, windows: targets.length },
      "Sending event to relevant windows",
    );
    for (const window of targets)
      windows.send({ window, channel: event, args });
  }

  function notify<C extends SettingsEvent>({
    event,
    args,
  }: {
    event: C;
    args: EventArgs[C];
  }) {
    const pending = pendingNotices.get(event);
    if (pending !== undefined) clearTimeout(pending);
    pendingNotices.set(
      event,
      setTimeout(() => {
        pendingNotices.delete(event);
        sendNow({ event, args });
      }, NOTICE_DEBOUNCE_MS),
    );
  }

  const uid = () => userIdOf(currentUser());

  async function getSettings(): Promise<Settings> {
    try {
      const savedSettings = StoredSettingsSchema.parse(
        store.get(userSettingsKey(uid()), {}),
      );
      return SettingsSchema.parse({
        ...getDefaultSettings(),
        ...savedSettings,
      });
    } catch (error) {
      log.error({ err: error }, "Error getting settings from store");
      return SettingsSchema.parse(getDefaultSettings());
    }
  }

  async function saveSettings(settings: Partial<Settings>): Promise<Outcome> {
    try {
      const key = userSettingsKey(uid());
      const newSettings = {
        ...StoredSettingsSchema.parse(store.get(key, {})),
        ...settings,
      };
      store.set(key, newSettings);
      notify({ event: "settings-updated", args: [newSettings] });
      return { success: true };
    } catch (error) {
      log.error({ err: error }, "Error saving settings to store");
      return { success: false, error: errorMessage(error) };
    }
  }

  async function getPresets(): Promise<ResolvedPreset[]> {
    try {
      return repository.getPresets({ userId: uid() });
    } catch (error) {
      log.error({ err: error }, "Error getting presets");
      return [];
    }
  }

  async function getAutoUpdateSetting(): Promise<boolean> {
    try {
      return repository.getAutoUpdate({ userId: uid() });
    } catch (error) {
      log.error({ err: error }, "Error getting auto update setting");
      return true;
    }
  }

  async function setAutoUpdateSetting({
    isEnabled,
  }: {
    isEnabled: boolean;
  }): Promise<Outcome> {
    try {
      repository.setAutoUpdate({ userId: uid(), isEnabled });
      return { success: true };
    } catch (error) {
      log.error({ err: error }, "Error setting auto update setting");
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
    const data: { action: string; presetId: string; title?: string } = {
      action,
      presetId,
    };
    if (title) data.title = title;
    notify({ event: "presets-updated", args: [data] });
  }

  return {
    getSettings,
    saveSettings,
    getPresets,
    getAutoUpdateSetting,
    setAutoUpdateSetting,
    notifyPresetUpdate,
  };
}
