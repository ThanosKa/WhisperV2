import type { Logger } from "@/main/logger/logger";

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
