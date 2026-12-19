import { z } from "zod";
import { errorMessage } from "@/main/logger/errors";
import {
  DEFAULT_ACTIONS,
  DEFAULT_FOLLOW_UPS,
  pill,
  type PillKind,
} from "@/shared/summary-prompts";

export type Analysis = {
  summary: string[];
  actions: string[];
  followUps: string[];
  sections?: unknown[];
  reply?: string | undefined;
};

export type Reading =
  | { kind: "blank" }
  | { kind: "unreadable"; reason: string }
  | { kind: "noSections" }
  | { kind: "read"; points: string[]; pills: string[]; reply: string | null };

const MAX_POINTS = 5;

const POINT_SECTIONS = new Set([
  "insights",
  "opportunities",
  "strengths",
  "issue_summary",
  "key_concepts",
]);

const PILL_SECTIONS = new Map<string, PillKind>([
  ["questions", "question"],
  ["buyer_questions", "question"],
  ["follow_ups", "salesFollowUp"],
  ["objections", "objection"],
  ["gaps", "gap"],
  ["suggested_questions", "suggestedQuestion"],
  ["root_causes", "rootCause"],
  ["troubleshooting", "troubleshooting"],
  ["unclear_points", "clarify"],
  ["study_questions", "studyQuestion"],
]);

const SHOWN_EVEN_WHEN_EMPTY = "questions";
const DEFINITIONS = "defines";
const REPLY = "reply";

const Envelope = z.object({ sections: z.array(z.unknown()) });
const Section = z.object({ type: z.string(), items: z.array(z.unknown()) });
const Texts = z.array(z.string());

const FENCED_OBJECT = /```(?:json)?\s*(\{[\s\S]*?\})\s*```/i;
const FENCE = "```";

function withoutFence(text: string): string {
  const fenced = FENCED_OBJECT.exec(text)?.[1];
  if (fenced !== undefined) return fenced.trim();
  if (text.startsWith(FENCE) && text.endsWith(FENCE))
    return text.slice(FENCE.length, -FENCE.length).trim();
  return text;
}

const plain = (item: string): string =>
  item
    .trim()
    .replace(/^-?\s*/, "")
    .replace(/^"|"$/g, "")
    .replace(/"([^"]+)"/g, "$1");

function termOf(item: string): string {
  const beforeExplanation = item.split("(")[0] ?? "";
  const term = (beforeExplanation.split(":")[0] ?? "")
    .trim()
    .replace(/[.,;:!?]+$/, "");
  return term.length < 2 ? item : term;
}

export function readAnswer(answer: string): Reading {
  const text = answer.trim();
  if (text === "") return { kind: "blank" };

  let json: unknown;
  try {
    json = JSON.parse(withoutFence(text));
  } catch (error) {
    return { kind: "unreadable", reason: errorMessage(error) };
  }

  const envelope = Envelope.safeParse(json);
  if (!envelope.success) return { kind: "noSections" };

  const points: string[] = [];
  const pills: string[] = [];
  let reply: string | null = null;
  for (const raw of envelope.data.sections) {
    if (raw === null)
      return { kind: "unreadable", reason: "A section is null" };
    const section = Section.safeParse(raw);
    if (!section.success) continue;
    const { type } = section.data;
    const pillKind = PILL_SECTIONS.get(type);
    const isPoint = POINT_SECTIONS.has(type);
    if (
      !isPoint &&
      pillKind === undefined &&
      type !== DEFINITIONS &&
      type !== REPLY
    )
      continue;

    const items = Texts.safeParse(section.data.items);
    if (!items.success)
      return { kind: "unreadable", reason: "A section item is not text" };

    for (const item of items.data.map(plain)) {
      if (type === REPLY) {
        if (reply === null && item !== "") reply = item;
      } else if (isPoint) {
        if (item !== "") points.push(item);
      } else if (pillKind !== undefined) {
        if (item !== "" || type === SHOWN_EVEN_WHEN_EMPTY)
          pills.push(pill({ kind: pillKind, text: item }));
      } else {
        pills.push(pill({ kind: "define", text: termOf(item) }));
      }
    }
  }
  return { kind: "read", points, pills, reply };
}

export function withoutReply(analysis: Analysis): Analysis {
  const { reply, ...rest } = analysis;
  return reply === undefined ? analysis : rest;
}

export function nextAnalysis({
  reading,
  latest,
}: {
  reading: Reading;
  latest: Analysis | null;
}): Analysis {
  const earlierPoints = latest?.summary ?? [];
  switch (reading.kind) {
    case "blank":
      return { summary: [...earlierPoints], actions: [], followUps: [] };
    case "noSections":
      return {
        summary: [...earlierPoints],
        actions: [],
        followUps: [...DEFAULT_FOLLOW_UPS],
      };
    case "read":
      return {
        summary: reading.points.reduce(
          (newestFirst, point) =>
            [point, ...newestFirst].slice(
              0,
              Math.max(newestFirst.length, MAX_POINTS),
            ),
          [...earlierPoints],
        ),
        actions: reading.pills,
        followUps: [...DEFAULT_FOLLOW_UPS],
        ...(reading.reply === null ? {} : { reply: reading.reply }),
      };
    case "unreadable":
      return latest === null
        ? {
            summary: [],
            actions: [...DEFAULT_ACTIONS],
            followUps: [...DEFAULT_FOLLOW_UPS],
          }
        : {
            ...withoutReply(latest),
            followUps: [...latest.followUps, ...DEFAULT_FOLLOW_UPS],
          };
    default: {
      const unreachable: never = reading;
      return unreachable;
    }
  }
}
