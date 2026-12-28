import type { EventArgs, TranscriptionStop } from "@/shared/ipc-channels";

export type SttUpdate = EventArgs["listen:stt-update"][0];

export type SttMessage = {
  id: number;
  speaker: string;
  text: string;
  isPartial: boolean;
  isFinal: boolean;
};

export type TranscriptState = {
  messages: SttMessage[];
  nextId: number;
  stopped: TranscriptionStop | null;
  updates: number;
};

export const emptyTranscript: TranscriptState = {
  messages: [],
  nextId: 0,
  stopped: null,
  updates: 0,
};

export type TranscriptAction =
  | { kind: "update"; update: SttUpdate }
  | { kind: "stopped"; reason: TranscriptionStop }
  | { kind: "reset" };

const FALLBACK_SPEAKER = "Them";

function cleanSttText({ text }: { text: string }): string {
  return text
    .replace(/<end>/gi, "")
    .replace(/<noise>/gi, "")
    .replace(/^\s*<[^>]*>\s*$/gm, "")
    .trim();
}

function addUpdate({
  state,
  update,
}: {
  state: TranscriptState;
  update: SttUpdate;
}): TranscriptState {
  if (update.text === null) return state;
  const text = cleanSttText({ text: update.text });
  if (!text) return state;

  const speaker = update.speaker ?? FALLBACK_SPEAKER;
  const messages = [...state.messages];
  const open = messages.findLastIndex(
    (message) => message.speaker === speaker && message.isPartial,
  );
  const existing = messages[open];

  if (update.isPartial || update.isFinal) {
    const isPartial = update.isPartial;
    if (existing === undefined) {
      messages.push({
        id: state.nextId,
        speaker,
        text,
        isPartial,
        isFinal: !isPartial,
      });
      return {
        ...state,
        messages,
        nextId: state.nextId + 1,
        updates: state.updates + 1,
      };
    }
    messages[open] = { ...existing, text, isPartial, isFinal: !isPartial };
  }
  return { ...state, messages, updates: state.updates + 1 };
}

export function transcriptReducer({
  state,
  action,
}: {
  state: TranscriptState;
  action: TranscriptAction;
}): TranscriptState {
  switch (action.kind) {
    case "update":
      return addUpdate({ state, update: action.update });
    case "stopped":
      return { ...state, stopped: action.reason };
    case "reset":
      return { ...state, messages: [], stopped: null };
  }
}

export function transcriptText({
  messages,
}: {
  messages: SttMessage[];
}): string {
  return messages
    .filter((message) => message.text.trim())
    .map((message) => `${message.speaker}: ${message.text}`)
    .join("\n");
}

export function speakerSide({ speaker }: { speaker: string }): "me" | "them" {
  return speaker.toLowerCase() === "me" ? "me" : "them";
}
