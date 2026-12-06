import { describe, expect, test } from "vitest";
import {
  step,
  type ListenAction,
  type ListenEffect,
  type ListenEvent,
  type ListenSession,
  type StrandedSession,
} from "@/main/listen/listen-session";
import { SessionIdSchema } from "@/shared/session-id";

const stranded: StrandedSession = {
  session: {
    id: SessionIdSchema.parse("stranded-1"),
    uid: "user-1",
    title: "Planning",
    session_type: "listen",
    started_at: 1,
    ended_at: null,
    sync_state: "clean",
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
  asking: "no" | "yes" | "cancelled";
  opening: boolean;
  closing: boolean;
  quit: boolean;
};

const start: World = {
  session: { kind: "idle" },
  capture: false,
  lease: "none",
  asking: "no",
  opening: false,
  closing: false,
  quit: false,
};

const actions: ListenAction[] = ["start", "pause", "resume", "finish"];

const fromWindows: ListenEvent[] = [
  ...actions.map((action) => ({ kind: "act", action }) as const),
  { kind: "found", stranded },
  { kind: "resumeStranded", sessionId: stranded.session.id },
  { kind: "finalizeStranded", sessionId: stranded.session.id },
];

function eventsIn(world: World): ListenEvent[] {
  const events: ListenEvent[] = world.quit
    ? [{ kind: "quit" }]
    : [...fromWindows, { kind: "quit" }];
  if (world.opening)
    events.push(
      { kind: "sessionOpened", sessionId: opened },
      { kind: "openFailed" },
    );
  if (world.asking === "yes")
    events.push(
      { kind: "leaseStarted" },
      { kind: "leaseRefused" },
      { kind: "quotaExceeded", resetAt: "tomorrow" },
    );
  if (world.asking === "cancelled") events.push({ kind: "cancelled" });
  if (world.lease === "open")
    events.push({ kind: "quotaExceeded", resetAt: "tomorrow" });
  if (world.closing) events.push({ kind: "streamsClosed" });
  return events;
}

function answer({ world, effect }: { world: World; effect: ListenEffect }) {
  if (effect.kind === "openSession") return { ...world, opening: true };
  if (effect.kind === "askLease") return { ...world, asking: "yes" as const };
  if (effect.kind === "closeLease")
    return {
      ...world,
      lease: "none" as const,
      closing: true,
      asking: world.asking === "yes" ? ("cancelled" as const) : world.asking,
    };
  if (effect.kind === "capture")
    return { ...world, capture: effect.status === "start" };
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
      ["leaseStarted", "leaseRefused", "cancelled"].includes(event.kind) ||
      (event.kind === "quotaExceeded" && world.asking === "yes")
        ? "no"
        : world.asking,
    closing: event.kind === "streamsClosed" ? false : world.closing,
    lease:
      event.kind === "leaseStarted" && world.session.kind === "starting"
        ? "open"
        : world.lease,
    quit: world.quit || event.kind === "quit",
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
  test("the walk reaches every state, and leases are asked for and cancelled in it", () => {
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
        "finishing",
        "idle",
        "listening",
        "opening",
        "paused",
        "starting",
        "stranded",
      ].sort(),
    );
    expect(effects).toContain("askLease");
    expect(events).toContain("cancelled");
    expect(events).toContain("after quit: cancelled");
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

  test("a cancelled lease answer only comes after its start was left, and changes nothing", () => {
    for (const { from, event, world } of walk(DEPTH))
      if (event.kind === "cancelled") {
        expect(from.session.kind).not.toBe("starting");
        expect(world.session).toEqual(from.session);
      }
  });

  test("a header button gets one answer, at once or when its start or Done ends", () => {
    for (const { from, event, effects } of walk(DEPTH)) {
      const answers = effects.filter((effect) => effect.kind === "tellHeader");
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

  test("a start or Done the header waits on always ends with an answer to it", () => {
    const waiting = (session: ListenSession) =>
      session.kind === "opening" ||
      session.kind === "finishing" ||
      (session.kind === "starting" && !session.resuming);
    for (const { from, event, effects, world } of walk(DEPTH)) {
      const ended =
        waiting(from.session) &&
        !waiting(world.session) &&
        world.session.kind !== "starting";
      if (!ended) continue;
      expect(
        effects.filter((effect) => effect.kind === "tellHeader"),
        JSON.stringify({ from: from.session.kind, event }),
      ).toHaveLength(1);
    }
  });
});

describe("named actions", () => {
  const listening: ListenSession = { kind: "listening", sessionId: opened };

  test("Stop pauses capture and keeps the lease", () => {
    expect(
      step({ session: listening, event: { kind: "act", action: "pause" } }),
    ).toEqual({
      session: { kind: "paused", sessionId: opened },
      effects: [
        { kind: "capture", status: "stop" },
        { kind: "stopSystemAudio" },
        { kind: "tellWindow", state: { isActive: false, mode: "pause" } },
        {
          kind: "tellHeader",
          result: { success: true, nextStatus: "paused" },
        },
      ],
    });
  });

  test("Listen while paused leaves the session paused and tells the header so", () => {
    expect(
      step({
        session: { kind: "paused", sessionId: opened },
        event: { kind: "act", action: "start" },
      }),
    ).toEqual({
      session: { kind: "paused", sessionId: opened },
      effects: [
        {
          kind: "tellHeader",
          result: { success: true, nextStatus: "paused" },
        },
      ],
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
