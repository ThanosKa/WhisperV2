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
      "listen:changeSession",
      "listen:getAnalysisPreset",
      "listen:getStrandedSession",
      "listen:handleRecoveryAction",
      "listen:isSessionActive",
      "listen:listAnalysisPresets",
      "listen:sendMicAudio",
      "listen:sendSystemAudio",
      "listen:setAnalysisPreset",
      "listen:startMacosSystemAudio",
      "listen:stopMacosSystemAudio",
    ]);
    expect(channelsRegisteredWith("on")).toEqual([]);
  });

  test("the Listen button starts a session, and the audio reaches Soniox", async () => {
    await expect(invoke("listen:isSessionActive")).resolves.toBe(false);

    await expect(invoke("listen:changeSession", "Listen")).resolves.toEqual({
      success: true,
    });

    await expect(invoke("listen:isSessionActive")).resolves.toBe(true);
    await expect(
      invoke("listen:sendMicAudio", {
        data: "AAAA",
        mimeType: "audio/pcm;rate=24000",
      }),
    ).resolves.toEqual({ success: true });
    await expect(
      invoke("listen:sendSystemAudio", {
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
      w.windows.argsSentTo({ window: "listen", channel: "system-audio-data" }),
    ).toEqual([[{ data: "BBBB" }]]);
  });

  test("a button text the header does not have is rejected before Listen sees it", async () => {
    await expect(invoke("listen:changeSession", "Pause")).rejects.toThrow(
      /listen:changeSession/,
    );

    expect(w.windows.eventsTo("header")).toEqual([]);
  });

  test("a preset chosen in the Listen window is kept and used by the analysis", async () => {
    const presets = await invoke("listen:listAnalysisPresets");
    expect(presets).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: "sales" })]),
    );
    await expect(invoke("listen:getAnalysisPreset")).resolves.toEqual({
      presetId: "meetings",
    });

    await expect(
      invoke("listen:setAnalysisPreset", { presetId: "sales" }),
    ).resolves.toEqual({ success: true });

    await expect(invoke("listen:getAnalysisPreset")).resolves.toEqual({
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
      invoke("listen:setAnalysisPreset", { presetId: "sales" }),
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
    await expect(invoke("listen:getStrandedSession")).resolves.toBeNull();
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

    await expect(invoke("listen:getStrandedSession")).resolves.toMatchObject({
      id: sessionId,
    });
    await expect(
      invoke("listen:handleRecoveryAction", "dismiss", sessionId),
    ).rejects.toThrow(/listen:handleRecoveryAction/);
    await expect(
      invoke("listen:handleRecoveryAction", "finalize", sessionId),
    ).resolves.toEqual({ success: true });

    await expect(invoke("listen:getStrandedSession")).resolves.toBeNull();
    await vi.waitFor(() =>
      expect(w.repositories.session.getById(sessionId)?.ended_at).toEqual(
        expect.any(Number),
      ),
    );
  });
});
