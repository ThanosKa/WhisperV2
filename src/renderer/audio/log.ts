
type LogLine = { message: string; context?: Record<string, unknown> };

const write =
    (print: (...data: unknown[]) => void) =>
    ({ message, context }: LogLine): void =>
        context === undefined ? print('[audio]', message) : print('[audio]', message, context);

export const log = {
    info: write(console.info),
    warn: write(console.warn),
    error: write(console.error),
};
