import { handle } from "@/main/ipc/typed-ipc";
import { logger } from "@/main/logger/logger";
import type { AskService } from "./ask-service";

const log = logger.child({ module: "AskIpc" });

export function registerAskIpc({
  askService,
}: {
  askService: Pick<
    AskService,
    | "sendMessageManual"
    | "sendMessage"
    | "toggleAskButton"
    | "setUseScreenCapture"
    | "closeAskWindow"
    | "interruptStream"
  >;
}) {
  handle({
    channel: "ask:send-question",
    handler: async (
      userPrompt,
      useScreenCapture = true,
      webSearchEnabled = false,
    ) => {
      log.info(
        {
          channel: "ask:send-question",
          clickLen: userPrompt.length,
          useScreenCapture,
          webSearchEnabled,
        },
        "Question from Ask",
      );
      return await askService.sendMessageManual({
        userPrompt,
        useScreenCapture,
        webSearchEnabled,
      });
    },
  });
  handle({
    channel: "listen:send-question-from-summary",
    handler: async (userPrompt) => {
      log.info(
        {
          channel: "listen:send-question-from-summary",
          clickLen: userPrompt.length,
        },
        "Question from Summary",
      );
      return await askService.sendMessage({ userPrompt });
    },
  });
  handle({
    channel: "ask:toggle",
    handler: async () => await askService.toggleAskButton(),
  });
  handle({
    channel: "ask:set-use-screen-capture",
    handler: (useScreenCapture) =>
      askService.setUseScreenCapture({ useScreenCapture }),
  });
  handle({
    channel: "ask:close",
    handler: async () => await askService.closeAskWindow(),
  });
  handle({
    channel: "ask:interrupt-stream",
    handler: () => askService.interruptStream(),
  });
}
