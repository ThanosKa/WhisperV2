import type { Logger } from '../logger/logger';

/**
 * A route's work, with its failure answer: runs `run`, and when it throws, logs `message` with the
 * error and `context` (the request's ids) and answers `fail(err)`, the route's own 500 body.
 */
export function answerOrFail<Answer, Failure>({
    log,
    message,
    context,
    run,
    fail,
}: {
    log: Logger;
    message: string;
    context: object;
    run: () => Answer;
    fail: (err: unknown) => Failure;
}): Answer | Failure {
    try {
        return run();
    } catch (err) {
        log.error({ err, ...context }, message);
        return fail(err);
    }
}
