import { handle } from "@/main/ipc/typed-ipc";
import { logger } from "@/main/logger/logger";
import type { AskService } from "./ask-service";

const log = logger.child({ module: "AskIpc" });

/** The Ask window's channels, and the summary's question pills. */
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
    channel: "ask:sendQuestionFromAsk",
    handler: async (
      userPrompt,
      useScreenCapture = true,
      webSearchEnabled = false,
    ) => {
      log.info(
        {
          channel: "ask:sendQuestionFromAsk",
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
    channel: "ask:sendQuestionFromSummary",
    handler: async (userPrompt) => {
      log.info(
        { channel: "ask:sendQuestionFromSummary", clickLen: userPrompt.length },
        "Question from Summary",
      );
      return await askService.sendMessage({ userPrompt });
    },
  });
  handle({
    channel: "ask:toggleAskButton",
    handler: async () => await askService.toggleAskButton(),
  });
  handle({
    channel: "ask:setUseScreenCapture",
    handler: (useScreenCapture) =>
      askService.setUseScreenCapture({ useScreenCapture }),
  });
  handle({
    channel: "ask:closeAskWindow",
    handler: async () => await askService.closeAskWindow(),
  });
  handle({
    channel: "ask:interruptStream",
    handler: () => askService.interruptStream(),
  });
}
