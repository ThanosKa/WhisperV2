import { spawn, type ChildProcessByStdio } from "child_process";
import type { Readable } from "stream";
import { logger } from "@/main/logger/logger";
import { PCM_FORMAT } from "@/shared/pcm-format";
import type { SystemAudioCapture } from "./audio-streams";

const log = logger.child({ module: "SystemAudioDump" });

const BYTES_PER_SAMPLE = 2;
const DUMP_CHANNELS = 2;
const CHUNK_BYTES =
  (PCM_FORMAT.sampleRate *
    BYTES_PER_SAMPLE *
    DUMP_CHANNELS *
    PCM_FORMAT.chunkMs) /
  1000;
const KILL_TIMEOUT_MS = 2000;

type SystemAudioProcess = ChildProcessByStdio<null, Readable, Readable>;

function stereoToMono(stereo: Buffer): Buffer {
  const samples = stereo.length / 4;
  const mono = Buffer.alloc(samples * 2);
  for (let i = 0; i < samples; i++) {
    mono.writeInt16LE(stereo.readInt16LE(i * 4), i * 2);
  }
  return mono;
}

function killExistingSystemAudioDump(): Promise<void> {
  return new Promise((resolve) => {
    log.info("Checking for existing SystemAudioDump processes");
    const killProc = spawn("pkill", ["-f", "SystemAudioDump"], {
      stdio: "ignore",
    });
    killProc.on("close", (code) => {
      log.info(
        code === 0
          ? "Killed existing SystemAudioDump processes"
          : "No existing SystemAudioDump processes found",
      );
      resolve();
    });
    killProc.on("error", (err) => {
      log.info(
        { err },
        "Error checking for existing SystemAudioDump processes (this is normal)",
      );
      resolve();
    });
    setTimeout(() => {
      killProc.kill();
      resolve();
    }, KILL_TIMEOUT_MS);
  });
}

export function createSystemAudioDump({
  path,
}: {
  path: () => string;
}): SystemAudioCapture {
  let proc: SystemAudioProcess | null = null;

  const stop = (): void => {
    if (!proc) return;
    log.info("Stopping SystemAudioDump");
    proc.kill("SIGTERM");
    proc = null;
  };

  const start: SystemAudioCapture["start"] = async ({
    onAudio,
    stillWanted,
  }) => {
    if (process.platform !== "darwin") return false;
    await killExistingSystemAudioDump();
    if (!stillWanted()) return false;

    const binary = path();
    log.info(
      { systemAudioPath: binary },
      'Starting macOS audio capture for "Them"',
    );
    const started = spawn(binary, [], { stdio: ["ignore", "pipe", "pipe"] });
    proc = started;
    if (!started.pid) {
      log.error({ systemAudioPath: binary }, "Failed to start SystemAudioDump");
      return false;
    }
    log.info({ pid: started.pid }, "SystemAudioDump started");

    let pending = Buffer.alloc(0);
    started.stdout.on("data", (data: Buffer) => {
      pending = Buffer.concat([pending, data]);
      while (pending.length >= CHUNK_BYTES) {
        const chunk = pending.subarray(0, CHUNK_BYTES);
        pending = pending.subarray(CHUNK_BYTES);
        onAudio(stereoToMono(chunk).toString("base64"));
      }
    });
    started.stderr.on("data", (data: Buffer) => {
      log.error({ stderr: data.toString() }, "SystemAudioDump stderr");
    });
    started.on("close", (code) => {
      log.info({ code }, "SystemAudioDump process closed");
      if (proc === started) proc = null;
    });
    started.on("error", (err) => {
      log.error({ err }, "SystemAudioDump process error");
      if (proc === started) proc = null;
    });
    return true;
  };

  return { start, stop };
}
