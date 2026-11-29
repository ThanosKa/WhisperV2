// The types of aec.js, the vendored Emscripten build of the echo canceller (speex AEC, with the WASM
// inlined). aec.js is compiled output: it is not edited, except that it ends in an ES module export,
// as Emscripten's EXPORT_ES6 build does. Only the parts ./echo-cancellation.ts uses are typed.

export interface AecModule {
    readonly HEAPU8: Uint8Array;
    readonly HEAP16?: Int16Array;
    _malloc(bytes: number): number;
    _free(pointer: number): void;
    cwrap(
        ident: 'AecNew',
        returnType: 'number',
        argTypes: ['number', 'number', 'number', 'number']
    ): (frameSize: number, filterLength: number, sampleRate: number, channels: number) => number;
    cwrap(
        ident: 'AecCancelEcho',
        returnType: null,
        argTypes: ['number', 'number', 'number', 'number', 'number']
    ): (aec: number, mic: number, echo: number, out: number, frameSize: number) => void;
}

declare function createAecModule(moduleArg?: Record<string, unknown>): Promise<AecModule>;

export default createAecModule;
