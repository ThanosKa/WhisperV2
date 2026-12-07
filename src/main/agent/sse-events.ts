export type SseEvent = { event: string; data: string };

const FIELD = /^([^:]*)(?::\s?(.*))?$/;

export async function* sseEvents(
  reader: ReadableStreamDefaultReader<Uint8Array>,
): AsyncGenerator<SseEvent> {
  const decoder = new TextDecoder();
  let pending = "";
  let event = "";
  let data: string[] = [];
  while (true) {
    const { done, value } = await reader.read();
    pending += done
      ? decoder.decode()
      : decoder.decode(value, { stream: true });
    const lines = pending.split("\n");
    pending = done ? "" : (lines.pop() ?? "");
    for (const raw of lines) {
      const line = raw.endsWith("\r") ? raw.slice(0, -1) : raw;
      if (line === "") {
        if (data.length > 0)
          yield { event: event || "message", data: data.join("\n") };
        event = "";
        data = [];
        continue;
      }
      const [, name, field = ""] = FIELD.exec(line) ?? [];
      if (name === "event") event = field;
      else if (name === "data") data.push(field);
    }
    if (done) {
      if (data.length > 0)
        yield { event: event || "message", data: data.join("\n") };
      return;
    }
  }
}
