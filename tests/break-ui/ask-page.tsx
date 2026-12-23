import "@/renderer/ask/ask.css";
import { AskWindow } from "@/renderer/ask/ask";
import { mountWindow } from "@/renderer/shared/mount-window";
import { ASK_FIXTURES, dataSetOf } from "./fixtures";
import { emit, fitPanel, installApi } from "./stub-api";

const fixture =
  ASK_FIXTURES[dataSetOf(new URLSearchParams(location.search).get("data"))];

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
      adjustWindowHeight: (content) => fitPanel({ panel: "ask", content }),
    },
  },
});

mountWindow({ app: <AskWindow /> });

setTimeout(() => {
  emit({ channel: "ask:state-update", args: [fixture.state] });
  for (const shot of fixture.screenshots)
    emit({ channel: "ask:screenshot", args: [shot] });
}, 50);
