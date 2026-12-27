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
  test("a partial over the limit is sent as finals of at most 50 characters, and the rest stays partial", async () => {
    await build().start();
    const longText =
      "Lorem ipsum dolor sit amet, consectetur adipiscing elit. ".repeat(5);

    soniox.partial({ stream: "me", text: longText });

    await vi.waitFor(() => expect(partials()).toHaveLength(1));
    expect(finals().length).toBeGreaterThan(1);
    finals().forEach((event) => {
      expect(event).toMatchObject({ stream: "me" });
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
  test("a partial under the limit stays partial until the turn ends, then is a final once", async () => {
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
          cause: "endpoint",
        },
      ]),
    );
  });

  test("with no turn end, the text is a final after utteranceFlushAfterMs", async () => {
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
        cause: "silence",
      },
    ]);
  });

  test("stop flushes the words not yet final", async () => {
    await build().start();
    soniox.partial({ stream: "them", text: "Last words before stop" });
    await vi.waitFor(() => expect(partials()).toHaveLength(1));

    await streams.stop();

    expect(finals()).toEqual([
      {
        kind: "final",
        stream: "them",
        text: "Last words before stop",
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
  const refuse = (connection: SonioxConnection) => {
    connection.send({
      error_code: 503,
      error_type: "service_unavailable",
      error_message: "Cannot continue request. Please restart the request.",
    });
    connection.close({ code: 1000, reason: "refused" });
  };

  test("when Soniox refuses a stream mid-call, both streams come back on a new lease and the old one is ended", async () => {
    await build({ timing: oneSecondLease }).start();
    await sleep(100);

    refuse(soniox.latestOf("them"));

    await vi.waitFor(() => expect(soniox.connections).toHaveLength(4));
    await vi.waitFor(() => expect(streams.isListening()).toBe(true));
    await vi.waitFor(() =>
      expect(leaseEnds()).toEqual([`POST /api/stt/lease/${leaseIdOf(1)}/end`]),
    );
    expect(quotaReports).toEqual([]);
    streams.sendAudio({ stream: "me", data: "AAAA" });
    await vi.waitFor(() =>
      expect(audioOf(soniox.latestOf("me"))).toEqual(["AAAA"]),
    );
  });

  test("when Soniox refuses a stream as soon as it opens, the next lease waits for reconnectRetryMs", async () => {
    await build({
      timing: { ...oneSecondLease, reconnectRetryMs: 400 },
    }).start();

    refuse(soniox.latestOf("me"));

    await vi.waitFor(() => expect(streams.isListening()).toBe(false));
    expect(streams.isActive()).toBe(true);
    await sleep(200);
    expect(leaseRequests()).toHaveLength(1);
    await vi.waitFor(() => expect(leaseRequests()).toHaveLength(2));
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

describe("pause", () => {
  test("a paused session lets its lease run out and takes no other until it resumes", async () => {
    await build({ leaseSeconds: 1, timing: oneSecondLease }).start();
    streams.pause();

    await sleep(300);
    soniox.expireLease({ stream: "me" });
    await vi.waitFor(() => expect(streams.isActive()).toBe(false));
    expect(leaseRequests()).toHaveLength(1);

    streams.resume();
    expect(streams.isActive()).toBe(true);
    await vi.waitFor(() => expect(streams.isListening()).toBe(true));
    expect(leaseRequests()).toHaveLength(2);
    streams.sendAudio({ stream: "me", data: "AAAA" });
    await vi.waitFor(() =>
      expect(audioOf(soniox.latestOf("me"))).toEqual(["AAAA"]),
    );
  });

  test("a session resumed near the end of its lease still moves to the next one", async () => {
    await build({ leaseSeconds: 1, timing: oneSecondLease }).start();
    streams.pause();
    await sleep(300);
    expect(leaseRequests()).toHaveLength(1);

    streams.resume();

    await vi.waitFor(() =>
      expect(leaseEnds()).toEqual([`POST /api/stt/lease/${leaseIdOf(1)}/end`]),
    );
    expect(streams.isListening()).toBe(true);
  });

  test("a resume refused for Credits reports the reason", async () => {
    await build({ leaseSeconds: 1, timing: oneSecondLease }).start();
    streams.pause();
    soniox.expireLease({ stream: "me" });
    await vi.waitFor(() => expect(streams.isActive()).toBe(false));
    whisperApp.refuseLeasesWith(outOfCreditsRefusal);

    streams.resume();

    await vi.waitFor(() => expect(quotaReports).toEqual(["out_of_credits"]));
    expect(streams.isActive()).toBe(false);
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

  test("a drop longer than utteranceFlushAfterMs in the middle of a sentence hands on each word once", async () => {
    await build({
      timing: { ...productionSttTiming, utteranceFlushAfterMs: 100 },
    }).start();
    soniox.offerReconnect({ stream: "them" });
    const dropped = soniox.latestOf("them");
    dropped.send({
      tokens: [{ text: "The budget for next year is", is_final: true }],
    });
    await vi.waitFor(() => expect(finals()).toHaveLength(1));

    dropped.terminate();
    await vi.waitFor(() => expect(soniox.latestOf("them")).not.toBe(dropped), {
      timeout: 3_000,
    });
    soniox.latestOf("them").send({
      tokens: [
        { text: " two million euros.", is_final: true },
        { text: "<end>", is_final: true },
      ],
    });

    await vi.waitFor(() =>
      expect(finals().map(({ text }) => text)).toEqual([
        "The budget for next year is",
        "two million euros.",
      ]),
    );
  });

  test("a word half heard when the connection drops is saved once, as Soniox finishes it", async () => {
    await build({
      timing: {
        ...productionSttTiming,
        utteranceFlushAfterMs: 300,
        reconnectRetryMs: 200,
      },
    }).start();
    soniox.offerReconnect({ stream: "them" });
    const dropped = soniox.latestOf("them");
    said({ connection: dropped, text: "Our offer is one hun" });
    await vi.waitFor(() => expect(partials()).toHaveLength(1));

    soniox.refuseConnections();
    dropped.terminate();
    await sleep(700);
    soniox.acceptConnections();
    await vi.waitFor(() => expect(soniox.latestOf("them")).not.toBe(dropped), {
      timeout: 3_000,
    });
    soniox.latestOf("them").send({
      tokens: [
        { text: "Our offer is one hundred euros.", is_final: true },
        { text: "<end>", is_final: true },
      ],
    });

    await vi.waitFor(() =>
      expect(finalTexts()).toEqual(["Our offer is one hundred euros."]),
    );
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

  test("when the drop outlasts the reconnect window, it keeps asking until WhisperAPP grants a lease again, and audio meanwhile is dropped quietly", async () => {
    await build({ timing: oneSecondLease }).start();
    soniox.refuseConnections();
    whisperApp.refuseLeasesWith({ status: 503, body: {} });

    soniox.latestOf("me").terminate();
    await vi.waitFor(() => expect(leaseRequests().length).toBeGreaterThan(3), {
      timeout: 2_000,
    });
    expect(streams.isListening()).toBe(false);
    expect(() =>
      streams.sendAudio({ stream: "me", data: "AAAA" }),
    ).not.toThrow();

    soniox.acceptConnections();
    whisperApp.grantLeases();
    await vi.waitFor(() => expect(streams.isListening()).toBe(true));
    streams.sendAudio({ stream: "me", data: "BBBB" });
    await vi.waitFor(() =>
      expect(audioOf(soniox.latestOf("me"))).toEqual(["BBBB"]),
    );
  });

  test("when Soniox cannot be reached with the new lease either, that lease is ended and the next one is tried", async () => {
    await build({ timing: oneSecondLease }).start();
    soniox.refuseConnections();

    soniox.latestOf("me").terminate();
    await vi.waitFor(() => expect(leaseRequests().length).toBeGreaterThan(2), {
      timeout: 2_000,
    });
    soniox.acceptConnections();

    await vi.waitFor(() => expect(streams.isListening()).toBe(true));
    await vi.waitFor(() =>
      expect(leaseEnds()).toHaveLength(leaseRequests().length - 1),
    );
  });

  test("a stop while it is still trying ends the retries", async () => {
    await build({ timing: oneSecondLease }).start();
    soniox.refuseConnections();
    whisperApp.refuseLeasesWith({ status: 503, body: {} });
    soniox.latestOf("me").terminate();
    await vi.waitFor(() => expect(leaseRequests().length).toBeGreaterThan(2), {
      timeout: 2_000,
    });

    await streams.stop();
    const asked = leaseRequests().length;
    await sleep(200);

    expect(leaseRequests()).toHaveLength(asked);
    expect(() => streams.sendAudio({ stream: "me", data: "AAAA" })).toThrow();
  });
});

describe("a socket that goes silent", () => {
  const timing: SttTiming = {
    ...productionSttTiming,
    pingIntervalMs: 30,
    silentAfterMs: 120,
    reconnectRetryMs: 60,
    reconnectWindowMs: 300,
    handshakeTimeoutMs: 1_000,
    finishTimeoutMs: 1_000,
  };

  const listening = async (changes: Partial<SttTiming> = {}) => {
    await build({ timing: { ...timing, ...changes } }).start();
    soniox.offerReconnect({ stream: "me" });
    const me = soniox.latestOf("me");
    await vi.waitFor(() => expect(me.pings).toBeGreaterThan(1));
    return me;
  };

  const speak = (data: string) => streams.sendAudio({ stream: "me", data });

  const replacement = async (old: SonioxConnection) => {
    await vi.waitFor(() => expect(soniox.latestOf("me")).not.toBe(old));
    return soniox.latestOf("me");
  };

  test("is replaced beside, on the same lease, and the audio sent into it is resent", async () => {
    const old = await listening();
    speak("AAAA");
    await vi.waitFor(() => expect(audioOf(old)).toEqual(["AAAA"]));
    old.goSilent();
    speak("BBBB");

    const fresh = await replacement(old);

    await vi.waitFor(() => expect(audioOf(fresh)).toEqual(["BBBB"]));
    speak("CCCC");
    await vi.waitFor(() => expect(audioOf(fresh)).toEqual(["BBBB", "CCCC"]));
    said({ connection: fresh, text: "Still here" });
    await vi.waitFor(() =>
      expect(partials().map(({ text }) => text)).toEqual(["Still here"]),
    );
    expect(leaseRequests()).toHaveLength(1);
    expect(soniox.connections).toHaveLength(3);
  });

  test("a drop after a quiet stretch loses none of the audio that never arrived", async () => {
    const old = await listening();
    await sleep(timing.pingIntervalMs * 5);
    old.loseEverythingSentFromNowOn();
    speak("AAAA");
    speak("BBBB");
    old.terminate();

    const fresh = await replacement(old);

    await vi.waitFor(() => expect(audioOf(fresh)).toEqual(["AAAA", "BBBB"]));
  });

  test("the replacement is watched too", async () => {
    const old = await listening();
    old.goSilent();
    const second = await replacement(old);
    await vi.waitFor(() => expect(second.pings).toBeGreaterThan(1));
    second.goSilent();
    speak("AAAA");

    const third = await replacement(second);

    await vi.waitFor(() => expect(audioOf(third)).toEqual(["AAAA"]));
  });

  test("both streams going silent together are both replaced on the same lease", async () => {
    const me = await listening();
    soniox.offerReconnect({ stream: "them" });
    const them = soniox.latestOf("them");
    await vi.waitFor(() => expect(them.pings).toBeGreaterThan(1));
    me.goSilent();
    them.goSilent();
    speak("AAAA");
    streams.sendAudio({ stream: "them", data: "BBBB" });

    await vi.waitFor(() => {
      expect(audioOf(soniox.latestOf("me"))).toEqual(["AAAA"]);
      expect(audioOf(soniox.latestOf("them"))).toEqual(["BBBB"]);
    });
    expect(soniox.connections).toHaveLength(4);
    expect(leaseRequests()).toHaveLength(1);
  });

  test("is not replaced when the server never answered a ping", async () => {
    soniox.neverAnswerPings();
    const me = await listening();
    await sleep(400);

    speak("AAAA");

    await vi.waitFor(() => expect(audioOf(me)).toEqual(["AAAA"]));
    expect(soniox.connections).toHaveLength(2);
  });

  test("is not replaced while Soniox answers pings and nobody speaks", async () => {
    await listening();
    await sleep(400);

    expect(soniox.connections).toHaveLength(2);
  });

  test("outliving the reconnect window with no way to reconnect, it is kept, and carries on with nothing lost when it answers again", async () => {
    const me = await listening();
    soniox.refuseConnections();
    me.goSilent();
    speak("AAAA");
    await sleep(timing.reconnectWindowMs * 3);
    expect(streams.isListening()).toBe(true);
    speak("BBBB");

    me.answerAgain();

    await vi.waitFor(() => expect(audioOf(me)).toEqual(["AAAA", "BBBB"]));
    soniox.acceptConnections();
    await sleep(timing.silentAfterMs * 2);
    speak("CCCC");
    await vi.waitFor(() =>
      expect(audioOf(me)).toEqual(["AAAA", "BBBB", "CCCC"]),
    );
    expect(soniox.connections).toHaveLength(2);
    expect(leaseRequests()).toHaveLength(1);
  });

  test("answering again while the replacement is still connecting, it keeps the stream and the replacement is dropped", async () => {
    const me = await listening();
    soniox.holdConnections();
    me.goSilent();
    speak("AAAA");
    await vi.waitFor(() => expect(soniox.heldConnections()).toBe(1));

    me.answerAgain();
    await vi.waitFor(() => expect(audioOf(me)).toEqual(["AAAA"]));
    soniox.releaseConnections();
    await sleep(timing.silentAfterMs * 2);
    speak("BBBB");

    await vi.waitFor(() => expect(audioOf(me)).toEqual(["AAAA", "BBBB"]));
    expect(
      soniox.connections.flatMap(({ received }) =>
        received.filter(({ kind }) => kind === "reconnect"),
      ),
    ).toEqual([]);
  });

  test("answering again after Soniox moved the stream, it does not end listening or repeat words", async () => {
    const old = await listening();
    old.send({ seq: 1, tokens: [{ text: "One", is_final: true }] });
    await vi.waitFor(() => expect(partials()).toHaveLength(1));
    soniox.holdReconnectAnswers();
    old.goSilent();
    old.send({ seq: 2, tokens: [{ text: " two", is_final: true }] });
    speak("AAAA");
    const fresh = await replacement(old);
    await vi.waitFor(() => expect(fresh.received).toHaveLength(1));

    old.answerAgain();
    await old.closed;
    await sleep(30);
    soniox.releaseReconnectAnswers();

    await vi.waitFor(() => expect(audioOf(fresh)).toEqual(["AAAA"]));
    fresh.send({ seq: 2, tokens: [{ text: " two", is_final: true }] });
    fresh.send({ seq: 3, tokens: [{ text: " three", is_final: true }] });
    await vi.waitFor(() =>
      expect(partials().at(-1)?.text).toBe("One two three"),
    );
    expect(soniox.connections).toHaveLength(3);
    expect(leaseRequests()).toHaveLength(1);
  });

  test("a silent socket that closes reconnects at once, as after any drop", async () => {
    const old = await listening({ reconnectRetryMs: 5_000 });
    soniox.refuseConnections();
    old.goSilent();
    speak("AAAA");
    await sleep(300);
    soniox.acceptConnections();

    old.terminate();
    old.answerAgain();

    const fresh = await replacement(old);
    await vi.waitFor(() => expect(audioOf(fresh)).toEqual(["AAAA"]));
  });

  test("when Soniox no longer has the stream, both streams restart on a new lease", async () => {
    const old = await listening();
    soniox.forgetStreams();
    old.goSilent();

    await vi.waitFor(() => expect(leaseRequests()).toHaveLength(2));
    await vi.waitFor(() => expect(streams.isListening()).toBe(true));

    speak("AAAA");
    await vi.waitFor(() =>
      expect(audioOf(soniox.latestOf("me"))).toEqual(["AAAA"]),
    );
    expect(leaseEnds()).toEqual([`POST /api/stt/lease/${leaseIdOf(1)}/end`]);
  });

  test("a stream Soniox timed out during the silence restarts on a new lease instead of ending listening", async () => {
    const me = await listening();

    me.send({
      error_code: 408,
      error_type: "request_timeout",
      error_message: "Request timeout.",
    });
    me.close({ code: 1000, reason: "timeout" });

    await vi.waitFor(() => expect(leaseRequests()).toHaveLength(2));
    await vi.waitFor(() => expect(streams.isListening()).toBe(true));
  });

  test("a stop while the replacement is on its way still gets the last words", async () => {
    const old = await listening();
    soniox.holdReconnectAnswers();
    old.goSilent();
    speak("AAAA");
    const fresh = await replacement(old);
    await vi.waitFor(() => expect(fresh.received).toHaveLength(1));

    const stopping = streams.stop();
    soniox.releaseReconnectAnswers();
    await stopping;

    expect(audioOf(fresh)).toEqual(["AAAA"]);
    expect(fresh.received.at(-1)).toEqual({ kind: "end" });
    expect(leaseEnds()).toHaveLength(1);
  });

  test("a stop before the silence is noticed still gets the last words", async () => {
    const old = await listening();
    old.goSilent();
    speak("AAAA");

    await streams.stop();

    const fresh = soniox.latestOf("me");
    expect(fresh).not.toBe(old);
    expect(audioOf(fresh)).toEqual(["AAAA"]);
    expect(fresh.received.at(-1)).toEqual({ kind: "end" });
  });

  test("a stop closes the silent socket and its replacement, and opens nothing after", async () => {
    const old = await listening({ finishTimeoutMs: 100 });
    soniox.holdReconnectAnswers();
    old.goSilent();
    const fresh = await replacement(old);

    await streams.stop();
    old.answerAgain();

    await Promise.all([old.closed, fresh.closed]);
    const pings = soniox.connections.map((connection) => connection.pings);
    await sleep(400);
    expect(soniox.connections).toHaveLength(3);
    expect(soniox.connections.map((connection) => connection.pings)).toEqual(
      pings,
    );
    expect(leaseEnds()).toHaveLength(1);
  });

  test("a lease that expires while the replacement is on its way restarts once, with every old socket closed", async () => {
    const old = await listening();
    soniox.holdReconnectAnswers();
    old.goSilent();
    const fresh = await replacement(old);
    const oldThem = soniox.latestOf("them");

    soniox.expireLease({ stream: "me" });

    await vi.waitFor(() => expect(leaseRequests()).toHaveLength(2));
    await vi.waitFor(() => expect(streams.isListening()).toBe(true));
    old.answerAgain();
    await Promise.all([old.closed, fresh.closed, oldThem.closed]);
    await sleep(200);
    expect(soniox.connections).toHaveLength(5);
    expect(leaseRequests()).toHaveLength(2);
  });

  test("a lease switch while the replacement is on its way moves both streams once", async () => {
    const old = await (async () => {
      await build({
        leaseSeconds: 2,
        timing: {
          ...timing,
          nextLeaseBeforeEndMs: 1_500,
          openBeforeSwitchMs: 300,
          switchWindowMs: 1_000,
          hardSwitchBeforeEndMs: 700,
          finishTimeoutMs: 200,
        },
      }).start();
      soniox.offerReconnect({ stream: "me" });
      return soniox.latestOf("me");
    })();
    await vi.waitFor(() => expect(old.pings).toBeGreaterThan(1));
    soniox.holdReconnectAnswers();
    old.goSilent();

    await vi.waitFor(() => expect(leaseEnds()).toHaveLength(1), {
      timeout: 3_000,
    });

    expect(streams.isListening()).toBe(true);
    expect(leaseEnds()).toEqual([`POST /api/stt/lease/${leaseIdOf(1)}/end`]);
    speak("AAAA");
    const nextMe = soniox.connections.filter(
      ({ stream, received }) =>
        stream === "me" && received[0]?.kind === "config",
    )[1]!;
    await vi.waitFor(() => expect(audioOf(nextMe)).toEqual(["AAAA"]));
  });

  test("every timer firing late at once, as after sleep, leaves a healthy socket's words whole", async () => {
    const me = await listening();
    me.send({ seq: 1, tokens: [{ text: "Before", is_final: true }] });
    await vi.waitFor(() => expect(partials()).toHaveLength(1));
    const blockedUntil = Date.now() + timing.silentAfterMs * 3;
    while (Date.now() < blockedUntil);

    await sleep(50);
    speak("AAAA");
    await vi.waitFor(() =>
      expect(soniox.connections.flatMap(audioOf)).toEqual(["AAAA"]),
    );
    const live = soniox.connections.find(
      (connection) => audioOf(connection).length > 0,
    )!;
    live.send({
      seq: 2,
      tokens: [{ text: " after", is_final: true }],
    });

    await vi.waitFor(() =>
      expect(partials().at(-1)?.text).toBe("Before after"),
    );
    expect(streams.isListening()).toBe(true);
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

  const fakeSystemAudioDumps = () => {
    const killed: number[] = [];
    const dumps: (EventEmitter & { stdout: EventEmitter })[] = [];
    childProcesses.fake = () => {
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
    return { killed, dumps };
  };

  test("Stop right after Start leaves no SystemAudioDump running", async () => {
    const { killed } = fakeSystemAudioDumps();
    await build().start();

    const capture = streams.startSystemAudio();
    await streams.stop();

    await expect(capture).resolves.toBe(true);
    expect(killed).toEqual([5000]);
  });

  test("a second Start stops the first SystemAudioDump, and the first closing late does not let Stop miss the second", async () => {
    const { killed, dumps } = fakeSystemAudioDumps();
    await build().start();
    expect(await streams.startSystemAudio()).toBe(true);
    expect(await streams.startSystemAudio()).toBe(true);

    dumps[0]?.emit("close", null, "SIGTERM");
    streams.stopSystemAudio();

    expect(killed).toEqual([5000, 5001]);
  });

  test("a missing SystemAudioDump binary starts no capture and does not throw", async () => {
    await build().start();

    await expect(streams.startSystemAudio()).resolves.toBe(false);
    streams.stopSystemAudio();
  });

  test("system audio is sent as 100 ms mono chunks to the them stream and to onSystemAudio, however the binary splits its output", async () => {
    const { dumps } = fakeSystemAudioDumps();
    await build().start();

    expect(await streams.startSystemAudio()).toBe(true);
    const mono = Buffer.alloc(3_300);
    for (let i = 0; i < 1_650; i++) mono.writeInt16LE(i, i * 2);
    dumps[0]?.stdout.emit("data", mono.subarray(0, 1_001));
    dumps[0]?.stdout.emit("data", mono.subarray(1_001));

    const chunk = mono.subarray(0, 3_200).toString("base64");
    expect(systemAudio).toEqual([chunk]);
    await vi.waitFor(() =>
      expect(audioOf(soniox.latestOf("them"))).toEqual([chunk]),
    );
  });
});
