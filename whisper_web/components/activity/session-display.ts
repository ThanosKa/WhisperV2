import { Mic, MessageSquare } from "lucide-react";
import { type Session } from "@/lib/api/types";

export type SessionKind = "meeting" | "question";

type KindLook = {
  label: string;
  Icon: typeof Mic;
  badge: "blue" | "violet";
  tint: string;
  ink: string;
};

const KINDS = {
  meeting: {
    label: "Meeting",
    Icon: Mic,
    badge: "blue",
    tint: "bg-info-tint",
    ink: "text-info-ink",
  },
  question: {
    label: "Question",
    Icon: MessageSquare,
    badge: "violet",
    tint: "bg-positive-tint",
    ink: "text-positive-ink",
  },
} satisfies Record<SessionKind, KindLook>;

type Started = {
  dateTime: string;
  day: string;
  longDay: string;
  clock: string;
};

export type SessionDisplay = KindLook & {
  kind: SessionKind;
  title: string;
  started: Started | null;
};

const startedOf = (startedAt: number | null): Started | null => {
  if (!startedAt) return null;
  const date = new Date(startedAt * 1000);
  return {
    dateTime: date.toLocaleString(),
    day: date.toLocaleDateString(),
    longDay: date.toLocaleDateString("en-US", {
      month: "long",
      day: "numeric",
      year: "numeric",
    }),
    clock: date.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    }),
  };
};

export const sessionDisplay = (
  session: Pick<Session, "session_type" | "title" | "started_at">,
): SessionDisplay => {
  const kind = session.session_type === "listen" ? "meeting" : "question";
  const look = KINDS[kind];
  const started = startedOf(session.started_at);
  const untitled = started ? `${look.label} - ${started.day}` : look.label;
  return { ...look, kind, started, title: session.title || untitled };
};
