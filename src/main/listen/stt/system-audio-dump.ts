import { spawn, type ChildProcessByStdio } from "child_process";
import type { Readable } from "stream";
import { logger } from "@/main/logger/logger";
import { PCM_FORMAT, SAMPLES_PER_CHUNK } from "@/shared/pcm-format";
import type { SystemAudioCapture } from "./audio-streams";

const log = logger.child({ module: "system-audio-dump" });

const BYTES_PER_SAMPLE = 2;
const CHUNK_BYTES = SAMPLES_PER_CHUNK * PCM_FORMAT.channels * BYTES_PER_SAMPLE;

type Dump = ChildProcessByStdio<null, Readable, Readable>;

const chunked = (onChunk: (base64: string) => void) => {
  let carry = Buffer.alloc(0);
  return (data: Buffer): void => {
    const bytes = carry.length > 0 ? Buffer.concat([carry, data]) : data;
    let offset = 0;
    for (; offset + CHUNK_BYTES <= bytes.length; offset += CHUNK_BYTES) {
      onChunk(bytes.toString("base64", offset, offset + CHUNK_BYTES));
    }
    carry = Buffer.from(bytes.subarray(offset));
  };
};

export function createSystemAudioDump({
  path,
}: {
  path: () => string;
}): SystemAudioCapture {
  let running: Dump | null = null;

  const stop = (): void => {
    const dump = running;
    running = null;
    if (dump) {
      log.info({ pid: dump.pid }, "Stopping SystemAudioDump");
      dump.kill("SIGTERM");
    }
  };

  const start: SystemAudioCapture["start"] = ({ onAudio }) => {
    if (process.platform !== "darwin") return Promise.resolve(false);
    stop();

    const binary = path();
    const dump = spawn(binary, [], { stdio: ["ignore", "pipe", "pipe"] });
    dump.on("error", (err) => {
      log.error({ err, binary }, "SystemAudioDump failed");
      if (running === dump) running = null;
    });
    if (dump.pid === undefined) return Promise.resolve(false);

    running = dump;
    log.info({ pid: dump.pid, binary }, "SystemAudioDump started");
    dump.stdout.on("data", chunked(onAudio));
    dump.stderr.on("data", (data: Buffer) => {
      log.error({ pid: dump.pid, stderr: data.toString() }, "SystemAudioDump");
    });
    dump.on("close", (code, signal) => {
      log.info({ pid: dump.pid, code, signal }, "SystemAudioDump exited");
      if (running === dump) running = null;
    });
    return Promise.resolve(true);
  };

  return { start, stop };
}
