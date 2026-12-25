import { describe, expect, it } from "vitest";
import { transcriptFile } from "@/components/activity/transcript-file";
import type { Session, Transcript } from "@/lib/api/types";
import { SessionIdSchema } from "@desktop/shared/session-id";

const SESSION_ID = SessionIdSchema.parse("session-1");
const at = (seconds: number) =>
  Math.floor(new Date(2026, 0, 15, 14, 3, seconds).getTime() / 1000);

const meeting = (title: string | null = "Team Sync"): Session => ({
  id: SESSION_ID,
  uid: "user-1",
  title,
  session_type: "listen",
  started_at: at(0),
  ended_at: at(50),
  updated_at: at(50),
});

const line = (
  text: string,
  { speaker = "Me", start = at(5) }: Partial<LineOptions> = {},
): Transcript => ({
  id: text,
  session_id: SESSION_ID,
  start_at: start,
  end_at: null,
  speaker,
  text,
  lang: null,
  created_at: at(5),
});
type LineOptions = { speaker: string | null; start: number | null };

const textOf = async (file: File) =>
  new TextDecoder("utf-8", { ignoreBOM: true }).decode(
    await file.arrayBuffer(),
  );

const csvRows = async (transcripts: Transcript[]) => {
  const file = transcriptFile({
    session: meeting(),
    transcripts,
    format: "csv",
  });
  return (await textOf(file)).replace("\uFEFF", "").split("\r\n").slice(1, -1);
};

describe("transcriptFile", () => {
  it("writes a text file with the title, the start and one line per speaker turn", async () => {
    const file = transcriptFile({
      session: meeting(),
      transcripts: [
        line("Ξεκινάμε;"),
        line("Yes, go on.", { speaker: "Them", start: at(9) }),
      ],
      format: "txt",
    });

    expect(file.name).toBe("Team Sync.txt");
    const [title, started, ...rest] = (await textOf(file)).split("\n");
    expect(title).toBe("Team Sync");
    expect(started).toContain("Jan 15, 2026");
    expect(rest.join("\n")).toBe(
      "\n[14:03:05] Me: Ξεκινάμε;\n\n[14:03:09] Them: Yes, go on.\n",
    );
  });

  it("writes a CSV that Excel reads as UTF-8, with a header row", async () => {
    const file = transcriptFile({
      session: meeting(),
      transcripts: [line("Ξεκινάμε;")],
      format: "csv",
    });

    expect(file.name).toBe("Team Sync.csv");
    expect(await textOf(file)).toBe(
      '\uFEFF"Time","Speaker","Text"\r\n"2026-01-15 14:03:05","Me","Ξεκινάμε;"\r\n',
    );
  });

  it.each([
    { said: 'He said "ship it", twice', cell: '"He said ""ship it"", twice"' },
    { said: "one\ntwo", cell: '"one\ntwo"' },
    { said: "=1+1", cell: `"'=1+1"` },
    { said: "@home", cell: `"'@home"` },
  ])("keeps $said in one harmless CSV cell", async ({ said, cell }) => {
    expect(await csvRows([line(said)])).toEqual([
      `"2026-01-15 14:03:05","Me",${cell}`,
    ]);
  });

  it("leaves an unknown time or speaker empty", async () => {
    const transcripts = [line("Hello", { speaker: null, start: null })];

    expect(await csvRows(transcripts)).toEqual(['"","","Hello"']);
    const text = await textOf(
      transcriptFile({ session: meeting(), transcripts, format: "txt" }),
    );
    expect(text.endsWith("\n\nHello\n")).toBe(true);
  });

  it("drops the speech engine's marks and the lines that hold nothing else", async () => {
    expect(await csvRows([line("Done.<end>"), line("<noise>")])).toEqual([
      '"2026-01-15 14:03:05","Me","Done."',
    ]);
  });

  it("names the file without characters a file system refuses", () => {
    const file = transcriptFile({
      session: meeting("Q1/Q2: plan?"),
      transcripts: [line("Hello")],
      format: "txt",
    });

    expect(file.name).toBe("Q1-Q2- plan-.txt");
  });
});
