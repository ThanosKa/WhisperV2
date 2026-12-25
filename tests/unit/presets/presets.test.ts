import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type Store from "electron-store";
import type Database from "better-sqlite3";
import { openDatabase } from "@/main/db/database";
import { createPresetRepository } from "@/main/db/repositories/preset";
import { defaultPresetOf } from "@/main/presets/default-presets";
import { createPresets } from "@/main/presets/presets";
import type { CurrentUser } from "@/main/auth/current-user";
import {
  createWindowsRecorder,
  type WindowsRecorder,
} from "@/tests/support/windows-recorder";

const { default: RealStore } = await vi.importActual<{ default: typeof Store }>(
  "electron-store",
);

const { lines } = vi.hoisted(() => ({ lines: [] as string[] }));

vi.mock("@/main/logger/logger", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/main/logger/logger")>();
  return {
    ...actual,
    logger: actual.createLogger({
      level: "debug",
      pretty: false,
      destination: { write: (line: string) => void lines.push(line) },
    }),
  };
});

const ann: CurrentUser = {
  kind: "signedIn",
  sessionUuid: "ann-session",
  profile: { uid: "ann" },
};
const bob: CurrentUser = {
  kind: "signedIn",
  sessionUuid: "bob-session",
  profile: { uid: "bob" },
};

let db: Database.Database;
let storeDir: string;
let windows: WindowsRecorder;
let user: CurrentUser;

beforeEach(() => {
  vi.useFakeTimers();
  db = openDatabase({ path: ":memory:" });
  storeDir = fs.mkdtempSync(path.join(os.tmpdir(), "whisper-presets-"));
  windows = createWindowsRecorder({ visible: ["listen", "header"] });
  user = ann;
});

afterEach(() => {
  vi.useRealTimers();
  db.close();
  fs.rmSync(storeDir, { recursive: true, force: true });
});

const store = () =>
  new RealStore<Record<string, unknown>>({
    name: "whisper-settings",
    cwd: storeDir,
    defaults: { users: {} },
  });

const launch = ({
  settingsStore = store(),
}: { settingsStore?: Store<Record<string, unknown>> } = {}) =>
  createPresets({
    repository: createPresetRepository({ db }),
    store: settingsStore,
    currentUser: () => user,
    windows,
  });

describe("the analysis preset selection", () => {
  test("is Meetings when nothing is saved, and keeps a choice after a restart", () => {
    expect(launch().selected()).toBe("meetings");

    expect(launch().select({ presetId: "sales" })).toEqual({ success: true });
    expect(launch().selected()).toBe("sales");
  });

  test("reads as Meetings when the saved choice is a custom preset an older release saved", () => {
    const settingsStore = store();
    settingsStore.set("users.ann", {
      analysisPresetId: "9b2f6c1e-legacy-custom-preset",
    });

    expect(launch({ settingsStore }).selected()).toBe("meetings");
  });

  test("reads as Meetings when the saved choice is cleared", () => {
    launch().select({ presetId: null });

    expect(launch().selected()).toBe("meetings");
  });

  test("keeps each user's choice apart, the signed-out one under its own key, beside keys older releases saved", () => {
    const settingsStore = store();
    settingsStore.set("users.ann", { fontSize: 16 });
    const presets = launch({ settingsStore });

    presets.select({ presetId: "sales" });
    user = bob;
    presets.select({ presetId: "school" });
    user = { kind: "signedOut" };
    presets.select({ presetId: "recruiting" });

    expect(store().get("users")).toEqual({
      ann: { fontSize: 16, analysisPresetId: "sales" },
      bob: { analysisPresetId: "school" },
      default: { analysisPresetId: "recruiting" },
    });
    user = ann;
    expect(presets.selected()).toBe("sales");
  });

  test("a stored value that is not text, or not an object, reads as Meetings", () => {
    const settingsStore = store();
    settingsStore.set("users.ann", { analysisPresetId: 5 });
    expect(launch({ settingsStore }).selected()).toBe("meetings");

    settingsStore.set("users.ann", "not settings");
    expect(launch({ settingsStore }).selected()).toBe("meetings");
  });
});

describe("the Preset in use", () => {
  const personalize = ({
    id,
    userId,
    text,
  }: {
    id: string;
    userId: string;
    text: string;
  }) =>
    createPresetRepository({ db }).update({
      id,
      changes: { append_text: text },
      userId,
    });

  test("is Meetings with its own text when nothing was chosen or written", () => {
    expect(launch().current()).toEqual({
      id: "meetings",
      profile: "meeting",
      role: defaultPresetOf({ presetId: "meetings" })?.prompt,
      personalization: "",
    });
  });

  test("is the stored choice after a restart, with the Personalization after the Preset text", () => {
    personalize({ id: "sales", userId: "ann", text: " We sell to clinics.\n" });
    launch().select({ presetId: "sales" });

    expect(launch().current()).toEqual({
      id: "sales",
      profile: "sales",
      role: `${defaultPresetOf({ presetId: "sales" })?.prompt} We sell to clinics.`,
      personalization: "We sell to clinics.",
    });
  });

  test("follows a new choice, new Personalization and another user, without a restart", () => {
    const presets = launch();
    presets.select({ presetId: "sales" });
    expect(presets.current()).toMatchObject({ id: "sales" });

    personalize({ id: "sales", userId: "ann", text: "We sell desks." });
    expect(presets.current().personalization).toBe("We sell desks.");

    presets.select({ presetId: "school" });
    expect(presets.current()).toMatchObject({
      id: "school",
      personalization: "",
    });

    user = bob;
    expect(presets.current()).toMatchObject({ id: "meetings" });
    user = ann;
    expect(presets.current()).toMatchObject({ id: "school" });
  });

  test("keeps the choice for this run when the settings file cannot be written", () => {
    const settingsStore = store();
    vi.spyOn(settingsStore, "set").mockImplementation(() => {
      throw new Error("EACCES: permission denied");
    });
    const presets = launch({ settingsStore });

    expect(presets.select({ presetId: "sales" })).toEqual({
      success: false,
      error: "EACCES: permission denied",
    });

    expect(presets.current()).toMatchObject({ id: "sales" });
    expect(launch().current()).toMatchObject({ id: "meetings" });
  });

  test("is Meetings when the settings file cannot be read, and a choice made then holds for this run and leaves the file alone", () => {
    const presets = launch();
    const file = store().path;
    fs.writeFileSync(file, "{ not json");

    expect(presets.current()).toMatchObject({ id: "meetings" });
    expect(presets.select({ presetId: "sales" })).toMatchObject({
      success: false,
    });
    expect(presets.current()).toMatchObject({ id: "sales" });
    expect(fs.readFileSync(file, "utf8")).toBe("{ not json");
  });

  test("keeps the chosen Preset, without Personalization, when the database fails", () => {
    personalize({ id: "sales", userId: "ann", text: "We sell desks." });
    const presets = launch();
    presets.select({ presetId: "sales" });
    db.close();

    expect(presets.current()).toMatchObject({
      id: "sales",
      role: defaultPresetOf({ presetId: "sales" })?.prompt,
      personalization: "",
    });
  });
});

describe("the preset list", () => {
  test("is the five defaults with the signed-in user's append text, and none signed out", () => {
    createPresetRepository({ db }).update({
      id: "sales",
      changes: { append_text: "Be brief" },
      userId: "ann",
    });
    const presets = launch();

    const appendText = () =>
      Object.fromEntries(
        presets.list().map((preset) => [preset.id, preset.append_text]),
      );
    expect(appendText()).toEqual({
      "customer-support": "",
      meetings: "",
      recruiting: "",
      sales: "Be brief",
      school: "",
    });
    user = { kind: "signedOut" };
    expect(appendText().sales).toBe("");
  });

  test("is empty when the database fails, and the error log carries no full uid", () => {
    const uid = "uid-ada-4821-7f3c";
    user = { kind: "signedIn", sessionUuid: "ada-session", profile: { uid } };
    const presets = launch();
    lines.length = 0;
    db.close();

    expect(presets.list()).toEqual([]);
    expect(lines.join("")).toContain("Error getting presets");
    expect(lines.filter((line) => line.includes(uid))).toEqual([]);
  });
});

describe("a preset change notice", () => {
  test("reaches the Settings window and a visible Listen window once the debounce ends, once per burst", () => {
    const presets = launch();
    presets.notifyPresetUpdate({ action: "updated", presetId: "sales" });
    presets.notifyPresetUpdate({ action: "updated", presetId: "school" });
    expect(windows.eventsTo("settings")).toEqual([]);

    vi.advanceTimersByTime(300);

    const notice = [
      "listen:presets-updated",
      { action: "updated", presetId: "school" },
    ];
    expect(windows.eventsTo("settings")).toEqual([notice]);
    expect(windows.eventsTo("listen")).toEqual([notice]);
    expect(windows.eventsTo("header")).toEqual([]);
  });

  test("skips a hidden Listen window", () => {
    windows.setVisibility({ window: "listen", visible: false });

    launch().notifyPresetUpdate({ action: "updated", presetId: "sales" });
    vi.advanceTimersByTime(300);

    expect(windows.eventsTo("settings")).toHaveLength(1);
    expect(windows.eventsTo("listen")).toEqual([]);
  });

  test("carries the title only when it has one", () => {
    const presets = launch();

    presets.notifyPresetUpdate({
      action: "updated",
      presetId: "sales",
      title: null,
    });
    vi.advanceTimersByTime(300);
    presets.notifyPresetUpdate({
      action: "updated",
      presetId: "sales",
      title: "Renamed",
    });
    vi.advanceTimersByTime(300);

    expect(windows.eventsTo("settings")).toEqual([
      ["listen:presets-updated", { action: "updated", presetId: "sales" }],
      [
        "listen:presets-updated",
        { action: "updated", presetId: "sales", title: "Renamed" },
      ],
    ]);
  });
});
