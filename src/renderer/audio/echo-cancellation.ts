import createAecModule, { type AecModule } from './aec.js';
import { log } from './log';
import { int16Sample, int16ToFloat32 } from './pcm';

// The echo canceller removes the system audio (what the speakers play) from the microphone, so the
// transcript does not hear the other side twice. One canceller per window, created on first use:
// 160-sample frames (10 ms at 16 kHz), a 1600-sample (100 ms) echo tail, 16 kHz, mono.
const FRAME_SIZE = 160;
const FILTER_LENGTH = 1600;
const SAMPLE_RATE = 16000;
const CHANNELS = 1;

export type EchoCanceller = {
    /**
     * The microphone samples with the reference's echo removed, frame by frame. The reference is cut
     * or padded with silence to the microphone's length.
     */
    cancel(args: { mic: Float32Array; reference: Float32Array }): Float32Array;
};

let loading: Promise<EchoCanceller> | null = null;

/** Loads the WASM module and creates the canceller once; later calls get the same one. */
export function loadEchoCanceller(): Promise<EchoCanceller> {
    loading ??= createAecModule().then(module => {
        log.info({ message: 'Echo-cancellation WASM module loaded' });
        return createCanceller(module);
    });
    return loading;
}

// The heap's buffer is read after every allocation: an allocation can grow the WASM memory, which
// replaces the buffer.
const heapBuffer = (module: AecModule): ArrayBufferLike => (module.HEAP16 ?? module.HEAPU8).buffer;

// Copies a frame into WASM memory as 16-bit samples and returns its address.
function writeFrame({ module, frame }: { module: AecModule; frame: Float32Array }): number {
    const pointer = module._malloc(frame.length * 2);
    new Int16Array(heapBuffer(module), pointer, frame.length).set(Int16Array.from(frame, int16Sample));
    return pointer;
}

function createCanceller(module: AecModule): EchoCanceller {
    const cancelEcho = module.cwrap('AecCancelEcho', null, ['number', 'number', 'number', 'number', 'number']);
    const aec = module.cwrap('AecNew', 'number', ['number', 'number', 'number', 'number'])(FRAME_SIZE, FILTER_LENGTH, SAMPLE_RATE, CHANNELS);

    return {
        cancel({ mic, reference }) {
            const aligned = new Float32Array(mic.length);
            aligned.set(reference.subarray(0, Math.min(mic.length, reference.length)));

            // Samples after the last whole frame stay silent (a 1600-sample chunk is 10 whole frames).
            const processed = new Float32Array(mic.length);
            const frames = Math.floor(mic.length / FRAME_SIZE);
            for (let frame = 0; frame < frames; frame++) {
                const offset = frame * FRAME_SIZE;
                const micPointer = writeFrame({ module, frame: mic.subarray(offset, offset + FRAME_SIZE) });
                const echoPointer = writeFrame({ module, frame: aligned.subarray(offset, offset + FRAME_SIZE) });
                const outPointer = module._malloc(FRAME_SIZE * 2);

                cancelEcho(aec, micPointer, echoPointer, outPointer, FRAME_SIZE);
                processed.set(int16ToFloat32(new Int16Array(heapBuffer(module), outPointer, FRAME_SIZE)), offset);

                module._free(micPointer);
                module._free(echoPointer);
                module._free(outPointer);
            }
            return processed;
        },
    };
}
