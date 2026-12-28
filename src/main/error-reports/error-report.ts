import type {
  Breadcrumb,
  ErrorEvent,
  Exception,
  StackFrame,
} from "@sentry/electron/main";

export const STEP_CATEGORY = "step";

const MAX_TEXT_LENGTH = 500;
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;

export type Scrub = (text: string) => string;

export function scrubberFor({ homeDir }: { homeDir: string }): Scrub {
  return (text) => {
    const withoutHome = homeDir === "" ? text : text.replaceAll(homeDir, "~");
    return withoutHome.replace(EMAIL, "[email]").slice(0, MAX_TEXT_LENGTH);
  };
}

function pick<T extends object, K extends keyof T>({
  from,
  keys,
}: {
  from: T;
  keys: readonly K[];
}): Partial<Pick<T, K>> {
  const picked: Partial<Pick<T, K>> = {};
  for (const key of keys) {
    const value = from[key];
    if (value !== undefined) picked[key] = value;
  }
  return picked;
}

const EVENT_KEYS = [
  "event_id",
  "timestamp",
  "platform",
  "level",
  "release",
  "environment",
  "sdk",
] as const satisfies readonly (keyof ErrorEvent)[];

const FRAME_KEYS = [
  "filename",
  "abs_path",
  "module",
  "function",
  "lineno",
  "colno",
  "in_app",
  "instruction_addr",
] as const satisfies readonly (keyof StackFrame)[];

function frameOf({
  frame,
  scrub,
}: {
  frame: StackFrame;
  scrub: Scrub;
}): StackFrame {
  const kept = pick({ from: frame, keys: FRAME_KEYS });
  if (kept.filename !== undefined) kept.filename = scrub(kept.filename);
  if (kept.abs_path !== undefined) kept.abs_path = scrub(kept.abs_path);
  return kept;
}

function exceptionOf({
  exception,
  scrub,
}: {
  exception: Exception;
  scrub: Scrub;
}): Exception {
  const kept: Exception = pick({ from: exception, keys: ["type", "value"] });
  if (kept.value !== undefined) kept.value = scrub(kept.value);
  const { mechanism, stacktrace } = exception;
  if (mechanism !== undefined) {
    kept.mechanism = {
      type: mechanism.type,
      ...pick({ from: mechanism, keys: ["handled"] }),
    };
  }
  if (stacktrace?.frames !== undefined) {
    kept.stacktrace = {
      frames: stacktrace.frames.map((frame) => frameOf({ frame, scrub })),
    };
  }
  return kept;
}

export function isStep(breadcrumb: Breadcrumb): boolean {
  return (
    breadcrumb.category === STEP_CATEGORY &&
    typeof breadcrumb.message === "string"
  );
}

export function toErrorReport({
  event,
  scrub,
}: {
  event: ErrorEvent;
  scrub: Scrub;
}): ErrorEvent {
  const report: ErrorEvent = {
    type: undefined,
    ...pick({ from: event, keys: EVENT_KEYS }),
  };
  if (event.message !== undefined) report.message = scrub(event.message);
  const exceptions = event.exception?.values;
  if (exceptions !== undefined) {
    report.exception = {
      values: exceptions.map((exception) => exceptionOf({ exception, scrub })),
    };
  }
  if (event.breadcrumbs !== undefined) {
    report.breadcrumbs = event.breadcrumbs.filter(isStep).map((step) => ({
      category: STEP_CATEGORY,
      ...pick({ from: step, keys: ["message", "timestamp"] }),
    }));
  }
  if (event.user?.id !== undefined) report.user = { id: event.user.id };
  const os = event.contexts?.os;
  if (os !== undefined) {
    report.contexts = { os: pick({ from: os, keys: ["name", "version"] }) };
  }
  const process = event.tags?.["event.process"];
  if (process !== undefined) report.tags = { "event.process": process };
  return report;
}
