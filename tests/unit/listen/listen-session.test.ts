import { describe, expect, test } from "vitest";
import {
  sessionIdOf,
  step,
  type ListenEffect,
  type ListenEvent,
  type ListenSession,
  type StrandedSession,
} from "@/main/listen/listen-session";
import type { ListenAction } from "@/shared/ipc-channels";
import { SessionIdSchema, type SessionId } from "@/shared/session-id";

const stranded: StrandedSession = {
  session: {
    id: SessionIdSchema.parse("stranded-1"),
    uid: "user-1",
    title: "Planning",
    session_type: "listen",
    started_at: 1,
    ended_at: null,
    updated_at: 1,
  },
  transcripts: [],
  insights: [],
};
const opened = SessionIdSchema.parse("session-1");

type World = {
  session: ListenSession;
  capture: boolean;
  lease: "none" | "open";
  asking: boolean;
  opening: boolean;
  closing: boolean;
  quit: boolean;
  heard: SessionId | null;
  headerWaiting: boolean;
};

const start: World = {
  session: { kind: "idle" },
  capture: false,
  lease: "none",
  asking: false,
  opening: false,
  closing: false,
  quit: false,
  heard: null,
  headerWaiting: false,
};

const actions: ListenAction[] = ["start", "pause", "resume", "finish"];

const fromWindows: ListenEvent[] = [
  ...actions.map((action) => ({ kind: "act", action }) as const),
  { kind: "found", stranded },
  { kind: "resumeStranded", sessionId: stranded.session.id },
  { kind: "finalizeStranded", sessionId: stranded.session.id },
  { kind: "userChanged" },
];

function eventsIn(world: World): ListenEvent[] {
  const fromApp = world.headerWaiting
    ? fromWindows.filter((event) => event.kind !== "act")
    : fromWindows;
  const events: ListenEvent[] = world.quit
    ? [{ kind: "quit" }]
    : [...fromApp, { kind: "quit" }];
  if (world.opening)
    events.push(
      { kind: "sessionOpened", sessionId: opened },
      { kind: "openFailed" },
    );
  if (world.asking)
    events.push(
      { kind: "leaseStarted" },
      { kind: "leaseRefused" },
      { kind: "quotaExceeded", reason: "out_of_credits" },
    );
  if (world.lease === "open")
    events.push({ kind: "quotaExceeded", reason: "daily_limit" });
  if (world.closing) events.push({ kind: "streamsClosed" });
  return events;
}

function answer({ world, effect }: { world: World; effect: ListenEffect }) {
  if (effect.kind === "openSession") return { ...world, opening: true };
  if (effect.kind === "askLease") return { ...world, asking: true };
  if (effect.kind === "closeLease")
    return {
      ...world,
      lease: "none" as const,
      closing: true,
      asking: false,
    };
  if (effect.kind === "capture")
    return { ...world, capture: effect.status === "start" };
  if (effect.kind === "tellWindows") return { ...world, headerWaiting: false };
  return world;
}

function apply(world: World, event: ListenEvent) {
  const next = step({ session: world.session, event });
  const answered: World = {
    ...world,
    opening:
      event.kind === "sessionOpened" || event.kind === "openFailed"
        ? false
        : world.opening,
    asking:
      world.asking &&
      !["leaseStarted", "leaseRefused", "quotaExceeded"].includes(event.kind),
    closing: event.kind === "streamsClosed" ? false : world.closing,
    lease:
      event.kind === "leaseStarted" && world.session.kind === "starting"
        ? "open"
        : world.lease,
    quit: world.quit || event.kind === "quit",
    heard:
      event.kind === "leaseStarted" && world.session.kind === "starting"
        ? world.session.sessionId
        : event.kind === "streamsClosed"
          ? null
          : world.heard,
    headerWaiting: world.headerWaiting || event.kind === "act",
  };
  if (!next) return { world: answered, effects: [] as ListenEffect[] };
  let after: World = { ...answered, session: next.session };
  for (const effect of next.effects) after = answer({ world: after, effect });
  return { world: after, effects: next.effects };
}

type Visit = {
  world: World;
  effects: ListenEffect[];
  event: ListenEvent;
  from: World;
};

function* walk(depth: number): Generator<Visit> {
  let frontier = [start];
  const seen = new Set([JSON.stringify(start)]);
  for (let level = 0; level < depth; level++) {
    const nextFrontier: World[] = [];
    for (const from of frontier)
      for (const event of eventsIn(from)) {
        const { world, effects } = apply(from, event);
        yield { world, effects, event, from };
        const key = JSON.stringify(world);
        if (!seen.has(key)) {
          seen.add(key);
          nextFrontier.push(world);
        }
      }
    frontier = nextFrontier;
  }
}

const DEPTH = 9;

describe("the Listen session chart", () => {
  test("the walk reaches every state, and leases are asked for in it", () => {
    const states = new Set<string>();
    const effects = new Set<string>();
    const events = new Set<string>();
    for (const visit of walk(DEPTH)) {
      states.add(visit.world.session.kind);
      visit.effects.forEach((effect) => effects.add(effect.kind));
      if (visit.from.quit) events.add(`after quit: ${visit.event.kind}`);
      events.add(visit.event.kind);
    }

    expect([...states].sort()).toEqual(
      [
        "closing",
        "finishing",
        "idle",
        "leaving",
        "listening",
        "opening",
        "paused",
        "starting",
        "stranded",
      ].sort(),
    );
    expect(effects).toContain("askLease");
    expect(events).toContain("after quit: streamsClosed");
  });

  test("capture runs only while listening", () => {
    for (const { world } of walk(DEPTH))
      expect(world.capture, JSON.stringify(world)).toBe(
        world.session.kind === "listening",
      );
  });

  test("no lease is held while idle or stranded", () => {
    for (const { world } of walk(DEPTH))
      if (world.session.kind === "idle" || world.session.kind === "stranded")
        expect(world.lease, JSON.stringify(world)).toBe("none");
  });

  test("once the app quits, a lease on its way or in use is never asked for again", () => {
    for (const { from, effects } of walk(DEPTH))
      if (from.quit)
        expect(effects.map((effect) => effect.kind)).not.toContain("askLease");
  });

  test("when the account changes, the first user's session is left and its words are forgotten", () => {
    for (const { from, event, world, effects } of walk(DEPTH)) {
      if (event.kind !== "userChanged") continue;
      expect(["idle", "leaving"], JSON.stringify(from)).toContain(
        world.session.kind,
      );
      if (from.session.kind === "leaving") continue;
      expect(effects[0], JSON.stringify(from)).toEqual({ kind: "forgetUser" });
    }
  });

  test("a session that was left is never gone on with", () => {
    for (const { from, event, world, effects } of walk(DEPTH))
      if (from.session.kind === "leaving") {
        expect(["idle", "leaving"]).toContain(world.session.kind);
        if (event.kind === "streamsClosed")
          expect(
            effects.filter((effect) => effect.kind !== "finalize"),
          ).toEqual([{ kind: "resetConversation" }]);
      }
  });

  test("a header button gets one answer, at once or when its start or Done ends", () => {
    for (const { from, event, effects } of walk(DEPTH)) {
      const answers = effects.filter((effect) => effect.kind === "tellWindows");
      if (event.kind !== "act") continue;
      const waits = ["opening", "starting", "finishing"].includes(
        from.session.kind,
      );
      const startsWork =
        (from.session.kind === "idle" && event.action === "start") ||
        ((from.session.kind === "listening" ||
          from.session.kind === "paused") &&
          event.action === "finish");
      expect(answers, JSON.stringify({ from, event })).toHaveLength(
        waits || startsWork ? 0 : 1,
      );
    }
  });

  test("the header is not left waiting once Listen is quiet", () => {
    for (const { from, event, world } of walk(DEPTH)) {
      const quiet = !world.opening && !world.asking && !world.closing;
      if (quiet)
        expect(
          world.headerWaiting,
          JSON.stringify({
            from: from.session.kind,
            fromHeader: from.headerWaiting,
            event: event.kind,
            to: world.session.kind,
          }),
        ).toBe(false);
    }
  });

  test("a header press is answered once, never twice", () => {
    for (const { effects } of walk(DEPTH))
      expect(
        effects.filter((effect) => effect.kind === "tellWindows").length,
      ).toBeLessThanOrEqual(1);
  });

  test("every step out of a start or a running session into its end closes the lease", () => {
    const ending = ["closing", "finishing", "leaving"];
    for (const { from, event, world, effects } of walk(DEPTH)) {
      const enters =
        ending.includes(world.session.kind) &&
        !ending.includes(from.session.kind);
      if (enters)
        expect(
          effects.map((effect) => effect.kind),
          JSON.stringify({ from: from.session.kind, event: event.kind }),
        ).toContain("closeLease");
    }
  });

  test("words still on their way from the streams always have their session to be saved in", () => {
    for (const { from, event, world } of walk(DEPTH))
      if (world.heard)
        expect(
          sessionIdOf(world.session),
          JSON.stringify({ from: from.session.kind, event: event.kind }),
        ).toBe(world.heard);
  });

  test("a session is summarized, then ended, exactly when the streams of a Done close (now) or a stranded session is finalized (at its last line)", () => {
    for (const { from, event, effects } of walk(DEPTH)) {
      const done =
        event.kind === "streamsClosed" &&
        (from.session.kind === "finishing" ||
          (from.session.kind === "leaving" && from.session.finished));
      const finalized =
        from.session.kind === "stranded" && event.kind === "finalizeStranded";
      expect(
        effects.filter((effect) => effect.kind === "finalize"),
        JSON.stringify({ from, event }),
      ).toEqual(
        done || finalized
          ? [
              {
                kind: "finalize",
                sessionId: sessionIdOf(from.session) ?? stranded.session.id,
                endsAt: done ? "now" : "lastLine",
              },
            ]
          : [],
      );
    }
  });

  test("a resume that gets its lease always shows the saved insight rounds again", () => {
    for (const { from, event, effects } of walk(DEPTH))
      if (
        from.session.kind === "starting" &&
        from.session.resuming &&
        event.kind === "leaseStarted"
      )
        expect(effects).toContainEqual({
          kind: "replayInsights",
          insights: stranded.insights,
        });
  });
});

describe("named actions", () => {
  const listening: ListenSession = {
    kind: "listening",
    sessionId: opened,
  };

  test("Stop pauses capture and keeps the lease", () => {
    expect(
      step({ session: listening, event: { kind: "act", action: "pause" } }),
    ).toEqual({
      session: { kind: "paused", sessionId: opened },
      effects: [
        { kind: "capture", status: "stop" },
        { kind: "stopSystemAudio" },
        { kind: "pauseLease" },
        { kind: "tellWindows", state: { status: "paused" } },
      ],
    });
  });

  test("Listen while paused leaves the session paused and tells the windows so", () => {
    expect(
      step({
        session: { kind: "paused", sessionId: opened },
        event: { kind: "act", action: "start" },
      }),
    ).toEqual({
      session: { kind: "paused", sessionId: opened },
      effects: [{ kind: "tellWindows", state: { status: "paused" } }],
    });
  });

  test("a resume of a stranded session that gets no lease offers it again", () => {
    const resuming = step({
      session: { kind: "stranded", stranded },
      event: { kind: "resumeStranded", sessionId: stranded.session.id },
    });
    if (resuming?.session.kind !== "starting")
      throw new Error("resume did not start");

    expect(
      step({ session: resuming.session, event: { kind: "leaseRefused" } })
        ?.session,
    ).toEqual({
      kind: "stranded",
      stranded,
    });
  });

  test("a recovery action for another session does nothing", () => {
    expect(
      step({
        session: { kind: "stranded", stranded },
        event: { kind: "finalizeStranded", sessionId: "other" },
      }),
    ).toBeNull();
  });
});
