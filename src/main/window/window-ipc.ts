import { shell } from "electron";
import { registerHandlers, type IpcHandlers } from "@/main/ipc/typed-ipc";
import { logger } from "@/main/logger/logger";
import {
  contentProtection,
  displayList,
  dragHeaderTo,
  fitPanelHeight,
  fitSettingsHeight,
  headerBounds,
  hidePopoverSoon,
  keepPopover,
  moveHeaderToDisplay,
  resizeHeader,
  setHeaderKind,
  showPlan,
  hideRecoveryToast,
  showRecoveryToast,
  showScreenshot,
  showSettings,
  stepHeader,
  windows,
} from "./window-manager";

const log = logger.child({ module: "WindowIpc" });

export function registerWindowIpc({
  dashboardUrl,
}: {
  dashboardUrl: string | null;
}) {
  return registerHandlers({
    "header:notify-state": ({ state }) => setHeaderKind(state),
    "header:get-position": () => headerBounds(),
    "header:move-to": (point) => dragHeaderTo(point),
    "header:resize": (size) => resizeHeader(size),
    "settings:move-window-step": ({ direction }) => stepHeader(direction),
    "settings:get-displays": () => displayList(),
    "settings:move-to-display": ({ displayId }) =>
      moveHeaderToDisplay(displayId),

    "listen:adjust-window-height": (content) =>
      fitPanelHeight({ panel: "listen", ...content }),
    "ask:adjust-window-height": (content) =>
      fitPanelHeight({ panel: "ask", ...content }),
    "listen:set-window-visibility": ({ visible }) => {
      windows.setVisibility({ window: "listen", visible });
      return { success: true };
    },
    "listen:is-window-visible": () => windows.isVisible({ window: "listen" }),

    "settings:adjust-window-height": ({ height }) =>
      fitSettingsHeight({ height }),
    "settings:show": () => showSettings(),
    "settings:hide": () => hidePopoverSoon("settings"),
    "plan:set-visible": ({ visible }) =>
      visible ? showPlan() : hidePopoverSoon("plan"),
    "plan:hide": () => hidePopoverSoon("plan"),
    "plan:cancel-hide": () => keepPopover("plan"),
    "screenshot:show": ({ base64Data, position }) =>
      showScreenshot({ image: base64Data, position }),
    "screenshot:hide": () => hidePopoverSoon("screenshot"),
    "screenshot:cancel-hide": () => keepPopover("screenshot"),
    "recovery:show-toast": ({ sessionInfo, headerBounds: header }) => {
      showRecoveryToast({ session: sessionInfo, headerBounds: header });
      return { success: true };
    },
    "recovery:hide-toast": () => hideRecoveryToast(),

    "settings:toggle-content-protection": () => contentProtection.toggle(),
    "settings:get-content-protection-status": () => contentProtection.isOn(),
    "settings:show-permission-onboarding": () => {
      if (!windows.isOpen({ window: "header" }))
        return { success: false, error: "Header window not available" };
      windows.send({
        window: "header",
        channel: "settings:show-permission-onboarding",
        args: [],
      });
      return { success: true };
    },
    "settings:open-personalize-page": () => {
      if (!dashboardUrl) {
        log.warn("Dashboard not started, not opening the personalize page");
        return;
      }
      void shell.openExternal(`${dashboardUrl}/personalize`);
    },
    "app:open-external": (url) => shell.openExternal(url),
  } satisfies Partial<IpcHandlers>);
}
