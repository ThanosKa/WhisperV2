// Audio capture's logs, in the listen window's DevTools console: main's logger runs in main only, and
// the renderer has none. Every line starts with `[audio]`, then the message and its context.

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
