import { errorMessage } from "@/main/logger/errors";
import { logger } from "@/main/logger/logger";
import { audioStreams, type AudioStream } from "@/shared/audio-stream";
import type { TranscriptionStop } from "@/shared/ipc-channels";
import type {
  Lease,
  LeaseAnswer,
  LeaseClient,
  LeaseId,
  StreamSeconds,
} from "./lease-client";
import {
  openSonioxStream,
  type SonioxStream,
  type StreamEnding,
} from "./soniox-stream";
import type { SttTiming } from "./stt-timing";
import {
  assembleUtterance,
  emptyUtterance,
  type Utterance,
  type UtteranceInput,
  type UtteranceOutput,
} from "./utterance-assembler";

const log = logger.child({ module: "AudioStreams" });

export type StartResult =
  | { kind: "started" }
  | { kind: "cancelled" }
  | Exclude<LeaseAnswer, { kind: "lease" }>;

export type TranscriptEvent = UtteranceOutput & { stream: AudioStream };

export type AudioStreamsEvents = {
  onTranscript: (event: TranscriptEvent) => void;
  onSystemAudio: (data: string) => void;
  onQuotaExceeded: (reason: TranscriptionStop) => void;
};

export type SystemAudioCapture = {
  start: (capture: { onAudio: (data: string) => void }) => Promise<boolean>;
  stop: () => void;
};

export type AudioStreamsDependencies = {
  leaseClient: Pick<LeaseClient, "request" | "end">;
  sonioxUrl: string;
  timing: SttTiming;
  maxUtteranceChars: number;
  systemAudio: SystemAudioCapture;
  events: AudioStreamsEvents;
};

export type AudioStreams = ReturnType<typeof createAudioStreams>;

type OpenLease = {
  lease: Lease;
  sockets: Record<AudioStream, SonioxStream>;
  endsAt: number;
};

type Opening =
  | { kind: "open"; open: OpenLease }
  | { kind: "failed"; reason: string };

type Successor =
  | { kind: "notRequested" }
  | { kind: "requesting" }
  | { kind: "granted"; lease: Lease }
  | { kind: "connecting"; lease: Lease }
  | { kind: "connected"; open: OpenLease }
  | { kind: "refused"; reason: TranscriptionStop }
  | { kind: "unavailable"; reason: string };

const stages = ["early", "connect", "switchAtPause", "switchNow"] as const;
type Stage = (typeof stages)[number];

const reached = ({ stage, target }: { stage: Stage; target: Stage }) =>
  stages.indexOf(stage) >= stages.indexOf(target);

type Live = {
  open: OpenLease;
  since: number;
  successor: Successor;
  stage: Stage;
  timers: NodeJS.Timeout[];
};

type SwitchTrigger = "endpoint" | "hard" | "leaseRanOut";

type Heard = Extract<UtteranceInput, { kind: "text" | "endpoint" }>;

type Handover = { from: LeaseId; held: Heard[] };

type Lane = {
  utterance: Utterance;
  silence: NodeJS.Timeout | null;
  handover: Handover | null;
};

const noSeconds: StreamSeconds = { me: 0, them: 0 };

const notListening: Record<AudioStream, string> = {
  me: "User STT session not active",
  them: "Them STT session not active",
};

export function createAudioStreams({
  leaseClient,
  sonioxUrl,
  timing,
  maxUtteranceChars,
  systemAudio,
  events,
}: AudioStreamsDependencies) {
  const lanes: Record<AudioStream, Lane> = {
    me: { utterance: emptyUtterance, silence: null, handover: null },
    them: { utterance: emptyUtterance, silence: null, handover: null },
  };
  const handovers = new Set<Promise<void>>();
  let live: Live | null = null;
  let run = 0;
  let renewingRun: number | null = null;
  let paused = false;
  let leaseEnds: Promise<void> = Promise.resolve();

  const liveLeaseId = (): LeaseId | null => live?.open.lease.leaseId ?? null;

  function clearSilence(lane: Lane): void {
    if (lane.silence) clearTimeout(lane.silence);
    lane.silence = null;
  }

  const isReconnecting = (stream: AudioStream): boolean =>
    live !== null && !live.open.sockets[stream].isOpen();

  function awaitSilence(stream: AudioStream): void {
    const lane = lanes[stream];
    const cutAtStart = isReconnecting(stream);
    lane.silence = setTimeout(() => {
      lane.silence = null;
      if (cutAtStart || isReconnecting(stream)) awaitSilence(stream);
      else feed({ stream, input: { kind: "silence" } });
    }, timing.utteranceFlushAfterMs);
  }

  function feed({
    stream,
    input,
  }: {
    stream: AudioStream;
    input: UtteranceInput;
  }): void {
    const lane = lanes[stream];
    const step = assembleUtterance({
      utterance: lane.utterance,
      input,
      maxChars: maxUtteranceChars,
    });
    lane.utterance = step.utterance;
    if (step.silenceTimer !== "keep") clearSilence(lane);
    if (step.silenceTimer === "restart") awaitSilence(stream);
    for (const output of step.outputs) {
      if (output.kind === "final" && output.cause === "split") {
        log.info(
          {
            leaseId: liveLeaseId(),
            stream,
            chars: output.text.length,
            limit: maxUtteranceChars,
          },
          "Forced utterance split",
        );
      }
      events.onTranscript({ ...output, stream });
    }
  }

  const feedBoth = (input: UtteranceInput): void =>
    audioStreams.forEach((stream) => feed({ stream, input }));

  function hear({
    leaseId,
    stream,
    input,
  }: {
    leaseId: LeaseId;
    stream: AudioStream;
    input: Heard;
  }): void {
    const lane = lanes[stream];
    if (lane.handover?.from === leaseId) {
      feed({ stream, input });
      return;
    }
    if (leaseId !== liveLeaseId()) return;
    if (lane.handover) {
      lane.handover.held.push(input);
      return;
    }
    feed({ stream, input });
    if (
      input.kind === "endpoint" &&
      live &&
      reached({ stage: live.stage, target: "switchAtPause" })
    ) {
      switchLease({ from: live, trigger: "endpoint" });
    }
  }

  function endHandover({
    stream,
    handover,
  }: {
    stream: AudioStream;
    handover: Handover | null;
  }): void {
    const lane = lanes[stream];
    if (!handover || lane.handover !== handover) return;
    lane.handover = null;
    feed({ stream, input: { kind: "flush" } });
    handover.held.forEach((input) => feed({ stream, input }));
  }

  function handOver({
    stream,
    from,
  }: {
    stream: AudioStream;
    from: OpenLease;
  }): Promise<void> {
    const lane = lanes[stream];
    endHandover({ stream, handover: lane.handover });
    const handover: Handover = { from: from.lease.leaseId, held: [] };
    lane.handover = handover;
    const done: Promise<void> = from.sockets[stream].finish().then(() => {
      endHandover({ stream, handover });
      handovers.delete(done);
    });
    handovers.add(done);
    return done;
  }

  function secondsUsed({
    lease,
    sockets,
  }: {
    lease: Lease;
    sockets: Record<AudioStream, SonioxStream | undefined>;
  }): StreamSeconds {
    const used = (stream: AudioStream) =>
      Math.min(
        lease.leaseSeconds,
        Math.ceil(sockets[stream]?.secondsOpen() ?? 0),
      );
    return { me: used("me"), them: used("them") };
  }

  function endLease({
    lease,
    seconds,
    why,
  }: {
    lease: Lease;
    seconds: StreamSeconds;
    why: string;
  }): void {
    const { leaseId } = lease;
    const context = { leaseId, seconds, why };
    const ending = leaseClient.end({ leaseId, seconds }).then(
      (answer) => {
        switch (answer.kind) {
          case "ended":
            log.info(context, "Lease ended");
            return;
          case "leaseNotFound":
            log.warn(context, "WhisperAPP has no such lease to end");
            return;
          case "signedOut":
            log.warn(context, "Lease not ended: the desktop is signed out");
            return;
          case "failed":
            log.warn(
              { ...context, failure: answer.reason },
              "Lease end failed",
            );
            return;
          default: {
            const _exhaustive: never = answer;
            return _exhaustive;
          }
        }
      },
      (err: unknown) => log.error({ err, leaseId }, "Lease end failed"),
    );
    leaseEnds = leaseEnds.then(() => ending);
  }

  function closeLease({ open, why }: { open: OpenLease; why: string }): void {
    const seconds = secondsUsed(open);
    audioStreams.forEach((stream) => open.sockets[stream].close());
    endLease({ lease: open.lease, seconds, why });
  }

  async function requestLease(): Promise<LeaseAnswer> {
    await leaseEnds;
    const answer = await leaseClient.request();
    if (answer.kind === "lease") {
      const { leaseId, leaseSeconds, quotaStatus } = answer.lease;
      log.info(
        {
          leaseId,
          leaseSeconds,
          audioSecondsRemaining: quotaStatus.audioSecondsRemaining,
        },
        "Lease granted",
      );
    } else {
      log.warn({ answer }, "Lease refused");
    }
    return answer;
  }

  async function connect(lease: Lease): Promise<Opening> {
    const { leaseId } = lease;
    const endsAt = Date.now() + lease.leaseSeconds * 1000;
    const socketFor = (stream: AudioStream) =>
      openSonioxStream({
        url: sonioxUrl,
        apiKey: lease.keys[stream],
        label: `${leaseId}:${stream}`,
        timing,
        events: {
          onText: (text) =>
            hear({ leaseId, stream, input: { kind: "text", text } }),
          onEndpoint: () =>
            hear({ leaseId, stream, input: { kind: "endpoint" } }),
          onEnded: (ending) => socketEnded({ leaseId, stream, ending }),
        },
      });
    const [me, them] = await Promise.allSettled([
      socketFor("me"),
      socketFor("them"),
    ]);
    const sockets = {
      me: me.status === "fulfilled" ? me.value : undefined,
      them: them.status === "fulfilled" ? them.value : undefined,
    };
    if (sockets.me?.isOpen() && sockets.them?.isOpen()) {
      return {
        kind: "open",
        open: {
          lease,
          sockets: { me: sockets.me, them: sockets.them },
          endsAt,
        },
      };
    }
    const seconds = secondsUsed({ lease, sockets });
    sockets.me?.close();
    sockets.them?.close();
    endLease({ lease, seconds, why: "streams failed to open" });
    const refusal = [me, them].find((result) => result.status === "rejected");
    return {
      kind: "failed",
      reason:
        refusal?.reason instanceof Error
          ? errorMessage(refusal.reason)
          : "Soniox streams closed while opening",
    };
  }

  function goLive(open: OpenLease): void {
    const next: Live = {
      open,
      since: Date.now(),
      successor: { kind: "notRequested" },
      stage: "early",
      timers: [],
    };
    const before = ({ ms, run: due }: { ms: number; run: () => void }) =>
      next.timers.push(
        setTimeout(due, Math.max(0, open.endsAt - ms - Date.now())),
      );
    before({
      ms: timing.nextLeaseBeforeEndMs,
      run: () => void requestSuccessor(next),
    });
    before({
      ms: timing.switchWindowMs + timing.openBeforeSwitchMs,
      run: () => enterStage({ of: next, stage: "connect" }),
    });
    before({
      ms: timing.switchWindowMs,
      run: () => enterStage({ of: next, stage: "switchAtPause" }),
    });
    before({
      ms: timing.hardSwitchBeforeEndMs,
      run: () => enterStage({ of: next, stage: "switchNow" }),
    });
    live = next;
  }

  function dropSuccessor({ of, why }: { of: Live; why: string }): void {
    const successor = of.successor;
    of.successor = { kind: "unavailable", reason: why };
    if (successor.kind === "granted") {
      endLease({ lease: successor.lease, seconds: noSeconds, why });
    } else if (successor.kind === "connected") {
      closeLease({ open: successor.open, why });
    }
  }

  function retire({ of, why }: { of: Live; why: string }): void {
    if (live === of) live = null;
    of.timers.forEach((timer) => clearTimeout(timer));
    of.timers = [];
    dropSuccessor({ of, why });
  }

  function switchLease({
    from,
    trigger,
  }: {
    from: Live;
    trigger: SwitchTrigger;
  }): void {
    if (live !== from || from.successor.kind !== "connected") return;
    const old = from.open;
    const next = from.successor.open;
    from.timers.forEach((timer) => clearTimeout(timer));
    from.timers = [];
    goLive(next);
    log.info(
      {
        from: old.lease.leaseId,
        to: next.lease.leaseId,
        trigger,
        msBeforeEnd: old.endsAt - Date.now(),
      },
      "Moved both audio streams to the next lease",
    );
    void Promise.all(
      audioStreams.map((stream) => handOver({ stream, from: old })),
    ).then(() =>
      endLease({
        lease: old.lease,
        seconds: secondsUsed(old),
        why: `switched (${trigger})`,
      }),
    );
  }

  async function connectSuccessor(of: Live): Promise<void> {
    if (live !== of || of.successor.kind !== "granted") return;
    const { lease } = of.successor;
    of.successor = { kind: "connecting", lease };
    const opening = await connect(lease);
    const context = {
      leaseId: of.open.lease.leaseId,
      nextLeaseId: lease.leaseId,
    };
    if (opening.kind === "failed") {
      log.warn(
        { ...context, reason: opening.reason },
        "Next lease's streams failed to open",
      );
      if (live === of) {
        of.successor = { kind: "unavailable", reason: opening.reason };
      }
      return;
    }
    if (live !== of) {
      closeLease({ open: opening.open, why: "superseded while opening" });
      return;
    }
    of.successor = { kind: "connected", open: opening.open };
    log.info(context, "Next lease's streams open");
    if (of.stage === "switchNow") switchLease({ from: of, trigger: "hard" });
  }

  async function requestSuccessor(of: Live): Promise<void> {
    if (paused) return;
    if (live !== of || of.successor.kind !== "notRequested") return;
    of.successor = { kind: "requesting" };
    const answer = await requestLease();
    if (live !== of) {
      if (answer.kind === "lease") {
        endLease({
          lease: answer.lease,
          seconds: noSeconds,
          why: "superseded while asking",
        });
      }
      return;
    }
    switch (answer.kind) {
      case "lease":
        of.successor = { kind: "granted", lease: answer.lease };
        if (reached({ stage: of.stage, target: "connect" })) {
          await connectSuccessor(of);
        }
        return;
      case "quotaExceeded":
        of.successor = { kind: "refused", reason: answer.reason };
        log.info(
          { leaseId: of.open.lease.leaseId, reason: answer.reason },
          "Next lease refused; the live one runs to its end",
        );
        return;
      case "signedOut":
        of.successor = { kind: "unavailable", reason: "signed out" };
        return;
      case "leaseLimit":
      case "failed": {
        const lastTry =
          of.open.endsAt -
          timing.hardSwitchBeforeEndMs -
          timing.openBeforeSwitchMs;
        if (Date.now() + timing.reconnectRetryMs >= lastTry) {
          of.successor = { kind: "unavailable", reason: answer.kind };
          return;
        }
        of.successor = { kind: "notRequested" };
        of.timers.push(
          setTimeout(() => void requestSuccessor(of), timing.reconnectRetryMs),
        );
        return;
      }
      default: {
        const _exhaustive: never = answer;
        return _exhaustive;
      }
    }
  }

  function enterStage({ of, stage }: { of: Live; stage: Stage }): void {
    if (live !== of) return;
    of.stage = stage;
    if (stage === "connect" && of.successor.kind === "granted") {
      void connectSuccessor(of);
    }
    if (stage !== "switchNow") return;
    if (of.successor.kind === "connected") {
      switchLease({ from: of, trigger: "hard" });
    } else if (of.successor.kind !== "refused") {
      log.warn(
        { leaseId: of.open.lease.leaseId, successor: of.successor.kind },
        "No next lease ready at the hard switch",
      );
    }
  }

  const finishBoth = (open: OpenLease): Promise<unknown> =>
    Promise.all([
      ...audioStreams.map((stream) => open.sockets[stream].finish()),
      ...handovers,
    ]);

  async function stopForQuota({
    of,
    reason,
  }: {
    of: Live;
    reason: TranscriptionStop;
  }): Promise<void> {
    const mine = run;
    retire({ of, why: reason });
    log.info(
      { leaseId: of.open.lease.leaseId, reason },
      "Lease ran out and no next lease was granted",
    );
    await finishBoth(of.open);
    feedBoth({ kind: "flush" });
    if (mine === run) events.onQuotaExceeded(reason);
  }

  async function renew({
    of,
    why,
    endOld,
    waitFirst = false,
  }: {
    of: Live;
    why: string;
    endOld: boolean;
    waitFirst?: boolean;
  }): Promise<void> {
    const mine = run;
    log.warn(
      { leaseId: of.open.lease.leaseId, successor: of.successor.kind, why },
      "Both audio streams ended; coming back on a new lease unless paused",
    );
    retire({ of, why });
    renewingRun = mine;
    await finishBoth(of.open);
    if (endOld) {
      endLease({ lease: of.open.lease, seconds: secondsUsed(of.open), why });
    }
    feedBoth({ kind: "flush" });
    if (waitFirst) await retryDelay();
    await takeNewLease(mine);
  }

  const retryDelay = (): Promise<void> =>
    new Promise((resolve) => setTimeout(resolve, timing.reconnectRetryMs));

  async function takeNewLease(mine: number): Promise<void> {
    if (mine !== run) return;
    renewingRun = mine;
    while (!paused && (await tryRenewal(mine)) === "tryAgain") {
      await retryDelay();
      if (mine !== run) return;
    }
    if (renewingRun === mine) renewingRun = null;
  }

  async function tryRenewal(mine: number): Promise<"done" | "tryAgain"> {
    const answer = await requestLease();
    if (mine !== run) {
      if (answer.kind === "lease") {
        endLease({
          lease: answer.lease,
          seconds: noSeconds,
          why: "closed while renewing",
        });
      }
      return "done";
    }
    switch (answer.kind) {
      case "quotaExceeded":
        events.onQuotaExceeded(answer.reason);
        return "done";
      case "signedOut":
        return "done";
      case "leaseLimit":
      case "failed":
        return "tryAgain";
      case "lease":
        break;
      default: {
        const _exhaustive: never = answer;
        return _exhaustive;
      }
    }
    const opening = await connect(answer.lease);
    if (opening.kind === "failed") {
      log.warn(
        { reason: opening.reason },
        "New lease's streams failed to open; trying again",
      );
      return "tryAgain";
    }
    if (mine !== run) {
      closeLease({ open: opening.open, why: "closed while renewing" });
      return "done";
    }
    goLive(opening.open);
    log.info(
      { leaseId: answer.lease.leaseId },
      "Both audio streams are back on a new lease",
    );
    return "done";
  }

  function leaseRanOut(of: Live): void {
    if (live !== of) return;
    switch (of.successor.kind) {
      case "connected":
        switchLease({ from: of, trigger: "leaseRanOut" });
        return;
      case "refused":
        void stopForQuota({ of, reason: of.successor.reason });
        return;
      case "notRequested":
      case "requesting":
      case "granted":
      case "connecting":
      case "unavailable":
        void renew({ of, why: "lease ran out", endOld: false });
        return;
      default: {
        const _exhaustive: never = of.successor;
        return _exhaustive;
      }
    }
  }

  const endedAtOnce = (of: Live): boolean =>
    Date.now() - of.since < timing.reconnectRetryMs;

  function socketEnded({
    leaseId,
    stream,
    ending,
  }: {
    leaseId: LeaseId;
    stream: AudioStream;
    ending: StreamEnding;
  }): void {
    const of = live;
    if (!of) return;
    const { successor } = of;
    if (
      successor.kind === "connected" &&
      successor.open.lease.leaseId === leaseId
    ) {
      const why = `next lease's ${stream} ended before the switch: ${ending.kind}`;
      log.warn({ leaseId: of.open.lease.leaseId, nextLeaseId: leaseId }, why);
      dropSuccessor({ of, why });
      return;
    }
    if (of.open.lease.leaseId !== leaseId) return;
    switch (ending.kind) {
      case "leaseExpired":
        leaseRanOut(of);
        return;
      case "finished":
        void renew({
          of,
          why: `${stream} finished unexpectedly`,
          endOld: true,
          waitFirst: endedAtOnce(of),
        });
        return;
      case "refused":
        void renew({
          of,
          why: `${stream} refused: ${ending.errorCode} ${ending.errorType ?? ""}`,
          endOld: true,
          waitFirst: endedAtOnce(of),
        });
        return;
      case "dropped":
        void renew({
          of,
          why: `${stream} dropped and did not come back: ${ending.closeCode} ${ending.reason}`,
          endOld: true,
        });
        return;
      default: {
        const _exhaustive: never = ending;
        return _exhaustive;
      }
    }
  }

  async function stopLive(): Promise<void> {
    const of = live;
    if (!of) {
      await Promise.all(handovers);
      return;
    }
    retire({ of, why: "stopped" });
    await finishBoth(of.open);
    endLease({
      lease: of.open.lease,
      seconds: secondsUsed(of.open),
      why: "stopped",
    });
  }

  function sendAudio({
    stream,
    data,
  }: {
    stream: AudioStream;
    data: string;
  }): void {
    if (!live) {
      if (paused || isRenewing()) return;
      throw new Error(notListening[stream]);
    }
    if (!data) throw new Error("Invalid audio payload");
    live.open.sockets[stream].sendAudio(Buffer.from(data, "base64"));
  }

  const isRenewing = (): boolean => renewingRun === run;

  const isListening = (): boolean => live !== null;

  const isActive = (): boolean => isListening() || isRenewing();

  function resume(): void {
    paused = false;
    if (!live) {
      if (!isRenewing()) void takeNewLease(run);
      return;
    }
    if (Date.now() >= live.open.endsAt - timing.nextLeaseBeforeEndMs) {
      void requestSuccessor(live);
    }
  }

  const stopSystemAudio = (): void => systemAudio.stop();

  return {
    async start(): Promise<StartResult> {
      run += 1;
      const mine = run;
      paused = false;
      if (live || handovers.size > 0) {
        await stopLive();
      }
      feedBoth({ kind: "flush" });
      log.info("Starting STT on a new lease");
      const answer = await requestLease();
      if (answer.kind !== "lease") return answer;
      const opening = await connect(answer.lease);
      if (opening.kind === "failed") return opening;
      if (mine !== run) {
        closeLease({ open: opening.open, why: "closed while starting" });
        return { kind: "cancelled" };
      }
      goLive(opening.open);
      log.info({ leaseId: answer.lease.leaseId }, "STT connected to Soniox");
      return { kind: "started" };
    },

    sendAudio,

    isListening,

    isActive,

    pause(): void {
      paused = true;
    },

    resume,

    startSystemAudio(): Promise<boolean> {
      if (!isActive()) return Promise.resolve(false);
      return systemAudio.start({
        onAudio: (data) => {
          events.onSystemAudio(data);
          if (!isListening()) return;
          try {
            sendAudio({ stream: "them", data });
          } catch (err) {
            log.error(
              { err, leaseId: liveLeaseId() },
              "Error sending system audio",
            );
          }
        },
      });
    },

    stopSystemAudio,

    async stop(): Promise<void> {
      run += 1;
      paused = false;
      stopSystemAudio();
      await stopLive();
      feedBoth({ kind: "flush" });
      log.info("All STT sessions closed");
    },
  };
}
