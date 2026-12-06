import { registerHandlers, type IpcHandlers } from "@/main/ipc/typed-ipc";
import { logger } from "@/main/logger/logger";
import type { AskService } from "./ask-service";

const log = logger.child({ module: "AskIpc" });

export function registerAskIpc({
  askService,
}: {
  askService: Pick<
    AskService,
    | "askFromAskWindow"
    | "askFromSummary"
    | "toggleAskWindow"
    | "setUseScreenCapture"
    | "closeAskWindow"
    | "interruptStream"
  >;
}) {
  return registerHandlers({
    "ask:send-question": async ({
      text,
      useScreenCapture = true,
      webSearchEnabled = false,
    }) => {
      log.info(
        {
          channel: "ask:send-question",
          clickLen: text.length,
          useScreenCapture,
          webSearchEnabled,
        },
        "Question from Ask",
      );
      return await askService.askFromAskWindow({
        userPrompt: text,
        useScreenCapture,
        webSearchEnabled,
      });
    },
    "listen:send-question-from-summary": async ({ text }) => {
      log.info(
        {
          channel: "listen:send-question-from-summary",
          clickLen: text.length,
        },
        "Question from Summary",
      );
      return await askService.askFromSummary({ userPrompt: text });
    },
    "ask:toggle": async () => await askService.toggleAskWindow(),
    "ask:set-use-screen-capture": ({ useScreenCapture }) =>
      askService.setUseScreenCapture({ useScreenCapture }),
    "ask:close": async () => await askService.closeAskWindow(),
    "ask:interrupt-stream": () => askService.interruptStream(),
  } satisfies Partial<IpcHandlers>);
}
