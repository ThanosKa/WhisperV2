import type { WhisperApi } from './preload';

declare global {
    interface Window {
        readonly api: WhisperApi;
    }
}

export {};
