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
    channel: "listen:sendMicAudio",
    handler: ({ data, mimeType }) =>
      listenService.handleSendMicAudioContent({ data, mimeType }),
  });
  handle({
    channel: "listen:sendSystemAudio",
    handler: ({ data, mimeType }) =>
      listenService.handleSendSystemAudioContent({ data, mimeType }),
  });
  handle({
    channel: "listen:startMacosSystemAudio",
    handler: () => listenService.handleStartMacosAudio(),
  });
  handle({
    channel: "listen:stopMacosSystemAudio",
    handler: () => listenService.handleStopMacosAudio(),
  });
  handle({
    channel: "listen:isSessionActive",
    handler: () => listenService.isSessionActive(),
  });
  handle({
    channel: "listen:changeSession",
    handler: async (listenButtonText) => {
      log.info({ listenButtonText }, "listen:changeSession from main header");
      try {
        await listenService.act({ action: actionOf(listenButtonText) });
        return { success: true };
      } catch (error) {
        log.error(
          { err: error, listenButtonText },
          "listen:changeSession failed",
        );
        return { success: false, error: errorMessage(error) };
      }
    },
  });

  handle({
    channel: "listen:listAnalysisPresets",
    handler: () => presets.list(),
  });
  handle({
    channel: "listen:getAnalysisPreset",
    handler: () => ({ presetId: presets.selected() }),
  });
  handle({
    channel: "listen:setAnalysisPreset",
    handler: async ({ presetId }) => {
      try {
        await listenService.setAnalysisPreset({ presetId: presetId || null });
        return presets.select({ presetId: presetId || null });
      } catch (error) {
        log.error({ err: error, presetId }, "listen:setAnalysisPreset failed");
        return { success: false, error: errorMessage(error) };
      }
    },
  });

  handle({
    channel: "listen:handleRecoveryAction",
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
    channel: "listen:getStrandedSession",
    handler: () => {
      try {
        return listenService.getStrandedSessionInfo();
      } catch (error) {
        log.error({ err: error }, "listen:getStrandedSession failed");
        return null;
      }
    },
  });
}
