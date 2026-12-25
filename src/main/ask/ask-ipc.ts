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
    | "askAgain"
    | "askFromSummary"
    | "toggle"
    | "setUseScreenCapture"
    | "close"
    | "interruptStream"
    | "newChat"
    | "useModel"
    | "listChats"
    | "reopenChat"
    | "renameChat"
    | "deleteChat"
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
    "ask:ask-again": ({ turnId, text }) => {
      log.info({ turnId, characters: text.length }, "Question asked again");
      return ask.askAgain({ turnId, userPrompt: text });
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
    "ask:list-chats": (search) => ask.listChats(search),
    "ask:open-chat": (choice) => ask.reopenChat(choice),
    "ask:rename-chat": (rename) => ask.renameChat(rename),
    "ask:delete-chat": (choice) => ask.deleteChat(choice),
  } satisfies Partial<IpcHandlers>);
}
