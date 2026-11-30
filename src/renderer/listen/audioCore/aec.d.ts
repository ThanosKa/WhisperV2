export type AecModule = {
  readonly HEAPU8: Uint8Array;
  readonly HEAP16?: Int16Array;
  _malloc(bytes: number): number;
  _free(pointer: number): void;
  cwrap(
    ident: "AecNew",
    returnType: "number",
    argTypes: ["number", "number", "number", "number"],
  ): (
    frameSize: number,
    filterLength: number,
    sampleRate: number,
    channels: number,
  ) => number;
  cwrap(
    ident: "AecCancelEcho",
    returnType: null,
    argTypes: ["number", "number", "number", "number", "number"],
  ): (
    aec: number,
    mic: number,
    echo: number,
    out: number,
    frameSize: number,
  ) => void;
};

declare function createAecModule(
  moduleArg?: Record<string, unknown>,
): Promise<AecModule>;

export default createAecModule;
