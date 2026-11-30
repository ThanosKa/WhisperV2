import type { InvokeArgs } from '@/shared/ipc';
import { loadEchoCanceller } from './echo-cancellation';
import { log } from './log';
import { arrayBufferToBase64, base64ToFloat32, float32ToInt16 } from './pcm';
import pcmCollectorUrl from './pcm-collector.worklet.js?url&no-inline';


export type AudioChunk = InvokeArgs['listen:sendMicAudio'][0];

export type AudioCapture = {
    start(): Promise<void>;
    stop(): void;
    dispose(): void;
};

const SAMPLE_RATE = 16000;
const SAMPLES_PER_CHUNK = SAMPLE_RATE * 0.1;
const PCM_COLLECTOR = 'pcm-collector';
const PCM_MIME_TYPE = 'audio/pcm;rate=16000';

const MIC_CONSTRAINTS = {
    audio: { sampleRate: SAMPLE_RATE, channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    video: false,
} satisfies MediaStreamConstraints;

const SESSION_NOT_ACTIVE = 'STT sessions not initialized - please wait for initialization to complete';

type Platform = 'macos' | 'linux' | 'windows';

const currentPlatform = (): Platform => (window.api.platform.isMacOS ? 'macos' : window.api.platform.isLinux ? 'linux' : 'windows');

const toChunk = (samples: ArrayLike<number>): AudioChunk => ({ data: arrayBufferToBase64(float32ToInt16(samples).buffer), mimeType: PCM_MIME_TYPE });

type Resources = {
    micStream: MediaStream | null;
    micContext: AudioContext | null;
    micProcessor: AudioWorkletNode | null;
    displayStream: MediaStream | null;
    systemContext: AudioContext | null;
    systemProcessor: AudioWorkletNode | null;
};

async function collectPcm({
    context,
    stream,
    onSamples,
}: {
    context: AudioContext;
    stream: MediaStream;
    onSamples: (samples: Float32Array) => unknown;
}): Promise<AudioWorkletNode> {
    await context.audioWorklet.addModule(pcmCollectorUrl);
    const source = context.createMediaStreamSource(stream);
    const collector = new AudioWorkletNode(context, PCM_COLLECTOR, { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1] });
    collector.port.onmessage = (event: MessageEvent<unknown>) => {
        if (event.data instanceof Float32Array) void onSamples(event.data);
    };
    source.connect(collector);
    collector.connect(context.destination);
    return collector;
}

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

    let latestSystemAudio: string | null = null;
    const stopListening = window.api.events.on({
        channel: 'system-audio-data',
        listener: ({ data }) => {
            latestSystemAudio = data;
        },
    });

    async function processMicWithEchoCancellation(micStream: MediaStream): Promise<void> {
        const canceller = await loadEchoCanceller();
        const context = new AudioContext({ sampleRate: SAMPLE_RATE });
        await context.resume();
        held.micContext = context;

        const pending: number[] = [];
        held.micProcessor = await collectPcm({
            context,
            stream: micStream,
            onSamples: samples => {
                pending.push(...samples);
                while (pending.length >= SAMPLES_PER_CHUNK) {
                let chunk: Float32Array = new Float32Array(pending.splice(0, SAMPLES_PER_CHUNK));
                if (latestSystemAudio !== null) {
                    chunk = canceller.cancel({ mic: chunk, reference: base64ToFloat32(latestSystemAudio) });
                } else {
                    log.info({ message: 'No system audio for the echo canceller yet' });
                }
                    void window.api.audio.sendMicAudio(toChunk(chunk));
                }
            },
        });
    }

    async function processLinuxMic(micStream: MediaStream): Promise<void> {
        const context = new AudioContext({ sampleRate: SAMPLE_RATE });

        const pending: number[] = [];
        held.micProcessor = await collectPcm({
            context,
            stream: micStream,
            onSamples: async samples => {
                pending.push(...samples);
                while (pending.length >= SAMPLES_PER_CHUNK) {
                    await window.api.audio.sendMicAudio(toChunk(pending.splice(0, SAMPLES_PER_CHUNK)));
                }
            },
        });
    }

    async function processSystemAudio(systemStream: MediaStream): Promise<void> {
        const context = new AudioContext({ sampleRate: SAMPLE_RATE });
        held.systemContext = context;

        const pending: number[] = [];
        held.systemProcessor = await collectPcm({
            context,
            stream: systemStream,
            onSamples: async samples => {
                pending.push(...samples);
                while (pending.length >= SAMPLES_PER_CHUNK) {
                    const chunk = toChunk(pending.splice(0, SAMPLES_PER_CHUNK));
                    try {
                        await window.api.audio.sendSystemAudio(chunk);
                    } catch (error) {
                        log.error({ message: 'Failed to send system audio', context: { error } });
                    }
                }
            },
        });
    }

    async function requireActiveSession(): Promise<void> {
        if (!(await window.api.audio.isSessionActive())) throw new Error(SESSION_NOT_ACTIVE);
    }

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
            await processLinuxMic(micStream);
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
            held.displayStream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
            if (held.displayStream.getAudioTracks().length === 0) throw new Error('No audio track in native loopback stream');
            log.info({ message: 'Windows native loopback audio capture started' });
            await processSystemAudio(held.displayStream);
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
