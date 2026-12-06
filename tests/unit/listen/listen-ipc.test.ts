import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from "vitest";
import { registerListenIpc } from "@/main/listen/listen-ipc";
import { mockStoreInstances } from "@/tests/setup/electron-mocks";
import {
  channelsRegisteredWith,
  fromRenderer,
} from "@/tests/support/from-renderer";
import { startFakeSoniox, type FakeSoniox } from "@/tests/support/fake-soniox";
import {
  buildListen,
  closeSoniox,
  type ListenWorld,
} from "@/tests/support/listen-setup";

let soniox: FakeSoniox;
let w: ListenWorld;

const invoke = (channel: string, ...args: unknown[]) =>
  fromRenderer({ method: "handle", channel, args });

beforeAll(async () => {
  soniox = await startFakeSoniox();
});

afterAll(async () => {
  await soniox.stop();
});

beforeEach(() => {
  soniox.connections.length = 0;
  w = buildListen({ sonioxUrl: soniox.url });
  registerListenIpc({
    listenService: w.listenService,
    presets: w.presets,
  });
});

afterEach(async () => {
  await closeSoniox({ soniox, listenService: w.listenService });
  w.closeDatabase();
});

describe("registerListenIpc", () => {
  test("registers the eleven Listen channels", () => {
    expect(channelsRegisteredWith("handle")).toEqual([
      "audio:is-session-active",
      "audio:send-mic-audio",
      "audio:send-system-audio",
      "audio:start-macos-system-audio",
      "audio:stop-macos-system-audio",
      "listen:change-session",
      "listen:get-analysis-preset",
      "listen:get-stranded-session",
      "listen:list-analysis-presets",
      "listen:set-analysis-preset",
      "recovery:handle-action",
    ]);
    expect(channelsRegisteredWith("on")).toEqual([]);
  });

  test("the Listen button starts a session, and the audio reaches Soniox", async () => {
    await expect(invoke("audio:is-session-active")).resolves.toBe(false);

    await expect(
      invoke("listen:change-session", { buttonText: "Listen" }),
    ).resolves.toEqual({
      success: true,
    });

    await expect(invoke("audio:is-session-active")).resolves.toBe(true);
    await expect(
      invoke("audio:send-mic-audio", {
        data: "AAAA",
        mimeType: "audio/pcm;rate=24000",
      }),
    ).resolves.toEqual({ success: true });
    await expect(
      invoke("audio:send-system-audio", {
        data: "BBBB",
        mimeType: "audio/pcm;rate=24000",
      }),
    ).resolves.toEqual({ success: true });
    await vi.waitFor(() =>
      expect(
        (["me", "them"] as const).map((stream) =>
          soniox
            .latestOf(stream)
            .received.filter((message) => message.kind === "audio")
            .map((message) => message.bytes.toString("base64")),
        ),
      ).toEqual([["AAAA"], ["BBBB"]]),
    );
    expect(
      w.windows.argsSentTo({
        window: "listen",
        channel: "audio:system-audio-data",
      }),
    ).toEqual([[{ data: "BBBB" }]]);
  });

  test("a button text the header does not have is rejected before Listen sees it", async () => {
    await expect(
      invoke("listen:change-session", { buttonText: "Pause" }),
    ).rejects.toThrow(/listen:change-session/);

    expect(w.windows.eventsTo("header")).toEqual([]);
  });

  test("a preset chosen in the Listen window is kept and used by the analysis", async () => {
    const presets = await invoke("listen:list-analysis-presets");
    expect(presets).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: "sales" })]),
    );
    await expect(invoke("listen:get-analysis-preset")).resolves.toEqual({
      presetId: "meetings",
    });

    await expect(
      invoke("listen:set-analysis-preset", { presetId: "sales" }),
    ).resolves.toEqual({ success: true });

    await expect(invoke("listen:get-analysis-preset")).resolves.toEqual({
      presetId: "sales",
    });
    expect(w.listenService.getAnalysisContext()).toMatchObject({
      selectedPresetId: "sales",
      analysisProfile: "sales_analysis",
    });
  });

  test("a preset chosen while the settings file cannot be written still runs, and the save error comes back", async () => {
    const [settingsStore] = mockStoreInstances;
    settingsStore?.set.mockImplementation(() => {
      throw new Error("EACCES: permission denied");
    });

    await expect(
      invoke("listen:set-analysis-preset", { presetId: "sales" }),
    ).resolves.toEqual({
      success: false,
      error: "EACCES: permission denied",
    });

    expect(w.listenService.getAnalysisContext()).toMatchObject({
      selectedPresetId: "sales",
      analysisProfile: "sales_analysis",
    });
  });

  test("the recovery toast reads the stranded session and finalizes it", async () => {
    await expect(invoke("listen:get-stranded-session")).resolves.toBeNull();
    const sessionId = w.repositories.session.create({
      userId: "user-1",
      type: "listen",
    });
    if (!sessionId) throw new Error("No session created");
    w.repositories.conversations.record.transcript({
      sessionId,
      speaker: "Me",
      text: "Left open by a crash",
    });
    await w.listenService.bootstrapRecovery();

    await expect(invoke("listen:get-stranded-session")).resolves.toMatchObject({
      id: sessionId,
    });
    await expect(
      invoke("recovery:handle-action", { action: "dismiss", sessionId }),
    ).rejects.toThrow(/recovery:handle-action/);
    await expect(
      invoke("recovery:handle-action", { action: "finalize", sessionId }),
    ).resolves.toEqual({ success: true });

    await expect(invoke("listen:get-stranded-session")).resolves.toBeNull();
    await vi.waitFor(() =>
      expect(w.repositories.session.getById(sessionId)?.ended_at).toEqual(
        expect.any(Number),
      ),
    );
  });
});
