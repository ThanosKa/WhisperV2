import "@/renderer/ask/ask.css";
import { AskWindow } from "@/renderer/ask/ask";
import { mountWindow } from "@/renderer/shared/mount-window";
import { ASK_FIXTURES, dataSetOf } from "./fixtures";
import { playAnswer } from "./live-answer";
import { chatSetOf, pastChats } from "./past-chats";
import { emit, fitPanel, installApi } from "./stub-api";

const params = new URLSearchParams(location.search);
const fixture = ASK_FIXTURES[dataSetOf(params.get("data"))];

installApi({
  isMac: true,
  handlers: {
    settings: {
      getTransparency: () => Promise.resolve(55),
      getCredits: () => Promise.resolve(null),
      getAi: () => Promise.resolve(fixture.ai),
      setAi: (change) =>
        fixture.saveFails || fixture.ai.kind !== "loaded"
          ? Promise.reject(new Error("WhisperAPP returned 503"))
          : Promise.resolve({
              kind: "loaded",
              settings: { ...fixture.ai.settings, ...change },
            }),
    },
    ask: {
      ...pastChats({ set: chatSetOf(params.get("chats")) }),
      adjustWindowHeight: (content) => fitPanel({ panel: "ask", content }),
    },
  },
});

mountWindow({ app: <AskWindow /> });

setTimeout(() => {
  emit({ channel: "ask:state-update", args: [fixture.state] });
  for (const shot of fixture.screenshots)
    emit({ channel: "ask:screenshot", args: [shot] });
  if (params.has("play"))
    void playAnswer({
      state: fixture.state,
      show: (state) => emit({ channel: "ask:state-update", args: [state] }),
    });
}, 50);
