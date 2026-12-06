const DATA_FIELD = /^data: ?/;

export async function* sseData(
  reader: ReadableStreamDefaultReader<Uint8Array>,
): AsyncGenerator<string> {
  const decoder = new TextDecoder();
  let pending = "";
  while (true) {
    const { done, value } = await reader.read();
    pending += done
      ? decoder.decode()
      : decoder.decode(value, { stream: true });
    const lines = pending.split("\n");
    pending = done ? "" : (lines.pop() ?? "");
    for (const line of lines) {
      const field = line.endsWith("\r") ? line.slice(0, -1) : line;
      const prefix = DATA_FIELD.exec(field);
      if (prefix) yield field.slice(prefix[0].length);
    }
    if (done) return;
  }
}
