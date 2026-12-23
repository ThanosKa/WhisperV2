import { registerHandlers, type IpcHandlers } from "@/main/ipc/typed-ipc";
import { logger } from "@/main/logger/logger";
import type { AskService } from "./ask-service";

const log = logger.child({ module: "AskIpc" });

export function registerAskIpc({
  askService: ask,
}: {
  askService: Pick<
    AskService,
    | "askFromAskWindow"
    | "askFromSummary"
    | "toggle"
    | "setUseScreenCapture"
    | "close"
    | "interruptStream"
    | "newChat"
    | "useModel"
  >;
}) {
  return registerHandlers({
    "ask:send-question": ({ text, useScreenCapture = true }) => {
      log.info(
        { characters: text.length, useScreenCapture },
        "Question typed in Ask",
      );
      return ask.askFromAskWindow({ userPrompt: text, useScreenCapture });
    },
    "listen:send-question-from-summary": ({ text }) => {
      log.info({ characters: text.length }, "Question from the summary");
      return ask.askFromSummary({ userPrompt: text });
    },
    "ask:toggle": () => ask.toggle(),
    "ask:set-use-screen-capture": (choice) => ask.setUseScreenCapture(choice),
    "ask:close": () => ask.close(),
    "ask:interrupt-stream": () => ask.interruptStream(),
    "ask:new-chat": () => ask.newChat(),
    "ask:use-model": (choice) => ask.useModel(choice),
  } satisfies Partial<IpcHandlers>);
}
