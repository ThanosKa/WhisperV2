import { registerHandlers, type IpcHandlers } from "@/main/ipc/typed-ipc";
import { errorMessage } from "@/main/logger/errors";
import { logger } from "@/main/logger/logger";
import type { Presets } from "@/main/presets/presets";
import type { ListenService } from "./listen-service";

const log = logger.child({ module: "ListenIpc" });

export function registerListenIpc({
  listenService,
  presets,
}: {
  listenService: Pick<
    ListenService,
    | "sendAudio"
    | "startSystemAudio"
    | "stopSystemAudio"
    | "isSessionActive"
    | "act"
    | "handleRecoveryAction"
    | "getStrandedSessionInfo"
  >;
  presets: Pick<Presets, "list" | "selected" | "select">;
}) {
  return registerHandlers({
    "audio:send-mic-audio": (content) =>
      listenService.sendAudio({ stream: "me", ...content }),
    "audio:send-system-audio": (content) =>
      listenService.sendAudio({ stream: "them", ...content }),
    "audio:start-macos-system-audio": () => listenService.startSystemAudio(),
    "audio:stop-macos-system-audio": () => listenService.stopSystemAudio(),
    "audio:is-session-active": () => listenService.isSessionActive(),
    "listen:change-session": async ({ action }) => {
      log.info({ action }, "listen:change-session from main header");
      try {
        await listenService.act({ action });
        return { success: true };
      } catch (error) {
        log.error({ err: error, action }, "listen:change-session failed");
        return { success: false, error: errorMessage(error) };
      }
    },
    "listen:list-analysis-presets": () => presets.list(),
    "listen:get-analysis-preset": () => ({ presetId: presets.selected() }),
    "listen:set-analysis-preset": ({ presetId }) =>
      presets.select({ presetId: presetId || null }),
    "recovery:handle-action": async ({ action, sessionId }) => {
      try {
        return await listenService.handleRecoveryAction({ action, sessionId });
      } catch (error) {
        log.error({ err: error, action, sessionId }, "Recovery action failed");
        return { success: false, error: errorMessage(error) };
      }
    },
    "listen:get-stranded-session": () => {
      try {
        return listenService.getStrandedSessionInfo();
      } catch (error) {
        log.error({ err: error }, "listen:get-stranded-session failed");
        return null;
      }
    },
  } satisfies Partial<IpcHandlers>);
}
