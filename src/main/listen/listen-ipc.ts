import { handle } from "@/main/ipc/typed-ipc";
import { errorMessage } from "@/main/logger/errors";
import { logger } from "@/main/logger/logger";
import type { Presets } from "@/main/presets/presets";
import type { ListenButtonText } from "@/shared/ipc";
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
    | "isSessionActive"
    | "act"
    | "setAnalysisPreset"
    | "handleRecoveryAction"
    | "getStrandedSessionInfo"
  >;
  presets: Pick<Presets, "list" | "selected" | "select">;
}) {
  handle({
    channel: "audio:send-mic-audio",
    handler: ({ data, mimeType }) =>
      listenService.handleSendMicAudioContent({ data, mimeType }),
  });
  handle({
    channel: "audio:send-system-audio",
    handler: ({ data, mimeType }) =>
      listenService.handleSendSystemAudioContent({ data, mimeType }),
  });
  handle({
    channel: "audio:start-macos-system-audio",
    handler: () => listenService.handleStartMacosAudio(),
  });
  handle({
    channel: "audio:stop-macos-system-audio",
    handler: () => listenService.handleStopMacosAudio(),
  });
  handle({
    channel: "audio:is-session-active",
    handler: () => listenService.isSessionActive(),
  });
  handle({
    channel: "listen:change-session",
    handler: async (listenButtonText) => {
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
  });

  handle({
    channel: "listen:list-analysis-presets",
    handler: () => presets.list(),
  });
  handle({
    channel: "listen:get-analysis-preset",
    handler: () => ({ presetId: presets.selected() }),
  });
  handle({
    channel: "listen:set-analysis-preset",
    handler: async ({ presetId }) => {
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
  });

  handle({
    channel: "recovery:handle-action",
    handler: async (action, sessionId) => {
      try {
        return await listenService.handleRecoveryAction({ action, sessionId });
      } catch (error) {
        log.error({ err: error, action, sessionId }, "Recovery action failed");
        return { success: false, error: errorMessage(error) };
      }
    },
  });
  handle({
    channel: "listen:get-stranded-session",
    handler: () => {
      try {
        return listenService.getStrandedSessionInfo();
      } catch (error) {
        log.error({ err: error }, "listen:get-stranded-session failed");
        return null;
      }
    },
  });
}
