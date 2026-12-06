import { describe, expect, test } from "vitest";
import { sseData } from "@/main/llm/sse-data";

const dataOf = async (chunks: string[]): Promise<string[]> => {
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      chunks.forEach((chunk) => controller.enqueue(encoder.encode(chunk)));
      controller.close();
    },
  });
  const data: string[] = [];
  for await (const line of sseData(body.getReader())) data.push(line);
  return data;
};

describe("the data of a server-sent event stream", () => {
  test("is read from lines ending in CRLF without the carriage return", async () => {
    expect(
      await dataOf(['data: {"a":1}\r\n\r\n', "data: [DONE]\r\n\r\n"]),
    ).toEqual(['{"a":1}', "[DONE]"]);
  });

  test("is read from a data: line with no space after the colon", async () => {
    expect(await dataOf(['data:{"a":1}\n\n', "data:[DONE]\n\n"])).toEqual([
      '{"a":1}',
      "[DONE]",
    ]);
  });

  test("includes a last line the stream ends without a newline", async () => {
    expect(await dataOf(['data: {"a":1}\n\n', "data: [DONE]"])).toEqual([
      '{"a":1}',
      "[DONE]",
    ]);
  });

  test("skips lines that carry no data", async () => {
    expect(
      await dataOf([": keep-alive\n", "event: message\n", "data: x\n\n"]),
    ).toEqual(["x"]);
  });
});
