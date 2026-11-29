import type { InvokeArgs } from '../../shared/ipc';
import { loadEchoCanceller } from './echo-cancellation';
import { log } from './log';
import { arrayBufferToBase64, base64ToFloat32, float32ToInt16 } from './pcm';

// Audio capture for the listen window: the microphone, and the system audio (what the speakers play),
// sent to main in chunks for the transcript. Plain TypeScript, no UI: the listen window creates one
// capture and starts and stops it when main sends `change-listen-capture-state`.
//
// What it sends main, through `window.api.audio`: 100 ms chunks (1600 samples) of 16 kHz mono 16-bit
// PCM, as base64, with the mime type `audio/pcm;rate=16000`.
// - macOS: the microphone, with main's system audio (from the SystemAudioDump helper, which main
//   starts here and sends back as `system-audio-data`) removed by the echo canceller. Main sends the
//   system audio to the relay itself.
// - Windows: the microphone, echo-cancelled the same way, and the system audio from Electron's
//   loopback (`getDisplayMedia`), sent with `sendSystemAudio`.
// - Linux: the microphone only, not echo-cancelled; the screen stream is opened but not used.

export type AudioChunk = InvokeArgs['listen:sendMicAudio'][0];

export type AudioCapture = {
    /** Starts capture for this platform. Never rejects: a failure is logged, and capture runs with what started. */
    start(): Promise<void>;
    /** Stops capture and releases the microphone, the streams and (macOS) the system-audio helper. */
    stop(): void;
    /** Stops listening to main's system audio. A disposed capture is not started again. */
    dispose(): void;
};

const SAMPLE_RATE = 16000;
const SAMPLES_PER_CHUNK = SAMPLE_RATE * 0.1;
const BUFFER_SIZE = 4096;
const PCM_MIME_TYPE = 'audio/pcm;rate=16000';

const MIC_CONSTRAINTS = {
    audio: { sampleRate: SAMPLE_RATE, channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    video: false,
} satisfies MediaStreamConstraints;

const SESSION_NOT_ACTIVE = 'STT sessions not initialized - please wait for initialization to complete';

type Platform = 'macos' | 'linux' | 'windows';

const currentPlatform = (): Platform => (window.api.platform.isMacOS ? 'macos' : window.api.platform.isLinux ? 'linux' : 'windows');

const toChunk = (samples: ArrayLike<number>): AudioChunk => ({ data: arrayBufferToBase64(float32ToInt16(samples).buffer), mimeType: PCM_MIME_TYPE });

// What a running capture holds, released by `stop`.
type Resources = {
    micStream: MediaStream | null;
    micContext: AudioContext | null;
    micProcessor: ScriptProcessorNode | null;
    displayStream: MediaStream | null;
    systemContext: AudioContext | null;
    systemProcessor: ScriptProcessorNode | null;
};

const noResources = (): Resources => ({
    micStream: null,
    micContext: null,
    micProcessor: null,
    displayStream: null,
    systemContext: null,
    systemProcessor: null,
});

export function createAudioCapture(): AudioCapture {
    const platform = currentPlatform();
    const held = noResources();

    // The latest system audio main sent: the echo canceller's reference for each microphone chunk.
    let latestSystemAudio: string | null = null;
    const stopListening = window.api.events.on({
        channel: 'system-audio-data',
        listener: ({ data }) => {
            latestSystemAudio = data;
        },
    });

    // macOS and Windows: the microphone, echo-cancelled against the latest system audio.
    async function processMicWithEchoCancellation(micStream: MediaStream): Promise<void> {
        const canceller = await loadEchoCanceller();
        const context = new AudioContext({ sampleRate: SAMPLE_RATE });
        await context.resume();
        const source = context.createMediaStreamSource(micStream);
        const processor = context.createScriptProcessor(BUFFER_SIZE, 1, 1);

        const pending: number[] = [];
        processor.onaudioprocess = event => {
            pending.push(...event.inputBuffer.getChannelData(0));
            while (pending.length >= SAMPLES_PER_CHUNK) {
                let chunk: Float32Array = new Float32Array(pending.splice(0, SAMPLES_PER_CHUNK));
                if (latestSystemAudio !== null) {
                    chunk = canceller.cancel({ mic: chunk, reference: base64ToFloat32(latestSystemAudio) });
                } else {
                    log.info({ message: 'No system audio for the echo canceller yet' });
                }
                void window.api.audio.sendMicAudio(toChunk(chunk));
            }
        };

        source.connect(processor);
        processor.connect(context.destination);
        held.micContext = context;
        held.micProcessor = processor;
    }

    // Linux: the microphone as it is. Its stream and context are not held, so `stop` disconnects the
    // processor only, as before the move to TypeScript (see ticket 07's comments).
    function processLinuxMic(micStream: MediaStream): void {
        const context = new AudioContext({ sampleRate: SAMPLE_RATE });
        const source = context.createMediaStreamSource(micStream);
        const processor = context.createScriptProcessor(BUFFER_SIZE, 1, 1);

        const pending: number[] = [];
        processor.onaudioprocess = async event => {
            pending.push(...event.inputBuffer.getChannelData(0));
            while (pending.length >= SAMPLES_PER_CHUNK) {
                await window.api.audio.sendMicAudio(toChunk(pending.splice(0, SAMPLES_PER_CHUNK)));
            }
        };

        source.connect(processor);
        processor.connect(context.destination);
        held.micProcessor = processor;
    }

    // Windows: the system audio from Electron's loopback stream.
    function processSystemAudio(systemStream: MediaStream): void {
        const context = new AudioContext({ sampleRate: SAMPLE_RATE });
        const source = context.createMediaStreamSource(systemStream);
        const processor = context.createScriptProcessor(BUFFER_SIZE, 1, 1);

        const pending: number[] = [];
        processor.onaudioprocess = async event => {
            const input = event.inputBuffer.getChannelData(0);
            if (input.length === 0) return;
            pending.push(...input);
            while (pending.length >= SAMPLES_PER_CHUNK) {
                const chunk = toChunk(pending.splice(0, SAMPLES_PER_CHUNK));
                try {
                    await window.api.audio.sendSystemAudio(chunk);
                } catch (error) {
                    log.error({ message: 'Failed to send system audio', context: { error } });
                }
            }
        };

        source.connect(processor);
        processor.connect(context.destination);
        held.systemContext = context;
        held.systemProcessor = processor;
    }

    async function requireActiveSession(): Promise<void> {
        if (!(await window.api.audio.isSessionActive())) throw new Error(SESSION_NOT_ACTIVE);
    }

    // The helper may still run from an earlier session: then it is stopped and started once more.
    async function startMacosSystemAudio(): Promise<void> {
        const started = await window.api.audio.startMacosSystemAudio();
        if (started.success) return;
        log.warn({ message: 'macOS system audio did not start', context: { error: started.error } });
        if (started.error !== 'already_running') throw new Error(`Failed to start macOS audio capture: ${started.error}`);

        await window.api.audio.stopMacosSystemAudio();
        await new Promise(resolve => setTimeout(resolve, 500));
        const retried = await window.api.audio.startMacosSystemAudio();
        if (!retried.success) throw new Error(`Retry failed: ${retried.error}`);
    }

    async function startMacos(): Promise<void> {
        await requireActiveSession();
        log.info({ message: 'Starting macOS capture with SystemAudioDump' });
        await startMacosSystemAudio();
        try {
            held.micStream = await navigator.mediaDevices.getUserMedia(MIC_CONSTRAINTS);
            log.info({ message: 'macOS microphone capture started' });
            await processMicWithEchoCancellation(held.micStream);
        } catch (error) {
            log.warn({ message: 'Failed to get the microphone on macOS', context: { error } });
        }
        log.info({ message: 'macOS capture started, system audio through SystemAudioDump' });
    }

    async function startLinux(): Promise<void> {
        await requireActiveSession();
        held.displayStream = await navigator.mediaDevices.getDisplayMedia({
            video: { frameRate: 1, width: { ideal: 1920 }, height: { ideal: 1080 } },
            audio: false,
        });
        try {
            const micStream = await navigator.mediaDevices.getUserMedia(MIC_CONSTRAINTS);
            log.info({ message: 'Linux microphone capture started' });
            processLinuxMic(micStream);
        } catch (error) {
            log.warn({ message: 'Failed to get microphone access on Linux', context: { error } });
        }
        log.info({ message: 'Linux screen capture started' });
    }

    async function startWindows(): Promise<void> {
        log.info({ message: 'Starting Windows capture with native loopback audio' });
        await requireActiveSession();
        try {
            held.micStream = await navigator.mediaDevices.getUserMedia(MIC_CONSTRAINTS);
            log.info({ message: 'Windows microphone capture started' });
            await processMicWithEchoCancellation(held.micStream);
        } catch (error) {
            log.warn({ message: 'Could not get microphone access on Windows', context: { error } });
        }
        try {
            // Main answers this request with the native loopback audio (src/main/listen/audioSources.ts).
            held.displayStream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
            if (held.displayStream.getAudioTracks().length === 0) throw new Error('No audio track in native loopback stream');
            log.info({ message: 'Windows native loopback audio capture started' });
            processSystemAudio(held.displayStream);
        } catch (error) {
            log.error({ message: 'Failed to start Windows native loopback audio', context: { error } });
        }
    }

    return {
        async start() {
            log.info({ message: 'Session initialized, starting local capture', context: { platform } });
            try {
                switch (platform) {
                    case 'macos':
                        return await startMacos();
                    case 'linux':
                        return await startLinux();
                    case 'windows':
                        return await startWindows();
                }
            } catch (error) {
                log.error({ message: 'Error starting capture', context: { error } });
            }
        },

        stop() {
            log.info({ message: 'Session ended, stopping local capture' });
            held.micProcessor?.disconnect();
            held.micProcessor = null;
            void held.micContext?.close();
            held.micContext = null;
            held.systemProcessor?.disconnect();
            held.systemProcessor = null;
            void held.systemContext?.close();
            held.systemContext = null;
            for (const track of held.displayStream?.getTracks() ?? []) track.stop();
            held.displayStream = null;
            for (const track of held.micStream?.getTracks() ?? []) track.stop();
            held.micStream = null;

            if (platform === 'macos') {
                window.api.audio.stopMacosSystemAudio().catch((error: unknown) => {
                    log.error({ message: 'Error stopping macOS audio', context: { error } });
                });
            }
        },

        dispose() {
            stopListening();
        },
    };
}
