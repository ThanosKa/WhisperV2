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
import { EventEmitter } from "node:events";
import {
  createSttService,
  type SttService,
  type SttServiceDependencies,
} from "@/main/listen/stt/stt-service";
import type { CurrentUser } from "@/main/db/current-user";
import { createLeaseClient } from "@/main/listen/stt/lease-client";
import { productionSttTiming } from "@/main/listen/stt/stt-timing";
import { createFakeWhisperApp } from "@/tests/support/fake-whisper-app";
import { startFakeRelay, type FakeRelay } from "@/tests/support/fake-relay";
import {
  createWindowsRecorder,
  type WindowsRecorder,
} from "@/tests/support/windows-recorder";

const childProcesses = vi.hoisted(() => ({
  fake: null as
    | ((command: string) => import("node:events").EventEmitter)
    | null,
}));

vi.mock("child_process", async (importOriginal) => {
  const actual = await importOriginal<typeof import("child_process")>();
  return {
    ...actual,
    spawn: (...args: Parameters<typeof actual.spawn>) =>
      childProcesses.fake
        ? childProcesses.fake(args[0])
        : actual.spawn(...args),
  };
});

const signedIn: CurrentUser = {
  kind: "signedIn",
  sessionUuid: "desktop-session-uuid",
  profile: { uid: "user-1" },
};

let relay: FakeRelay;
const whisperApp = createFakeWhisperApp();
let windows: WindowsRecorder;
let service: SttService;
let utterances: { speaker: string; text: string }[];

const build = (overrides: Partial<SttServiceDependencies> = {}) => {
  service = createSttService({
    leaseClient: createLeaseClient({
      apiBaseUrl: whisperApp.baseUrl,
      fetch: whisperApp.fetch,
      currentUser: () => signedIn,
    }),
    sonioxUrl: relay.url,
    timing: productionSttTiming,
    maxUtteranceChars: 50,
    systemAudioPath: () => "/no/SystemAudioDump",
    windows,
    ...overrides,
  });
  service.setCallbacks({
    onTranscriptionComplete: (utterance) => utterances.push(utterance),
    onQuotaExceeded: () => undefined,
  });
  return service;
};

const updates = () =>
  windows
    .argsSentTo({ window: "listen", channel: "stt-update" })
    .map(([update]) => update);
const finals = () => updates().filter((update) => update.isFinal);
const partials = () => updates().filter((update) => update.isPartial);

beforeAll(async () => {
  relay = await startFakeRelay();
});

afterAll(async () => {
  await relay.stop();
});

beforeEach(() => {
  windows = createWindowsRecorder({ open: ["listen"] });
  utterances = [];
  relay.connections.length = 0;
});

afterEach(async () => {
  vi.useRealTimers();
  childProcesses.fake = null;
  await service.closeSessions();
  relay.connections.forEach((connection) => connection.terminate());
  await Promise.all(relay.connections.map((connection) => connection.closed));
});

describe("long partials", () => {
  test("a partial over the limit is sent as final utterances of at most 50 characters, and the rest stays partial", async () => {
    await build().initializeSttSessions({ language: "en" });
    const longText =
      "Lorem ipsum dolor sit amet, consectetur adipiscing elit. ".repeat(5);

    relay.partial({ stream: "me", text: longText });

    await vi.waitFor(() => expect(partials()).toHaveLength(1));
    expect(utterances.length).toBeGreaterThan(1);
    utterances.forEach(({ speaker, text }) => {
      expect(speaker).toBe("Me");
      expect(text.length).toBeLessThanOrEqual(50);
    });
    expect(finals().map((update) => update.text)).toEqual(
      utterances.map(({ text }) => text),
    );
    const [rest] = partials();
    expect(rest?.text?.length).toBeLessThanOrEqual(50);
    expect(
      [...utterances.map(({ text }) => text), rest?.text?.trim()].join(" "),
    ).toBe(longText.trim());
  });

  test("250 characters without a break become four finals of 50 and a partial of 50", async () => {
    await build().initializeSttSessions({ language: "en" });

    relay.partial({ stream: "them", text: "x".repeat(250) });

    await vi.waitFor(() => expect(partials()).toHaveLength(1));
    expect(utterances).toEqual(
      Array.from({ length: 4 }, () => ({
        speaker: "Them",
        text: "x".repeat(50),
      })),
    );
    expect(partials()[0]).toMatchObject({
      speaker: "Them",
      text: "x".repeat(50),
    });
  });

  test("with no limit (0) a long partial stays one partial", async () => {
    await build({ maxUtteranceChars: 0 }).initializeSttSessions({
      language: "en",
    });

    relay.partial({ stream: "me", text: "x".repeat(250) });

    await vi.waitFor(() => expect(partials()).toHaveLength(1));
    expect(utterances).toEqual([]);
  });
});

describe("short partials", () => {
  test("a partial under the limit stays partial until the turn ends, then is final once", async () => {
    await build().initializeSttSessions({ language: "en" });

    relay.partial({ stream: "me", text: "Short message stays partial" });
    await vi.waitFor(() => expect(partials()).toHaveLength(1));
    expect(utterances).toEqual([]);

    relay.endTurn({ stream: "me" });
    await vi.waitFor(() =>
      expect(utterances).toEqual([
        { speaker: "Me", text: "Short message stays partial" },
      ]),
    );
    expect(finals()).toEqual([
      expect.objectContaining({
        speaker: "Me",
        text: "Short message stays partial",
      }),
    ]);
  });

  test("a one-character partial is shown as partial and not handed on", async () => {
    await build().initializeSttSessions({ language: "en" });

    relay.partial({ stream: "them", text: "a" });

    await vi.waitFor(() =>
      expect(partials()).toEqual([
        expect.objectContaining({ speaker: "Them", text: "a" }),
      ]),
    );
    expect(utterances).toEqual([]);
  });

  test("with no turn end, the text is handed on after 3 seconds without being shown as final", async () => {
    await build().initializeSttSessions({ language: "en" });
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });

    relay.partial({ stream: "me", text: "We paused here" });
    await vi.waitFor(() => expect(partials()).toHaveLength(1));
    vi.advanceTimersByTime(3000);

    expect(utterances).toEqual([{ speaker: "Me", text: "We paused here" }]);
    expect(finals()).toEqual([]);
  });
});

describe("the Soniox connection", () => {
  test("a late close from the previous socket leaves the new session working", async () => {
    build();
    await service.initializeSttSessions({ language: "en" });
    const old = relay.latestOf("me");
    old.holdIncoming();

    await service.closeSessions();
    await service.initializeSttSessions({ language: "en" });
    const fresh = relay.latestOf("me");
    old.releaseIncoming();
    await old.closed;
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(service.isSessionActive()).toBe(true);
    await service.sendMicAudioContent({ data: "AAAA", mimeType: undefined });
    await vi.waitFor(() =>
      expect(fresh.received).toContainEqual({
        kind: "audio",
        bytes: Buffer.from("AAAA", "base64"),
      }),
    );
    expect(old.received.filter((message) => message.kind === "audio")).toEqual(
      [],
    );
  });

  test("a signed-out user gets no Soniox connection", async () => {
    build({
      leaseClient: createLeaseClient({
        apiBaseUrl: whisperApp.baseUrl,
        fetch: whisperApp.fetch,
        currentUser: () => ({ kind: "signedOut" }),
      }),
    });

    await expect(
      service.initializeSttSessions({ language: "en" }),
    ).rejects.toThrow("STT lease refused: missing or expired session");
    expect(relay.connections).toHaveLength(0);
    expect(service.isSessionActive()).toBe(false);
  });
});

describe("macOS system audio capture", () => {
  const realPlatform = process.platform;

  beforeEach(() => {
    Object.defineProperty(process, "platform", { value: "darwin" });
  });

  afterEach(() => {
    Object.defineProperty(process, "platform", { value: realPlatform });
  });

  test("a Stop during the cleanup of old SystemAudioDump processes starts no new capture", async () => {
    const pkill = new EventEmitter();
    const spawned: string[] = [];
    childProcesses.fake = (command) => {
      spawned.push(command);
      return command === "pkill"
        ? pkill
        : Object.assign(new EventEmitter(), {
            pid: 4242,
            stdout: new EventEmitter(),
            stderr: new EventEmitter(),
            kill: () => true,
          });
    };
    await build().initializeSttSessions({ language: "en" });

    const capture = service.startMacOSAudioCapture();
    await service.closeSessions();
    pkill.emit("close", 1);

    await expect(capture).resolves.toBe(false);
    expect(spawned).toEqual(["pkill"]);
  });
});
