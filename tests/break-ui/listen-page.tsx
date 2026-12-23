import "@/renderer/listen/listen.css";
import { ListenWindow } from "@/renderer/listen/listen";
import type { ResolvedPreset } from "@/shared/preset";
import { mountWindow } from "@/renderer/shared/mount-window";
import { ASK_FIXTURES, dataSetOf } from "./fixtures";
import { emit, installApi, tellParent } from "./stub-api";

const data = dataSetOf(new URLSearchParams(location.search).get("data"));

const PRESET = {
  id: "meeting",
  title: "Meeting",
  prompt: "",
  append_text: "",
} satisfies ResolvedPreset;

installApi({
  isMac: true,
  handlers: {
    settings: {
      getTransparency: () => Promise.resolve(55),
      getAi: () => Promise.resolve(ASK_FIXTURES[data].ai),
    },
    listen: {
      getAnalysisPreset: () => Promise.resolve({ presetId: PRESET.id }),
      listAnalysisPresets: () => Promise.resolve([PRESET]),
      adjustWindowHeight: ({ height }) => {
        tellParent({ kind: "size", height });
        return Promise.resolve();
      },
    },
  },
});

mountWindow({ app: <ListenWindow /> });

setTimeout(
  () =>
    emit({
      channel: "listen:session-state-changed",
      args: [{ isActive: true, mode: "start" }],
    }),
  50,
);
