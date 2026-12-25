import type { InvokePayload } from "@/shared/ipc-channels";
import { PCM_FORMAT, SAMPLES_PER_CHUNK } from "@/shared/pcm-format";
import {
  createMicEchoCanceller,
  type MicEchoCanceller,
} from "./echo-reference";
import { log } from "./log";
import { arrayBufferToBase64, base64ToFloat32, float32ToInt16 } from "./pcm";
import pcmCollectorUrl from "./worklet/pcm-collector.ts?worker&url";

export type AudioChunk = InvokePayload["audio:send-mic-audio"];

export type AudioCapture = {
  start(): Promise<void>;
  stop(): void;
  dispose(): void;
};

export type CapturePlatform = "macos" | "linux" | "windows";

export type CaptureMedia = Pick<
  MediaDevices,
  "getUserMedia" | "getDisplayMedia"
>;

export const capturePlatform = ({
  isMacOS,
  isLinux,
}: {
  isMacOS: boolean;
  isLinux: boolean;
}): CapturePlatform => (isMacOS ? "macos" : isLinux ? "linux" : "windows");

const PCM_COLLECTOR = "pcm-collector";
const PCM_MIME_TYPE = `audio/pcm;rate=${PCM_FORMAT.sampleRate}`;

const MIC_CONSTRAINTS = {
  audio: {
    sampleRate: PCM_FORMAT.sampleRate,
    channelCount: PCM_FORMAT.channels,
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true,
  },
  video: false,
} satisfies MediaStreamConstraints;

const UNPROCESSED_MIC_CONSTRAINTS = {
  audio: {
    ...MIC_CONSTRAINTS.audio,
    echoCancellation: false,
    noiseSuppression: false,
    autoGainControl: false,
  },
  video: false,
} satisfies MediaStreamConstraints;

const STOPPED = "Capture stopped before the request";

const SESSION_NOT_ACTIVE =
  "STT sessions not initialized - please wait for initialization to complete";

const toChunk = (samples: ArrayLike<number>): AudioChunk => ({
  data: arrayBufferToBase64(float32ToInt16(samples).buffer),
  mimeType: PCM_MIME_TYPE,
});

type Held = { releases: (() => void)[]; stopped: boolean };

const nothingHeld = (): Held => ({ releases: [], stopped: true });

function hold({ held, release }: { held: Held; release: () => void }): void {
  if (held.stopped) release();
  else held.releases.push(release);
}

function releaseAll(held: Held): void {
  held.stopped = true;
  for (const release of held.releases.splice(0).reverse()) release();
}

async function openStream({
  held,
  request,
}: {
  held: Held;
  request: () => Promise<MediaStream>;
}): Promise<MediaStream> {
  if (held.stopped) throw new Error(STOPPED);
  const stream = await request();
  hold({
    held,
    release: () => {
      for (const track of stream.getTracks()) track.stop();
    },
  });
  return stream;
}

function openContext(held: Held): AudioContext {
  const context = new AudioContext({ sampleRate: PCM_FORMAT.sampleRate });
  hold({ held, release: () => void context.close() });
  return context;
}

function inChunks(
  onChunk: (chunk: Float32Array) => unknown,
): (samples: Float32Array) => Promise<void> {
  const pending: number[] = [];
  return async (samples) => {
    pending.push(...samples);
    while (pending.length >= SAMPLES_PER_CHUNK)
      await onChunk(new Float32Array(pending.splice(0, SAMPLES_PER_CHUNK)));
  };
}

async function collectPcm({
  held,
  context,
  stream,
  onSamples,
}: {
  held: Held;
  context: AudioContext;
  stream: MediaStream;
  onSamples: (samples: Float32Array) => unknown;
}): Promise<void> {
  await context.audioWorklet.addModule(pcmCollectorUrl);
  const source = context.createMediaStreamSource(stream);
  const collector = new AudioWorkletNode(context, PCM_COLLECTOR, {
    numberOfInputs: 1,
    numberOfOutputs: 1,
    outputChannelCount: [1],
  });
  hold({ held, release: () => collector.disconnect() });
  collector.port.onmessage = (event: MessageEvent<unknown>) => {
    if (event.data instanceof Float32Array) void onSamples(event.data);
  };
  source.connect(collector);
  collector.connect(context.destination);
}

export function createAudioCapture({
  platform,
  media,
}: {
  platform: CapturePlatform;
  media: CaptureMedia;
}): AudioCapture {
  let running = nothingHeld();

  let echo: MicEchoCanceller | null = null;
  const stopListening = window.api.events.on({
    channel: "audio:system-audio-data",
    listener: ({ data }) => echo?.addSystemAudio(base64ToFloat32(data)),
  });

  async function processMicWithEchoCancellation({
    held,
    stream,
  }: {
    held: Held;
    stream: MediaStream;
  }): Promise<void> {
    const canceller = createMicEchoCanceller();
    echo = canceller;
    hold({
      held,
      release: () => {
        if (echo === canceller) echo = null;
      },
    });
    const context = openContext(held);
    await context.resume();
    let hadSystemAudio = true;
    await collectPcm({
      held,
      context,
      stream,
      onSamples: (samples) => {
        const chunks = canceller.addMic(samples);
        if (hadSystemAudio && !canceller.hasSystemAudio)
          log.info({ message: "No system audio for the echo canceller" });
        hadSystemAudio = canceller.hasSystemAudio;
        for (const chunk of chunks)
          void window.api.audio.sendMicAudio(toChunk(chunk));
      },
    });
  }

  async function processLinuxMic({
    held,
    stream,
  }: {
    held: Held;
    stream: MediaStream;
  }): Promise<void> {
    await collectPcm({
      held,
      context: openContext(held),
      stream,
      onSamples: inChunks((chunk) =>
        window.api.audio.sendMicAudio(toChunk(chunk)),
      ),
    });
  }

  async function processSystemAudio({
    held,
    stream,
  }: {
    held: Held;
    stream: MediaStream;
  }): Promise<void> {
    await collectPcm({
      held,
      context: openContext(held),
      stream,
      onSamples: inChunks(async (chunk) => {
        try {
          await window.api.audio.sendSystemAudio(toChunk(chunk));
        } catch (error) {
          log.error({
            message: "Failed to send system audio",
            context: { error },
          });
        }
      }),
    });
  }

  async function requireActiveSession(): Promise<void> {
    if (!(await window.api.audio.isSessionActive()))
      throw new Error(SESSION_NOT_ACTIVE);
  }

  async function startMacos(held: Held): Promise<void> {
    await requireActiveSession();
    if (held.stopped) return;
    log.info({ message: "Starting macOS capture with SystemAudioDump" });
    const started = await window.api.audio.startMacosSystemAudio();
    if (!started.success)
      throw new Error(`Failed to start macOS audio capture: ${started.error}`);
    hold({
      held,
      release: () => {
        if (running !== held && !running.stopped) return;
        window.api.audio.stopMacosSystemAudio().catch((error: unknown) => {
          log.error({
            message: "Error stopping macOS audio",
            context: { error },
          });
        });
      },
    });
    try {
      const stream = await openStream({
        held,
        request: () => media.getUserMedia(UNPROCESSED_MIC_CONSTRAINTS),
      });
      log.info({ message: "macOS microphone capture started" });
      await processMicWithEchoCancellation({ held, stream });
    } catch (error) {
      log.warn({
        message: "Failed to get the microphone on macOS",
        context: { error },
      });
    }
    log.info({
      message: "macOS capture started, system audio through SystemAudioDump",
    });
  }

  async function startLinux(held: Held): Promise<void> {
    await requireActiveSession();
    try {
      const stream = await openStream({
        held,
        request: () => media.getUserMedia(MIC_CONSTRAINTS),
      });
      log.info({ message: "Linux microphone capture started" });
      await processLinuxMic({ held, stream });
    } catch (error) {
      log.warn({
        message: "Failed to get microphone access on Linux",
        context: { error },
      });
    }
  }

  async function startWindows(held: Held): Promise<void> {
    log.info({
      message: "Starting Windows capture with native loopback audio",
    });
    await requireActiveSession();
    try {
      const stream = await openStream({
        held,
        request: () => media.getUserMedia(MIC_CONSTRAINTS),
      });
      log.info({ message: "Windows microphone capture started" });
      await processMicWithEchoCancellation({ held, stream });
    } catch (error) {
      log.warn({
        message: "Could not get microphone access on Windows",
        context: { error },
      });
    }
    try {
      const stream = await openStream({
        held,
        request: () => media.getDisplayMedia({ video: true, audio: true }),
      });
      if (stream.getAudioTracks().length === 0)
        throw new Error("No audio track in native loopback stream");
      log.info({ message: "Windows native loopback audio capture started" });
      await processSystemAudio({ held, stream });
    } catch (error) {
      log.error({
        message: "Failed to start Windows native loopback audio",
        context: { error },
      });
    }
  }

  return {
    async start() {
      releaseAll(running);
      const current: Held = { releases: [], stopped: false };
      running = current;
      log.info({
        message: "Session initialized, starting local capture",
        context: { platform },
      });
      try {
        switch (platform) {
          case "macos":
            return await startMacos(current);
          case "linux":
            return await startLinux(current);
          case "windows":
            return await startWindows(current);
        }
      } catch (error) {
        log.error({ message: "Error starting capture", context: { error } });
      }
    },

    stop() {
      log.info({ message: "Session ended, stopping local capture" });
      releaseAll(running);
    },

    dispose() {
      releaseAll(running);
      stopListening();
    },
  };
}
