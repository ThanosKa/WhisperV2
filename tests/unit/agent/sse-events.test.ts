import { describe, expect, test } from "vitest";
import { sseEvents, type SseEvent } from "@/main/agent/sse-events";

const readAll = async (
  chunks: (string | Uint8Array)[],
): Promise<SseEvent[]> => {
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks)
        controller.enqueue(
          typeof chunk === "string" ? encoder.encode(chunk) : chunk,
        );
      controller.close();
    },
  });
  const events: SseEvent[] = [];
  for await (const event of sseEvents(stream.getReader())) events.push(event);
  return events;
};

describe("sseEvents", () => {
  test("reads each event's name and data, several in one chunk", async () => {
    await expect(
      readAll([
        'event: text\ndata: {"delta":"a"}\n\nevent: done\ndata: {}\n\n',
      ]),
    ).resolves.toEqual([
      { event: "text", data: '{"delta":"a"}' },
      { event: "done", data: "{}" },
    ]);
  });

  test("an event split anywhere, even inside a UTF-8 character, arrives whole", async () => {
    const bytes = new TextEncoder().encode(
      'event: text\ndata: {"delta":"Γειά"}\n\n',
    );
    const insideGamma = bytes.indexOf(0xce) + 1;

    await expect(
      readAll([
        bytes.slice(0, 3),
        bytes.slice(3, insideGamma),
        bytes.slice(insideGamma),
      ]),
    ).resolves.toEqual([{ event: "text", data: '{"delta":"Γειά"}' }]);
  });

  test("reads CRLF line ends, joins several data lines, and ignores comments and other fields", async () => {
    await expect(
      readAll([
        ": keep-alive\r\nid: 7\r\nevent: text\r\ndata: one\r\ndata: two\r\n\r\n",
      ]),
    ).resolves.toEqual([{ event: "text", data: "one\ntwo" }]);
  });

  test("an event without a name is a message, and one without data is skipped", async () => {
    await expect(
      readAll(["data: plain\n\nevent: thinking\n\n"]),
    ).resolves.toEqual([{ event: "message", data: "plain" }]);
  });

  test("the last event is read even when the stream ends without its blank line", async () => {
    await expect(readAll(["event: done\ndata: {}"])).resolves.toEqual([
      { event: "done", data: "{}" },
    ]);
  });
});
