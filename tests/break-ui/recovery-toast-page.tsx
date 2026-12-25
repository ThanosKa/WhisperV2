import "@/renderer/recovery-toast/recovery-toast.css";
import { RecoveryToast } from "@/renderer/recovery-toast/recovery-toast";
import { mountWindow } from "@/renderer/shared/mount-window";
import { SessionIdSchema } from "@/shared/session-id";
import { dataSetOf } from "./fixtures";
import { emit, installApi } from "./stub-api";

const data = dataSetOf(new URLSearchParams(location.search).get("data"));

const TITLES = {
  demo: "Planning call",
  worst:
    "Quarterly planning with the infrastructure, support and billing teams, part two",
};

installApi({
  isMac: true,
  handlers: {
    recovery: {
      handleAction: () => Promise.resolve({ success: true }),
      hideToast: () => Promise.resolve(),
    },
  },
});

mountWindow({ app: <RecoveryToast /> });

const show = () =>
  emit({
    channel: "recovery:show-toast",
    args: [
      {
        id: SessionIdSchema.parse("stranded-1"),
        title: data === "worst" ? TITLES.worst : TITLES.demo,
        started_at: 1,
      },
    ],
  });

window.addEventListener("show-toast", show);
setTimeout(show, 50);
