// The type of `window.api` in the React windows (src/renderer/tsconfig.json includes this file):
// preload's own type, declared once, so the renderer and preload cannot disagree.
import type { WhisperApi } from './preload';

declare global {
    interface Window {
        readonly api: WhisperApi;
    }
}

export {};
