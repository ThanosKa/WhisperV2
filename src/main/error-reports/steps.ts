import { addBreadcrumb } from "@sentry/electron/main";
import type { InvokeChannel, InvokeParsedPayload } from "@/shared/ipc-channels";
import type { KeybindAction } from "@/shared/keybinds";
import { STEP_CATEGORY } from "./error-report";

const STEPS: {
  [C in InvokeChannel]?: (payload: InvokeParsedPayload[C]) => string;
} = {
  "auth:start-webapp-auth": () => "started sign-in",
  "settings:sign-out": () => "signed out",
  "ask:toggle": () => "toggled Ask",
  "ask:send-question": () => "sent an Ask question",
  "ask:interrupt-stream": () => "stopped an Ask answer",
  "ask:new-chat": () => "started a new Ask chat",
  "ask:close": () => "closed Ask",
  "listen:send-question-from-summary": () => "asked from the Listen summary",
  "listen:change-session": ({ buttonText }) => `pressed ${buttonText}`,
  "listen:set-analysis-preset": () => "chose an analysis preset",
  "recovery:handle-action": ({ action }) => `chose ${action} on recovery`,
  "audio:start-macos-system-audio": () => "started system audio",
  "audio:stop-macos-system-audio": () => "stopped system audio",
  "settings:set-ai": () => "changed the AI model",
  "settings:toggle-content-protection": () => "toggled Stealth Mode",
  "settings:move-to-display": () => "moved to another display",
  "settings:install-update": () => "installed an update",
  "settings:open-personalize-page": () => "opened Personalize",
  "shortcuts:toggle-all-windows-visibility": () => "toggled Show / Hide",
  "app:quit-application": () => "quit",
};

export function stepOf<C extends InvokeChannel>({
  channel,
  payload,
}: {
  channel: C;
  payload: InvokeParsedPayload[C];
}): string | null {
  const step = STEPS[channel];
  return step === undefined ? null : step(payload);
}

const record = (message: string) =>
  addBreadcrumb({ category: STEP_CATEGORY, message });

export function recordStep<C extends InvokeChannel>(call: {
  channel: C;
  payload: InvokeParsedPayload[C];
}): void {
  const step = stepOf(call);
  if (step !== null) record(step);
}

export function recordShortcutStep({
  action,
}: {
  action: KeybindAction;
}): void {
  record(`pressed the ${action} shortcut`);
}
