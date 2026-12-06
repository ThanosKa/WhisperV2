import { registerHandlers, type IpcHandlers } from "@/main/ipc/typed-ipc";
import { errorMessage } from "@/main/logger/errors";
import { logger } from "@/main/logger/logger";
import type { Presets } from "@/main/presets/presets";
import type { ListenButtonText } from "@/shared/ipc-channels";
import type { ListenAction } from "./listen-session";
import type { ListenService } from "./listen-service";

const log = logger.child({ module: "ListenIpc" });

export function actionOf(buttonText: ListenButtonText): ListenAction {
  switch (buttonText) {
    case "Listen":
      return "start";
    case "Stop":
      return "pause";
    case "Resume":
      return "resume";
    case "Done":
      return "finish";
  }
}

export function registerListenIpc({
  listenService,
  presets,
}: {
  listenService: Pick<
    ListenService,
    | "handleSendMicAudioContent"
    | "handleSendSystemAudioContent"
    | "handleStartMacosAudio"
    | "handleStopMacosAudio"
    | "isListening"
    | "act"
    | "setAnalysisPreset"
    | "handleRecoveryAction"
    | "getStrandedSessionInfo"
  >;
  presets: Pick<Presets, "list" | "selected" | "select">;
}) {
  return registerHandlers({
    "audio:send-mic-audio": ({ data, mimeType }) =>
      listenService.handleSendMicAudioContent({ data, mimeType }),
    "audio:send-system-audio": ({ data, mimeType }) =>
      listenService.handleSendSystemAudioContent({ data, mimeType }),
    "audio:start-macos-system-audio": () =>
      listenService.handleStartMacosAudio(),
    "audio:stop-macos-system-audio": () => listenService.handleStopMacosAudio(),
    "audio:is-session-active": () => listenService.isListening(),
    "listen:change-session": async ({ buttonText: listenButtonText }) => {
      log.info({ listenButtonText }, "listen:change-session from main header");
      try {
        await listenService.act({ action: actionOf(listenButtonText) });
        return { success: true };
      } catch (error) {
        log.error(
          { err: error, listenButtonText },
          "listen:change-session failed",
        );
        return { success: false, error: errorMessage(error) };
      }
    },
    "listen:list-analysis-presets": () => presets.list(),
    "listen:get-analysis-preset": () => ({ presetId: presets.selected() }),
    "listen:set-analysis-preset": async ({ presetId }) => {
      try {
        await listenService.setAnalysisPreset({ presetId: presetId || null });
        return presets.select({ presetId: presetId || null });
      } catch (error) {
        log.error(
          { err: error, presetId },
          "listen:set-analysis-preset failed",
        );
        return { success: false, error: errorMessage(error) };
      }
    },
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
