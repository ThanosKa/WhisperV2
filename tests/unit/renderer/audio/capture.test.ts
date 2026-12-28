import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
  createAudioCapture,
  type AudioChunk,
  type CaptureMedia,
  type CapturePlatform,
} from "@/renderer/audio/capture";
import { log } from "@/renderer/audio/log";

class FakeTrack {
  stopped = false;
  constructor(readonly kind: "audio" | "video") {}
  stop(): void {
    this.stopped = true;
  }
}

class FakeStream {
  constructor(readonly tracks: FakeTrack[]) {}
  getTracks(): FakeTrack[] {
    return this.tracks;
  }
  getAudioTracks(): FakeTrack[] {
    return this.tracks.filter((track) => track.kind === "audio");
  }
}

class FakeWorkletNode {
  input: FakeStream | null = null;
  port: { onmessage: ((event: { data: unknown }) => void) | null } = {
    onmessage: null,
  };
  connect(): void {}
  disconnect(): void {}
}

class FakeAudioContext {
  readonly sampleRate: number;
  state: "running" | "closed" = "running";
  readonly destination = {};
  readonly audioWorklet = { addModule: async () => undefined };
  constructor(options: { sampleRate: number }) {
    this.sampleRate = options.sampleRate;
    world.contexts.push(this);
  }
  async resume(): Promise<void> {}
  async close(): Promise<void> {
    this.state = "closed";
  }
  createMediaStreamSource(stream: FakeStream) {
    return {
      connect: (node: FakeWorkletNode) => {
        node.input = stream;
      },
    };
  }
}

class RecordingWorkletNode extends FakeWorkletNode {
  constructor() {
    super();
    world.nodes.push(this);
  }
}

type Deferred<T> = { promise: Promise<T>; resolve: (value: T) => void };

function deferred<T>(): Deferred<T> {
  let resolve: (value: T) => void = () => undefined;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

const world = {
  tracks: [] as FakeTrack[],
  contexts: [] as FakeAudioContext[],
  nodes: [] as FakeWorkletNode[],
  micStreams: [] as FakeStream[],
  displayStreams: [] as FakeStream[],
  userMediaRequests: [] as MediaStreamConstraints[],
  displayMediaRequests: [] as (DisplayMediaStreamOptions | undefined)[],
  micGate: null as Deferred<void> | null,
  sessionGate: null as Deferred<void> | null,
  macosGate: null as Deferred<void> | null,
  displayTracks: ["video", "audio"] as ("audio" | "video")[],
  sessionActive: true,
  macosStart: { success: true, error: null } as {
    success: boolean;
    error: string | null;
  },
  macosStarts: 0,
  macosStops: 0,
  sentMic: [] as AudioChunk[],
  sentSystem: [] as AudioChunk[],
  listeners: new Map<string, (payload: { data: string }) => void>(),
};

function handOut(kinds: ("audio" | "video")[]): FakeStream {
  const tracks = kinds.map((kind) => new FakeTrack(kind));
  world.tracks.push(...tracks);
  return new FakeStream(tracks);
}

const media: CaptureMedia = {
  getUserMedia: async (constraints) => {
    world.userMediaRequests.push(constraints ?? {});
    await world.micGate?.promise;
    const stream = handOut(["audio"]);
    world.micStreams.push(stream);
    return stream as unknown as MediaStream;
  },
  getDisplayMedia: async (options) => {
    world.displayMediaRequests.push(options);
    const stream = handOut(world.displayTracks);
    world.displayStreams.push(stream);
    return stream as unknown as MediaStream;
  },
};

const api = {
  audio: {
    isSessionActive: async () => {
      await world.sessionGate?.promise;
      return world.sessionActive;
    },
    startMacosSystemAudio: async () => {
      world.macosStarts += 1;
      await world.macosGate?.promise;
      return world.macosStart;
    },
    stopMacosSystemAudio: async () => {
      world.macosStops += 1;
      return { success: true };
    },
    sendMicAudio: async (chunk: AudioChunk) => {
      world.sentMic.push(chunk);
      return { success: true };
    },
    sendSystemAudio: async (chunk: AudioChunk) => {
      world.sentSystem.push(chunk);
      return { success: true };
    },
  },
  events: {
    on: ({
      channel,
      listener,
    }: {
      channel: string;
      listener: (payload: { data: string }) => void;
    }) => {
      world.listeners.set(channel, listener);
      return () => world.listeners.delete(channel);
    },
  },
};

beforeEach(() => {
  world.tracks = [];
  world.contexts = [];
  world.nodes = [];
  world.micStreams = [];
  world.displayStreams = [];
  world.userMediaRequests = [];
  world.displayMediaRequests = [];
  world.micGate = null;
  world.sessionGate = null;
  world.macosGate = null;
  world.displayTracks = ["video", "audio"];
  world.sessionActive = true;
  world.macosStart = { success: true, error: null };
  world.macosStarts = 0;
  world.macosStops = 0;
  world.sentMic = [];
  world.sentSystem = [];
  world.listeners.clear();
  vi.stubGlobal("window", { api });
  vi.stubGlobal("AudioContext", FakeAudioContext);
  vi.stubGlobal("AudioWorkletNode", RecordingWorkletNode);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

function emit({
  stream,
  samples,
}: {
  stream: FakeStream | undefined;
  samples: Float32Array;
}): void {
  const node = world.nodes.find((candidate) => candidate.input === stream);
  if (!node?.port.onmessage) throw new Error("no collector on that stream");
  node.port.onmessage({ data: samples });
}

const constant = ({ length, value }: { length: number; value: number }) =>
  new Float32Array(length).fill(value);

const decodedBytes = (chunk: AudioChunk | undefined) =>
  atob(chunk?.data ?? "").length;

const HALF_SCALE_INT16 = Math.trunc(0.5 * 0x7fff);

const halfScaleChunk = () =>
  btoa(
    String.fromCharCode(
      ...new Uint8Array(new Int16Array(1600).fill(HALF_SCALE_INT16).buffer),
    ),
  );

function expectEverythingReleased(): void {
  expect(world.tracks.length).toBeGreaterThan(0);
  expect(world.tracks.filter((track) => !track.stopped)).toEqual([]);
  expect(world.contexts.length).toBeGreaterThan(0);
  expect(world.contexts.map((context) => context.state)).not.toContain(
    "running",
  );
}

const capture = (platform: CapturePlatform) =>
  createAudioCapture({ platform, media });

describe("Linux", () => {
  test("Stop releases the microphone: every track is stopped and every audio context closed", async () => {
    const linux = capture("linux");
    await linux.start();
    expect(world.micStreams).toHaveLength(1);

    linux.stop();
    await settle();

    expectEverythingReleased();
  });

  test("asks only for the microphone, never to share the screen", async () => {
    await capture("linux").start();

    expect(world.userMediaRequests).toHaveLength(1);
    expect(world.displayMediaRequests).toEqual([]);
  });

  test("sends the microphone to main as 100 ms chunks of 16 kHz mono PCM, without echo cancelling", async () => {
    await capture("linux").start();

    emit({
      stream: world.micStreams[0],
      samples: constant({ length: 1600, value: 0.5 }),
    });
    await settle();

    expect(world.sentMic).toEqual([
      { data: halfScaleChunk(), mimeType: "audio/pcm;rate=16000" },
    ]);
    expect(world.sentSystem).toEqual([]);
  });
});

describe("macOS", () => {
  test("starts SystemAudioDump through main, asks only for the microphone, and Stop releases everything and stops SystemAudioDump", async () => {
    const macos = capture("macos");
    await macos.start();

    expect(world.macosStarts).toBe(1);
    expect(world.userMediaRequests).toEqual([
      {
        audio: {
          sampleRate: 16000,
          channelCount: 1,
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
        video: false,
      },
    ]);
    expect(world.displayMediaRequests).toEqual([]);
    expect(world.contexts.map((context) => context.sampleRate)).toEqual([
      16000,
    ]);

    macos.stop();
    await settle();

    expectEverythingReleased();
    expect(world.macosStops).toBe(1);
  });

  test("sends the microphone unchanged until system audio arrives, then holds each 100 ms chunk until the system audio it is cancelled against has arrived", async () => {
    await capture("macos").start();
    const mic = world.micStreams[0];
    const tenthOfSecond = () => {
      emit({ stream: mic, samples: constant({ length: 1600, value: 0.5 }) });
      world.listeners.get("audio:system-audio-data")?.({
        data: halfScaleChunk(),
      });
    };

    tenthOfSecond();
    tenthOfSecond();
    tenthOfSecond();
    await settle();
    expect(world.sentMic).toEqual([
      { data: halfScaleChunk(), mimeType: "audio/pcm;rate=16000" },
    ]);

    tenthOfSecond();
    await settle();
    expect(world.sentMic).toHaveLength(2);
    expect(world.sentMic[1]).not.toEqual(world.sentMic[0]);
    expect(decodedBytes(world.sentMic[1])).toBe(3200);
    expect(world.sentSystem).toEqual([]);
  });

  test("logs once per stretch without system audio, not once per chunk", async () => {
    const info = vi.spyOn(log, "info").mockImplementation(() => {});
    await capture("macos").start();
    const mic = world.micStreams[0];
    const noSystemAudio = () =>
      info.mock.calls.filter(([line]) =>
        line.message.startsWith("No system audio"),
      ).length;
    const micOnly = (chunks: number) => {
      for (let chunk = 0; chunk < chunks; chunk++)
        emit({ stream: mic, samples: constant({ length: 1600, value: 0 }) });
    };

    micOnly(10);
    expect(noSystemAudio()).toBe(1);

    world.listeners.get("audio:system-audio-data")?.({
      data: halfScaleChunk(),
    });
    micOnly(1);
    expect(noSystemAudio()).toBe(1);

    micOnly(10);
    expect(noSystemAudio()).toBe(2);
  });

  test("Stop while main is asked whether Listen is on starts no SystemAudioDump", async () => {
    world.sessionGate = deferred<void>();
    const macos = capture("macos");
    const starting = macos.start();

    macos.stop();
    world.sessionGate.resolve();
    await starting;

    expect(world.macosStarts).toBe(0);
    expect(world.userMediaRequests).toEqual([]);
  });

  test("an old Start that finishes after Stop and a new Start does not stop the new SystemAudioDump", async () => {
    const firstDump = deferred<void>();
    world.macosGate = firstDump;
    const macos = capture("macos");
    const first = macos.start();
    await vi.waitFor(() => expect(world.macosStarts).toBe(1));

    macos.stop();
    world.macosGate = null;
    await macos.start();
    firstDump.resolve();
    await first;
    await settle();

    expect(world.macosStarts).toBe(2);
    expect(world.macosStops).toBe(0);

    macos.stop();
    await settle();
    expect(world.macosStops).toBe(1);
  });

  test("Stop twice stops SystemAudioDump once", async () => {
    const macos = capture("macos");
    await macos.start();

    macos.stop();
    macos.stop();
    await settle();

    expect(world.macosStops).toBe(1);
  });

  test("closing the Listen window releases what a running capture holds", async () => {
    const macos = capture("macos");
    await macos.start();

    macos.dispose();
    await settle();

    expectEverythingReleased();
    expect(world.macosStops).toBe(1);
  });

  test("when SystemAudioDump does not start, asks main once and opens no microphone", async () => {
    world.macosStart = { success: false, error: "spawn failed" };

    await capture("macos").start();

    expect(world.macosStarts).toBe(1);
    expect(world.userMediaRequests).toEqual([]);
  });
});

describe("Windows", () => {
  test("opens the microphone and the loopback stream, sends each on its own channel, and Stop releases every track and context", async () => {
    const windows = capture("windows");
    await windows.start();

    expect(world.displayMediaRequests).toEqual([{ video: true, audio: true }]);
    emit({
      stream: world.micStreams[0],
      samples: constant({ length: 1600, value: 0.5 }),
    });
    emit({
      stream: world.displayStreams[0],
      samples: constant({ length: 1600, value: 0.5 }),
    });
    await settle();

    expect(world.sentMic).toHaveLength(1);
    expect(world.sentSystem).toEqual([
      { data: halfScaleChunk(), mimeType: "audio/pcm;rate=16000" },
    ]);

    windows.stop();
    await settle();

    expectEverythingReleased();
    expect(world.macosStops).toBe(0);
  });

  test("a loopback stream with no audio still releases its video track on Stop, and the microphone keeps working", async () => {
    world.displayTracks = ["video"];
    const windows = capture("windows");
    await windows.start();

    emit({
      stream: world.micStreams[0],
      samples: constant({ length: 1600, value: 0.5 }),
    });
    await settle();
    expect(world.sentMic).toHaveLength(1);

    windows.stop();
    await settle();

    expectEverythingReleased();
  });
});

describe.each(["macos", "windows", "linux"] as const)("%s", (platform) => {
  test("opens nothing while main has no listening session", async () => {
    world.sessionActive = false;

    await capture(platform).start();

    expect(world.userMediaRequests).toEqual([]);
    expect(world.displayMediaRequests).toEqual([]);
    expect(world.macosStarts).toBe(0);
  });

  test("Stop while the microphone prompt is open releases the microphone once it is granted", async () => {
    world.micGate = deferred<void>();
    const running = capture(platform);
    const starting = running.start();
    await vi.waitFor(() => expect(world.userMediaRequests).toHaveLength(1));

    running.stop();
    world.micGate.resolve();
    await starting;
    await settle();

    expect(world.micStreams).toHaveLength(1);
    expect(world.tracks.filter((track) => !track.stopped)).toEqual([]);
    expect(world.contexts.map((context) => context.state)).not.toContain(
      "running",
    );
  });

  test("Start twice then Stop releases what both Starts opened", async () => {
    const running = capture(platform);
    const first = running.start();
    const second = running.start();
    running.stop();
    await Promise.all([first, second]);
    await settle();

    expect(world.tracks.filter((track) => !track.stopped)).toEqual([]);
    expect(world.contexts.map((context) => context.state)).not.toContain(
      "running",
    );
  });

  test("Start after Stop opens fresh resources, and the next Stop releases them too", async () => {
    const running = capture(platform);
    await running.start();
    running.stop();
    await running.start();
    expect(world.micStreams).toHaveLength(2);

    running.stop();
    await settle();

    expectEverythingReleased();
  });

  test("a chunk waits until it holds 1600 samples", async () => {
    await capture(platform).start();
    const mic = world.micStreams[0];

    emit({ stream: mic, samples: constant({ length: 1000, value: 0.5 }) });
    await settle();
    expect(world.sentMic).toEqual([]);

    emit({ stream: mic, samples: constant({ length: 700, value: 0.5 }) });
    await settle();
    expect(world.sentMic.map(decodedBytes)).toEqual([3200]);
  });
});
