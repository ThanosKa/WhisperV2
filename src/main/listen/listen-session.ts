import type { SessionRow } from "@/main/db/repositories/session";
import type {
  ListenAction,
  ListenState,
  TranscriptionStop,
} from "@/shared/ipc-channels";
import type { SessionId } from "@/shared/session-id";
import type { Insight, TranscriptRow } from "@/main/db/conversations";

export type StrandedSession = {
  session: SessionRow;
  transcripts: TranscriptRow[];
  insights: Insight[];
};

export type ListenSession =
  | { kind: "idle" }
  | { kind: "stranded"; stranded: StrandedSession }
  | { kind: "opening" }
  | {
      kind: "starting";
      sessionId: SessionId;
      resuming: StrandedSession | null;
    }
  | { kind: "listening"; sessionId: SessionId }
  | { kind: "paused"; sessionId: SessionId }
  | { kind: "finishing"; sessionId: SessionId }
  | { kind: "closing"; sessionId: SessionId }
  | { kind: "leaving"; sessionId: SessionId; finished: boolean };

export type ListenEvent =
  | { kind: "act"; action: ListenAction }
  | { kind: "found"; stranded: StrandedSession }
  | { kind: "resumeStranded"; sessionId: string }
  | { kind: "finalizeStranded"; sessionId: string }
  | { kind: "sessionOpened"; sessionId: SessionId }
  | { kind: "openFailed" }
  | { kind: "leaseStarted" }
  | { kind: "leaseRefused" }
  | { kind: "quotaExceeded"; reason: TranscriptionStop }
  | { kind: "streamsClosed" }
  | { kind: "userChanged" }
  | { kind: "quit" };

export type ListenEffect =
  | { kind: "openSession" }
  | { kind: "restore"; stranded: StrandedSession }
  | { kind: "askLease" }
  | { kind: "closeLease" }
  | { kind: "pauseLease" }
  | { kind: "resumeLease" }
  | { kind: "capture"; status: "start" | "stop" }
  | { kind: "stopSystemAudio" }
  | { kind: "finalize"; sessionId: SessionId; endsAt: "now" | "lastLine" }
  | { kind: "showWindow"; visible: boolean }
  | { kind: "syncHistory" }
  | { kind: "replayInsights"; insights: Insight[] }
  | { kind: "tellWindows"; state: ListenState }
  | { kind: "tellTranscriptionStopped"; reason: TranscriptionStop }
  | { kind: "offerStranded"; stranded: StrandedSession }
  | { kind: "resetConversation" }
  | { kind: "forgetUser" };

export type Step = { session: ListenSession; effects: ListenEffect[] };

const idle: ListenSession = { kind: "idle" };

const tellWindows = (state: ListenState): ListenEffect => ({
  kind: "tellWindows",
  state,
});

const beforeSession = tellWindows({ status: "beforeSession" });
const paused = tellWindows({ status: "paused" });
const inSession = ({ resumed }: { resumed: boolean }) =>
  tellWindows({ status: "inSession", resumed });

function stay(session: ListenSession): Step {
  switch (session.kind) {
    case "idle":
    case "stranded":
    case "closing":
    case "leaving":
      return { session, effects: [beforeSession] };
    case "listening":
      return { session, effects: [inSession({ resumed: true })] };
    case "paused":
      return { session, effects: [paused] };
    case "opening":
    case "starting":
    case "finishing":
      return { session, effects: [] };
  }
}

type In<Kind extends ListenSession["kind"]> = Extract<
  ListenSession,
  { kind: Kind }
>;

function actListening({
  session,
  action,
}: {
  session: In<"listening">;
  action: ListenAction;
}): Step {
  switch (action) {
    case "start":
      return {
        session,
        effects: [
          { kind: "showWindow", visible: true },
          { kind: "syncHistory" },
          inSession({ resumed: false }),
        ],
      };
    case "pause":
      return {
        session: { kind: "paused", sessionId: session.sessionId },
        effects: [
          { kind: "capture", status: "stop" },
          { kind: "stopSystemAudio" },
          { kind: "pauseLease" },
          paused,
        ],
      };
    case "resume":
      return stay(session);
    case "finish":
      return finish(session.sessionId);
  }
}

function actPaused({
  session,
  action,
}: {
  session: In<"paused">;
  action: ListenAction;
}): Step {
  switch (action) {
    case "start":
    case "pause":
      return stay(session);
    case "resume":
      return {
        session: { kind: "listening", sessionId: session.sessionId },
        effects: [
          { kind: "resumeLease" },
          { kind: "capture", status: "start" },
          inSession({ resumed: true }),
        ],
      };
    case "finish":
      return finish(session.sessionId);
  }
}

function act({
  session,
  action,
}: {
  session: ListenSession;
  action: ListenAction;
}): Step {
  switch (session.kind) {
    case "idle":
      return action === "start"
        ? { session: { kind: "opening" }, effects: [{ kind: "openSession" }] }
        : stay(session);
    case "stranded":
      return action === "start"
        ? {
            session,
            effects: [
              { kind: "offerStranded", stranded: session.stranded },
              beforeSession,
            ],
          }
        : stay(session);
    case "opening":
    case "starting":
    case "finishing":
    case "closing":
    case "leaving":
      return stay(session);
    case "listening":
      return actListening({ session, action });
    case "paused":
      return actPaused({ session, action });
  }
}

const release: ListenEffect[] = [
  { kind: "capture", status: "stop" },
  { kind: "closeLease" },
];

const finish = (sessionId: SessionId): Step => ({
  session: { kind: "finishing", sessionId },
  effects: release,
});

const finalizeNow = (sessionId: SessionId): ListenEffect => ({
  kind: "finalize",
  sessionId,
  endsAt: "now",
});

const startFailed = (session: { resuming: StrandedSession | null }): Step => ({
  session: session.resuming
    ? { kind: "stranded", stranded: session.resuming }
    : idle,
  effects: [beforeSession],
});

function afterRelease(
  session: In<"starting" | "listening" | "paused">,
): ListenSession {
  switch (session.kind) {
    case "starting":
      return session.resuming
        ? { kind: "stranded", stranded: session.resuming }
        : idle;
    case "listening":
    case "paused":
      return { kind: "closing", sessionId: session.sessionId };
  }
}

function leaseStarted({ sessionId, resuming }: In<"starting">): Step {
  return {
    session: { kind: "listening", sessionId },
    effects: [
      ...(resuming
        ? [{ kind: "replayInsights", insights: resuming.insights } as const]
        : []),
      { kind: "capture", status: "start" },
      { kind: "showWindow", visible: true },
      inSession({ resumed: resuming !== null }),
    ],
  };
}

function quotaExceeded({
  session,
  reason,
}: {
  session: In<"starting" | "listening" | "paused">;
  reason: TranscriptionStop;
}): Step {
  return {
    session: afterRelease(session),
    effects: [
      ...release,
      { kind: "tellTranscriptionStopped", reason },
      beforeSession,
    ],
  };
}

function quit(session: ListenSession): Step {
  switch (session.kind) {
    case "idle":
    case "stranded":
      return { session, effects: release };
    case "opening":
    case "starting":
      return { session: idle, effects: [...release, beforeSession] };
    case "listening":
    case "paused":
      return {
        session: { kind: "closing", sessionId: session.sessionId },
        effects: release,
      };
    case "finishing":
    case "closing":
    case "leaving":
      return { session, effects: [] };
  }
}

const forgetUser: ListenEffect = { kind: "forgetUser" };

function userChanged(session: ListenSession): Step {
  switch (session.kind) {
    case "idle":
      return { session, effects: [forgetUser] };
    case "stranded":
    case "opening":
      return { session: idle, effects: [forgetUser, beforeSession] };
    case "starting":
    case "listening":
    case "paused":
      return {
        session: {
          kind: "leaving",
          sessionId: session.sessionId,
          finished: false,
        },
        effects: [forgetUser, ...release, beforeSession],
      };
    case "finishing":
    case "closing":
      return {
        session: {
          kind: "leaving",
          sessionId: session.sessionId,
          finished: session.kind === "finishing",
        },
        effects: [forgetUser, beforeSession],
      };
    case "leaving":
      return { session, effects: [] };
  }
}

export function step({
  session,
  event,
}: {
  session: ListenSession;
  event: ListenEvent;
}): Step | null {
  switch (event.kind) {
    case "act":
      return act({ session, action: event.action });
    case "found":
      return session.kind === "idle"
        ? {
            session: { kind: "stranded", stranded: event.stranded },
            effects: [{ kind: "offerStranded", stranded: event.stranded }],
          }
        : null;
    case "resumeStranded":
      if (
        session.kind !== "stranded" ||
        session.stranded.session.id !== event.sessionId
      )
        return null;
      return {
        session: {
          kind: "starting",
          sessionId: session.stranded.session.id,
          resuming: session.stranded,
        },
        effects: [
          { kind: "restore", stranded: session.stranded },
          { kind: "askLease" },
        ],
      };
    case "finalizeStranded":
      if (
        session.kind !== "stranded" ||
        session.stranded.session.id !== event.sessionId
      )
        return null;
      return {
        session: idle,
        effects: [
          {
            kind: "finalize",
            sessionId: session.stranded.session.id,
            endsAt: "lastLine",
          },
        ],
      };
    case "sessionOpened":
      return session.kind === "opening"
        ? {
            session: {
              kind: "starting",
              sessionId: event.sessionId,
              resuming: null,
            },
            effects: [{ kind: "askLease" }],
          }
        : null;
    case "openFailed":
      return session.kind === "opening"
        ? { session: idle, effects: [beforeSession] }
        : null;
    case "leaseStarted":
      return session.kind === "starting" ? leaseStarted(session) : null;
    case "leaseRefused":
      return session.kind === "starting" ? startFailed(session) : null;
    case "quotaExceeded":
      switch (session.kind) {
        case "starting":
        case "listening":
        case "paused":
          return quotaExceeded({ session, reason: event.reason });
        case "idle":
        case "stranded":
        case "opening":
        case "finishing":
        case "closing":
        case "leaving":
          return null;
      }
    case "streamsClosed":
      if (session.kind === "closing") return { session: idle, effects: [] };
      if (session.kind === "leaving")
        return {
          session: idle,
          effects: [
            ...(session.finished ? [finalizeNow(session.sessionId)] : []),
            { kind: "resetConversation" },
          ],
        };
      return session.kind === "finishing"
        ? {
            session: idle,
            effects: [
              finalizeNow(session.sessionId),
              { kind: "showWindow", visible: false },
              { kind: "resetConversation" },
              beforeSession,
            ],
          }
        : null;
    case "userChanged":
      return userChanged(session);
    case "quit":
      return quit(session);
  }
}

export function sessionIdOf(session: ListenSession): SessionId | null {
  switch (session.kind) {
    case "starting":
    case "listening":
    case "paused":
    case "finishing":
    case "closing":
    case "leaving":
      return session.sessionId;
    case "idle":
    case "stranded":
    case "opening":
      return null;
  }
}
