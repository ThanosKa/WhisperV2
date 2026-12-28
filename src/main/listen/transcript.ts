import type { AudioStream } from "@/shared/audio-stream";

const SHORTEST_LINE = 3;

export type Line = { stream: AudioStream; text: string };

type SavedLine = { speaker: string | null; text: string | null };

export const lineText = ({
  speaker,
  text,
}: {
  speaker: string;
  text: string;
}): string => `${speaker.toLowerCase()}: ${text.trim()}`;

export function createTranscript() {
  let lines: string[] = [];

  return {
    hear({ stream, text }: Line): Line | null {
      const line = { stream, text: text.trim() };
      if (line.text.length < SHORTEST_LINE) return null;
      lines.push(lineText({ speaker: stream, text: line.text }));
      return line;
    },

    restore({ saved }: { saved: readonly SavedLine[] }): void {
      lines = saved.map(({ speaker, text }) =>
        lineText({ speaker: speaker ?? "", text: text ?? "" }),
      );
    },

    clear(): void {
      lines = [];
    },

    lines(): string[] {
      return [...lines];
    },
  };
}
