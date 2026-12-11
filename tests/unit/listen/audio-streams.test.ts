import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { EventEmitter } from "node:events";
import {
  createAudioStreams,
  type AudioStreams,
  type TranscriptEvent,
} from "@/main/listen/stt/audio-streams";
import type { CurrentUser } from "@/main/auth/current-user";
import type { TranscriptionStop } from "@/shared/ipc-channels";
import { createLeaseClient } from "@/main/listen/stt/lease-client";
import { createSystemAudioDump } from "@/main/listen/stt/system-audio-dump";
import {
  productionSttTiming,
  type SttTiming,
} from "@/main/listen/stt/stt-timing";
import {
  createFakeWhisperApp,
  type FakeWhisperApp,
} from "@/tests/support/fake-whisper-app";
import {
  startFakeSoniox,
  type FakeSoniox,
  type SonioxConnection,
} from "@/tests/support/fake-soniox";
import { leaseIdOf } from "@/tests/support/whisper-app-answers";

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

const outOfCreditsRefusal = {
  status: 429,
  body: {
    ok: false,
    code: "STT_AUDIO_QUOTA_EXCEEDED",
    reason: "out_of_credits",
    message: "Out of Credits",
    resetAt: "2026-12-07T00:00:00.000Z",
  },
};

const oneSecondLease: SttTiming = {
  ...productionSttTiming,
  nextLeaseBeforeEndMs: 900,
  openBeforeSwitchMs: 100,
  switchWindowMs: 500,
  hardSwitchBeforeEndMs: 200,
  reconnectRetryMs: 50,
  reconnectWindowMs: 300,
  finishTimeoutMs: 1_000,
};

const twoSecondLeaseSwitchingLate: SttTiming = {
  ...oneSecondLease,
  nextLeaseBeforeEndMs: 1_900,
  switchWindowMs: 1_500,
  hardSwitchBeforeEndMs: 100,
};

let soniox: FakeSoniox;
let whisperApp: FakeWhisperApp;
let streams: AudioStreams;
let transcripts: TranscriptEvent[];
let quotaReports: TranscriptionStop[];
let systemAudio: string[];

const build = ({
  leaseSeconds = 300,
  timing = productionSttTiming,
  maxUtteranceChars = 50,
  currentUser = signedIn,
}: {
  leaseSeconds?: number;
  timing?: SttTiming;
  maxUtteranceChars?: number;
  currentUser?: CurrentUser;
} = {}): AudioStreams => {
  whisperApp = createFakeWhisperApp({ leaseSeconds });
  streams = createAudioStreams({
    leaseClient: createLeaseClient({
      apiBaseUrl: whisperApp.baseUrl,
      fetch: whisperApp.fetch,
      currentUser: () => currentUser,
    }),
    sonioxUrl: soniox.url,
    timing,
    maxUtteranceChars,
    systemAudio: createSystemAudioDump({ path: () => "/no/SystemAudioDump" }),
    events: {
      onTranscript: (event) => transcripts.push(event),
      onSystemAudio: (data) => systemAudio.push(data),
      onQuotaExceeded: (reason) => quotaReports.push(reason),
    },
  });
  return streams;
};

const finals = () =>
  transcripts.flatMap((event) => (event.kind === "final" ? [event] : []));
const partials = () =>
  transcripts.flatMap((event) => (event.kind === "partial" ? [event] : []));
const finalTexts = () => finals().map(({ text }) => text);

const audioOf = (connection: SonioxConnection) =>
  connection.received.flatMap((message) =>
    message.kind === "audio" ? [message.bytes.toString("base64")] : [],
  );

const leaseRequests = () =>
  whisperApp.requests.filter((request) => request === "POST /api/stt/lease");
const leaseEnds = () =>
  whisperApp.requests.filter((request) => request.endsWith("/end"));

const said = ({
  connection,
  text,
}: {
  connection: SonioxConnection;
  text: string;
}) => connection.send({ tokens: [{ text, is_final: false }] });

const endTurn = (connection: SonioxConnection) =>
  connection.send({ tokens: [{ text: "<end>", is_final: true }] });

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const untilTrueWithoutMovingFakeTimers = async (done: () => boolean) => {
  for (let tries = 0; !done(); tries++) {
    if (tries > 10_000) throw new Error("condition never became true");
    await new Promise((resolve) => setImmediate(resolve));
  }
};

beforeEach(async () => {
  soniox = await startFakeSoniox();
  transcripts = [];
  quotaReports = [];
  systemAudio = [];
});

afterEach(async () => {
  vi.useRealTimers();
  childProcesses.fake = null;
  await streams.stop();
  await soniox.stop();
});

describe("start", () => {
  test("opens one Soniox stream per audio stream with the lease's keys", async () => {
    expect(await build().start()).toEqual({ kind: "started" });

    expect(soniox.connections.map(({ stream }) => stream)).toEqual([
      "me",
      "them",
    ]);
    expect(streams.isListening()).toBe(true);
  });

  test("a signed-out user gets signedOut and no Soniox connection", async () => {
    build({ currentUser: { kind: "signedOut" } });

    expect(await streams.start()).toEqual({ kind: "signedOut" });
    expect(soniox.connections).toHaveLength(0);
    expect(streams.isListening()).toBe(false);
  });

  test("a lease refused for Credits is answered, not reported through onQuotaExceeded", async () => {
    build();
    whisperApp.refuseLeasesWith(outOfCreditsRefusal);

    expect(await streams.start()).toEqual({
      kind: "quotaExceeded",
      reason: "out_of_credits",
    });
    expect(quotaReports).toEqual([]);
    expect(soniox.connections).toHaveLength(0);
  });

  test("a lease refused with no reason is read as today's limit", async () => {
    build();
    whisperApp.refuseLeasesWith({
      status: 429,
      body: { ok: false, code: "STT_AUDIO_QUOTA_EXCEEDED", message: "Limit" },
    });

    expect(await streams.start()).toEqual({
      kind: "quotaExceeded",
      reason: "daily_limit",
    });
    expect(soniox.connections).toHaveLength(0);
  });

  test("a stop while the lease is asked for ends the start as cancelled, with no session", async () => {
    build();

    const starting = streams.start();
    await streams.stop();

    expect(await starting).toEqual({ kind: "cancelled" });
    expect(streams.isListening()).toBe(false);
  });

  test("sending audio with no session throws the stream's own message", () => {
    build();

    expect(() => streams.sendAudio({ stream: "me", data: "AAAA" })).toThrow(
      "User STT session not active",
    );
    expect(() => streams.sendAudio({ stream: "them", data: "AAAA" })).toThrow(
      "Them STT session not active",
    );
  });
});

describe("long partials", () => {
  test("a partial over the limit is sent as shown finals of at most 50 characters, and the rest stays partial", async () => {
    await build().start();
    const longText =
      "Lorem ipsum dolor sit amet, consectetur adipiscing elit. ".repeat(5);

    soniox.partial({ stream: "me", text: longText });

    await vi.waitFor(() => expect(partials()).toHaveLength(1));
    expect(finals().length).toBeGreaterThan(1);
    finals().forEach((event) => {
      expect(event).toMatchObject({ stream: "me", shown: true });
      expect(event.text.length).toBeLessThanOrEqual(50);
    });
    const [rest] = partials();
    expect(rest?.text.length).toBeLessThanOrEqual(50);
    expect([...finalTexts(), rest?.text.trim()].join(" ")).toBe(
      longText.trim(),
    );
  });

  test("250 characters without a break become four finals of 50 and a partial of 50", async () => {
    await build().start();

    soniox.partial({ stream: "them", text: "x".repeat(250) });

    await vi.waitFor(() => expect(partials()).toHaveLength(1));
    expect(finals()).toEqual(
      Array.from({ length: 4 }, () => ({
        kind: "final",
        stream: "them",
        text: "x".repeat(50),
        shown: true,
        cause: "split",
      })),
    );
    expect(partials()[0]).toMatchObject({
      stream: "them",
      text: "x".repeat(50),
    });
  });

  test("with no limit (0) a long partial stays one partial", async () => {
    await build({ maxUtteranceChars: 0 }).start();

    soniox.partial({ stream: "me", text: "x".repeat(250) });

    await vi.waitFor(() => expect(partials()).toHaveLength(1));
    expect(finals()).toEqual([]);
  });
});

describe("short partials", () => {
  test("a partial under the limit stays partial until the turn ends, then is a shown final once", async () => {
    await build().start();

    soniox.partial({ stream: "me", text: "Short message stays partial" });
    await vi.waitFor(() => expect(partials()).toHaveLength(1));
    expect(finals()).toEqual([]);

    soniox.endTurn({ stream: "me" });
    await vi.waitFor(() =>
      expect(finals()).toEqual([
        {
          kind: "final",
          stream: "me",
          text: "Short message stays partial",
          shown: true,
          cause: "endpoint",
        },
      ]),
    );
  });

  test("with no turn end, the text is a final that is not shown after utteranceFlushAfterMs", async () => {
    await build().start();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });

    soniox.partial({ stream: "me", text: "We paused here" });
    await untilTrueWithoutMovingFakeTimers(() => partials().length === 1);
    vi.advanceTimersByTime(productionSttTiming.utteranceFlushAfterMs - 1);
    expect(finals()).toEqual([]);
    vi.advanceTimersByTime(1);

    expect(finals()).toEqual([
      {
        kind: "final",
        stream: "me",
        text: "We paused here",
        shown: false,
        cause: "silence",
      },
    ]);
  });

  test("stop flushes the words not yet final as shown", async () => {
    await build().start();
    soniox.partial({ stream: "them", text: "Last words before stop" });
    await vi.waitFor(() => expect(partials()).toHaveLength(1));

    await streams.stop();

    expect(finals()).toEqual([
      {
        kind: "final",
        stream: "them",
        text: "Last words before stop",
        shown: true,
        cause: "flush",
      },
    ]);
    expect(leaseEnds()).toEqual([`POST /api/stt/lease/${leaseIdOf(1)}/end`]);
  });
});

describe("the Soniox connection", () => {
  test("a late close from the previous socket leaves the new session working", async () => {
    build();
    await streams.start();
    const old = soniox.latestOf("me");
    old.holdIncoming();

    await streams.stop();
    await streams.start();
    const fresh = soniox.latestOf("me");
    old.releaseIncoming();
    await old.closed;
    await sleep(50);

    expect(streams.isListening()).toBe(true);
    streams.sendAudio({ stream: "me", data: "AAAA" });
    await vi.waitFor(() => expect(audioOf(fresh)).toEqual(["AAAA"]));
    expect(audioOf(old)).toEqual([]);
  });
});

describe("stop and restart", () => {
  test("stop ends the lease with each stream's open seconds, rounded up", async () => {
    await build().start();
    await sleep(20);

    await streams.stop();

    const ends = whisperApp.received.filter(({ path }) =>
      path.endsWith("/end"),
    );
    expect(ends.map(({ path, body }) => ({ path, body }))).toEqual([
      {
        path: `/api/stt/lease/${leaseIdOf(1)}/end`,
        body: { seconds: { me: 1, them: 1 } },
      },
    ]);
    expect(streams.isListening()).toBe(false);
  });

  test("a start while listening ends the old lease and listens on a new one", async () => {
    await build().start();
    soniox.partial({ stream: "me", text: "Words before the restart" });
    await vi.waitFor(() => expect(partials()).toHaveLength(1));

    expect(await streams.start()).toEqual({ kind: "started" });

    expect(finalTexts()).toEqual(["Words before the restart"]);
    expect(leaseEnds()).toEqual([`POST /api/stt/lease/${leaseIdOf(1)}/end`]);
    expect(leaseRequests()).toHaveLength(2);
    streams.sendAudio({ stream: "me", data: "AAAA" });
    await vi.waitFor(() =>
      expect(audioOf(soniox.latestOf("me"))).toEqual(["AAAA"]),
    );
    expect(soniox.connections).toHaveLength(4);
  });
});

describe("a stream that ends on its own", () => {
  test("Soniox refusing a stream mid-call ends listening and the lease, with no quota report", async () => {
    await build().start();
    await sleep(20);

    const them = soniox.latestOf("them");
    them.send({
      error_code: 401,
      error_type: "unauthenticated",
      error_message: "Invalid key",
    });
    them.close({ code: 1000, reason: "refused" });

    await vi.waitFor(() => expect(streams.isListening()).toBe(false));
    await vi.waitFor(() =>
      expect(leaseEnds()).toEqual([`POST /api/stt/lease/${leaseIdOf(1)}/end`]),
    );
    expect(quotaReports).toEqual([]);
    expect(() => streams.sendAudio({ stream: "me", data: "AAAA" })).toThrow(
      "User STT session not active",
    );
  });

  test("a lease that runs out with no next lease ready restarts both streams on a new one", async () => {
    await build().start();
    soniox.partial({ stream: "me", text: "Words before the lease ran out" });
    await vi.waitFor(() => expect(partials()).toHaveLength(1));

    soniox.expireLease({ stream: "me" });

    await vi.waitFor(() => expect(soniox.connections).toHaveLength(4));
    await vi.waitFor(() => expect(streams.isListening()).toBe(true));
    expect(finalTexts()).toEqual(["Words before the lease ran out"]);
    expect(leaseRequests()).toHaveLength(2);
    expect(leaseEnds()).toEqual([]);
    expect(quotaReports).toEqual([]);
    streams.sendAudio({ stream: "me", data: "AAAA" });
    await vi.waitFor(() =>
      expect(audioOf(soniox.latestOf("me"))).toEqual(["AAAA"]),
    );
  });

  test("a renewal refused for Credits stops listening and reports the reason", async () => {
    await build().start();
    whisperApp.refuseLeasesWith(outOfCreditsRefusal);

    soniox.expireLease({ stream: "me" });

    await vi.waitFor(() => expect(quotaReports).toEqual(["out_of_credits"]));
    expect(streams.isListening()).toBe(false);
    expect(soniox.connections).toHaveLength(2);
  });
});

describe("lease switch", () => {
  test("at the first endpoint in the switch window, both streams move to the next lease and the old one is ended", async () => {
    await build({
      leaseSeconds: 2,
      timing: twoSecondLeaseSwitchingLate,
    }).start();
    const [oldMe, oldThem] = soniox.connections;
    await vi.waitFor(() => expect(soniox.connections).toHaveLength(4));
    await sleep(200);

    said({ connection: oldMe!, text: "Before the switch" });
    endTurn(oldMe!);

    await vi.waitFor(() =>
      expect(leaseEnds()).toEqual([`POST /api/stt/lease/${leaseIdOf(1)}/end`]),
    );
    expect(oldMe!.received.at(-1)).toEqual({ kind: "end" });
    expect(oldThem!.received.at(-1)).toEqual({ kind: "end" });
    expect(finalTexts()).toEqual(["Before the switch"]);
    streams.sendAudio({ stream: "me", data: "AAAA" });
    const newMe = soniox.connections[2]!;
    await vi.waitFor(() => expect(audioOf(newMe)).toEqual(["AAAA"]));
    expect(audioOf(oldMe!)).toEqual([]);
  });

  test("with no endpoint, both streams move hard before the lease ends", async () => {
    await build({ leaseSeconds: 1, timing: oneSecondLease }).start();
    const [oldMe] = soniox.connections;

    await vi.waitFor(
      () =>
        expect(leaseEnds()).toEqual([
          `POST /api/stt/lease/${leaseIdOf(1)}/end`,
        ]),
      { timeout: 2_000 },
    );

    expect(oldMe!.received.at(-1)).toEqual({ kind: "end" });
    expect(streams.isListening()).toBe(true);
    streams.sendAudio({ stream: "me", data: "AAAA" });
    const newMe = soniox.connections[2]!;
    await vi.waitFor(() => expect(audioOf(newMe)).toEqual(["AAAA"]));
  });

  test("the new lease's words wait until the old stream's last words are out", async () => {
    await build({
      leaseSeconds: 2,
      timing: twoSecondLeaseSwitchingLate,
    }).start();
    const [oldMe] = soniox.connections;
    await vi.waitFor(() => expect(soniox.connections).toHaveLength(4));
    const newMe = soniox.connections[2]!;
    oldMe!.holdIncoming();
    await sleep(200);

    said({ connection: oldMe!, text: "First words" });
    endTurn(oldMe!);
    await vi.waitFor(() => expect(finalTexts()).toEqual(["First words"]));
    said({ connection: oldMe!, text: "Old late words" });
    said({ connection: newMe, text: "New words" });
    endTurn(newMe);
    await sleep(100);
    expect(finalTexts()).toEqual(["First words"]);

    oldMe!.releaseIncoming();

    await vi.waitFor(() =>
      expect(finalTexts()).toEqual([
        "First words",
        "Old late words",
        "New words",
      ]),
    );
  });

  test("a next lease refused for Credits lets the current one run out, then reports it", async () => {
    await build({ leaseSeconds: 1, timing: oneSecondLease }).start();
    whisperApp.refuseLeasesWith(outOfCreditsRefusal);
    await vi.waitFor(() => expect(leaseRequests()).toHaveLength(2));
    await sleep(50);

    soniox.expireLease({ stream: "me" });

    await vi.waitFor(() => expect(quotaReports).toEqual(["out_of_credits"]));
    expect(streams.isListening()).toBe(false);
    expect(soniox.connections).toHaveLength(2);
  });
});

describe("reconnect", () => {
  test("after a drop, a stream reconnects and resends the audio Soniox did not get", async () => {
    await build({ timing: oneSecondLease }).start();
    soniox.offerReconnect({ stream: "me" });
    const dropped = soniox.latestOf("me");
    await sleep(50);
    streams.sendAudio({ stream: "me", data: "AAAA" });
    await vi.waitFor(() => expect(audioOf(dropped)).toEqual(["AAAA"]));
    dropped.loseEverythingSentFromNowOn();
    streams.sendAudio({ stream: "me", data: "BBBB" });
    await sleep(20);

    dropped.terminate();

    await vi.waitFor(() => expect(soniox.latestOf("me")).not.toBe(dropped));
    const resumed = soniox.latestOf("me");
    await vi.waitFor(() => expect(audioOf(resumed)).toEqual(["BBBB"]));
    expect(resumed.received[0]).toMatchObject({ kind: "reconnect" });
    expect(resumed.received.some(({ kind }) => kind === "config")).toBe(false);
    streams.sendAudio({ stream: "me", data: "CCCC" });
    await vi.waitFor(() => expect(audioOf(resumed)).toEqual(["BBBB", "CCCC"]));
    expect(leaseRequests()).toHaveLength(1);
    expect(streams.isListening()).toBe(true);
  });

  test("when Soniox refuses the reconnect for the whole window, both streams restart on a new lease and the old one is ended", async () => {
    await build({ timing: oneSecondLease }).start();
    soniox.offerReconnect({ stream: "me" });
    soniox.refuseReconnects();
    await sleep(50);

    soniox.latestOf("me").terminate();

    await vi.waitFor(() => expect(leaseRequests()).toHaveLength(2), {
      timeout: 2_000,
    });
    await vi.waitFor(() => expect(streams.isListening()).toBe(true));
    expect(leaseEnds()).toEqual([`POST /api/stt/lease/${leaseIdOf(1)}/end`]);
    streams.sendAudio({ stream: "me", data: "AAAA" });
    await vi.waitFor(() =>
      expect(audioOf(soniox.latestOf("me"))).toEqual(["AAAA"]),
    );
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

  const fakeSystemAudioDump = () => {
    const pkill = new EventEmitter();
    const dump = Object.assign(new EventEmitter(), {
      pid: 4242,
      stdout: new EventEmitter(),
      stderr: new EventEmitter(),
      kill: () => true,
    });
    const spawned: string[] = [];
    childProcesses.fake = (command) => {
      spawned.push(command);
      return command === "pkill" ? pkill : dump;
    };
    return { pkill, dump, spawned };
  };

  test("a Stop during the cleanup of old SystemAudioDump processes starts no new capture", async () => {
    const { pkill, spawned } = fakeSystemAudioDump();
    await build().start();

    const capture = streams.startSystemAudio();
    await streams.stop();
    pkill.emit("close", 1);

    await expect(capture).resolves.toBe(false);
    expect(spawned).toEqual(["pkill"]);
  });

  test("the old SystemAudioDump closing late does not let Stop miss the new one", async () => {
    const killed: number[] = [];
    const dumps: EventEmitter[] = [];
    childProcesses.fake = (command) => {
      if (command === "pkill") {
        const pkill = new EventEmitter();
        setImmediate(() => pkill.emit("close", 1));
        return pkill;
      }
      const pid = 5000 + dumps.length;
      const dump = Object.assign(new EventEmitter(), {
        pid,
        stdout: new EventEmitter(),
        stderr: new EventEmitter(),
        kill: () => killed.push(pid) > 0,
      });
      dumps.push(dump);
      return dump;
    };
    await build().start();
    expect(await streams.startSystemAudio()).toBe(true);
    expect(await streams.startSystemAudio()).toBe(true);

    dumps[0]?.emit("close", 0);
    streams.stopSystemAudio();

    expect(killed).toEqual([5001]);
  });

  test("system audio is sent as 100 ms mono chunks to the them stream and to onSystemAudio", async () => {
    const { pkill, dump } = fakeSystemAudioDump();
    await build().start();

    const capture = streams.startSystemAudio();
    pkill.emit("close", 1);
    expect(await capture).toBe(true);
    const stereo = Buffer.alloc(6_400);
    for (let i = 0; i < 1_600; i++) stereo.writeInt16LE(i, i * 4);
    dump.stdout.emit("data", stereo);

    const mono = Buffer.alloc(3_200);
    for (let i = 0; i < 1_600; i++) mono.writeInt16LE(i, i * 2);
    expect(systemAudio).toEqual([mono.toString("base64")]);
    await vi.waitFor(() =>
      expect(audioOf(soniox.latestOf("them"))).toEqual([
        mono.toString("base64"),
      ]),
    );
  });
});
