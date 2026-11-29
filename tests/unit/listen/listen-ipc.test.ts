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
import { registerListenIpc } from "../../../src/main/listen/listen-ipc";
import {
  channelsRegisteredWith,
  fromRenderer,
} from "../../support/from-renderer";
import { startFakeRelay, type FakeRelay } from "../../support/fake-relay";
import {
  buildListen,
  closeListenDatabase,
  closeRelay,
  type ListenWorld,
} from "../../support/listen-setup";

// The Listen window's and the header's Listen channels, on the real Listen service (listenSetup).

let relay: FakeRelay;
let w: ListenWorld;

const invoke = (channel: string, ...args: unknown[]) =>
  fromRenderer({ method: "handle", channel, args });

beforeAll(async () => {
  relay = await startFakeRelay();
});

afterAll(async () => {
  await relay.stop();
});

beforeEach(() => {
  relay.connections.length = 0;
  w = buildListen({ relayUrl: relay.url });
  registerListenIpc({
    listenService: w.listenService,
    settingsService: w.settingsService,
  });
});

afterEach(async () => {
  await closeRelay({ relay, listenService: w.listenService });
  closeListenDatabase();
});

describe("registerListenIpc", () => {
  test("registers the eleven Listen channels", () => {
    expect(channelsRegisteredWith("handle").sort()).toEqual([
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

  test("the Listen button starts a session, and the audio reaches the relay", async () => {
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
        relay
          .latest()
          .received.filter((message) => message.type === "AUDIO")
          .map((message) => [message.stream, message.data]),
      ).toEqual([
        ["me", "AAAA"],
        ["them", "BBBB"],
      ]),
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

  test("the recovery toast reads the stranded session and finalizes it", async () => {
    await expect(invoke("listen:getStrandedSession")).resolves.toBeNull();
    const sessionId = w.repositories.session.create({
      userId: "user-1",
      type: "listen",
    });
    if (!sessionId) throw new Error("No session created");
    w.repositories.stt.addTranscript({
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
