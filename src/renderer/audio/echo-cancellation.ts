import createAecModule, {
  type AecModule,
} from "@/renderer/listen/audioCore/aec.js";
import { log } from "./log";
import { int16Sample, int16ToFloat32 } from "./pcm";

const FRAME_SIZE = 160;
const FILTER_LENGTH = 1600;
const SAMPLE_RATE = 16000;
const CHANNELS = 1;

export type EchoCanceller = {
  cancel(args: { mic: Float32Array; reference: Float32Array }): Float32Array;
};

let loading: Promise<EchoCanceller> | null = null;

/** Loads the WASM module and creates the canceller once; later calls get the same one. */
export function loadEchoCanceller(): Promise<EchoCanceller> {
  loading ??= createAecModule().then((module) => {
    log.info({ message: "Echo-cancellation WASM module loaded" });
    return createCanceller(module);
  });
  return loading;
}

const heapBuffer = (module: AecModule): ArrayBufferLike =>
  (module.HEAP16 ?? module.HEAPU8).buffer;

function writeFrame({
  module,
  frame,
}: {
  module: AecModule;
  frame: Float32Array;
}): number {
  const pointer = module._malloc(frame.length * 2);
  new Int16Array(heapBuffer(module), pointer, frame.length).set(
    Int16Array.from(frame, int16Sample),
  );
  return pointer;
}

function createCanceller(module: AecModule): EchoCanceller {
  const cancelEcho = module.cwrap("AecCancelEcho", null, [
    "number",
    "number",
    "number",
    "number",
    "number",
  ]);
  const aec = module.cwrap("AecNew", "number", [
    "number",
    "number",
    "number",
    "number",
  ])(FRAME_SIZE, FILTER_LENGTH, SAMPLE_RATE, CHANNELS);

  return {
    cancel({ mic, reference }) {
      const aligned = new Float32Array(mic.length);
      aligned.set(
        reference.subarray(0, Math.min(mic.length, reference.length)),
      );

      const processed = new Float32Array(mic.length);
      const frames = Math.floor(mic.length / FRAME_SIZE);
      for (let frame = 0; frame < frames; frame++) {
        const offset = frame * FRAME_SIZE;
        const micPointer = writeFrame({
          module,
          frame: mic.subarray(offset, offset + FRAME_SIZE),
        });
        const echoPointer = writeFrame({
          module,
          frame: aligned.subarray(offset, offset + FRAME_SIZE),
        });
        const outPointer = module._malloc(FRAME_SIZE * 2);

        cancelEcho(aec, micPointer, echoPointer, outPointer, FRAME_SIZE);
        processed.set(
          int16ToFloat32(
            new Int16Array(heapBuffer(module), outPointer, FRAME_SIZE),
          ),
          offset,
        );

        module._free(micPointer);
        module._free(echoPointer);
        module._free(outPointer);
      }
      return processed;
    },
  };
}
