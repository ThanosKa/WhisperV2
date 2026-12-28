import { type Session, type Transcript } from "@/lib/api/types";
import { sessionDisplay } from "@/components/activity/session-display";
import { stripSpeechTags } from "@/components/activity/speech-tags";

export type TranscriptFormat = "txt" | "csv";

type TranscriptSource = { session: Session; transcripts: Transcript[] };

type Line = { at: Date | null; speaker: string; text: string };

const EXCEL_UTF8_MARK = "\uFEFF";

const linesOf = (transcripts: Transcript[]): Line[] =>
  transcripts.flatMap(({ start_at: startAt, speaker, text }) => {
    const spoken = stripSpeechTags(text ?? "");
    if (spoken === "") return [];
    return {
      at: startAt ? new Date(startAt * 1000) : null,
      speaker: speaker ?? "",
      text: spoken,
    };
  });

const twoDigits = (value: number) => String(value).padStart(2, "0");

const clockOf = (at: Date) =>
  [at.getHours(), at.getMinutes(), at.getSeconds()].map(twoDigits).join(":");

const dayOf = (at: Date) =>
  [at.getFullYear(), at.getMonth() + 1, at.getDate()].map(twoDigits).join("-");

const textOf = ({ session, transcripts }: TranscriptSource) => {
  const { title, started } = sessionDisplay(session);
  const heading = started ? `${title}\n${started.dateTime}` : title;
  const lines = linesOf(transcripts).map(({ at, speaker, text }) => {
    const time = at ? `[${clockOf(at)}] ` : "";
    const name = speaker ? `${speaker}: ` : "";
    return `${time}${name}${text}`;
  });
  return `${[heading, ...lines].join("\n\n")}\n`;
};

const csvCell = (value: string) => {
  const inert = /^[=+\-@]/.test(value) ? `'${value}` : value;
  return `"${inert.replaceAll('"', '""')}"`;
};

const csvOf = ({ transcripts }: TranscriptSource) => {
  const rows = linesOf(transcripts).map(({ at, speaker, text }) => [
    at ? `${dayOf(at)} ${clockOf(at)}` : "",
    speaker,
    text,
  ]);
  const table = [["Time", "Speaker", "Text"], ...rows]
    .map((row) => `${row.map(csvCell).join(",")}\r\n`)
    .join("");
  return `${EXCEL_UTF8_MARK}${table}`;
};

const FORMATS = {
  txt: { type: "text/plain;charset=utf-8", write: textOf },
  csv: { type: "text/csv;charset=utf-8", write: csvOf },
} satisfies Record<
  TranscriptFormat,
  { type: string; write: (source: TranscriptSource) => string }
>;

export const transcriptFile = ({
  format,
  ...source
}: TranscriptSource & { format: TranscriptFormat }): File => {
  const { type, write } = FORMATS[format];
  const name = sessionDisplay(source.session).title.replace(
    /[\\/:*?"<>|]/g,
    "-",
  );
  return new File([write(source)], `${name}.${format}`, { type });
};
