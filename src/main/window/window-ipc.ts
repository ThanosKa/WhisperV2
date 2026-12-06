import { shell } from "electron";
import * as windowManager from "./window-manager";
import { registerHandlers, type IpcHandlers } from "@/main/ipc/typed-ipc";

export function registerWindowIpc({
  dashboardUrl,
}: {
  dashboardUrl: string | null;
}) {
  return registerHandlers({
    "settings:toggle-content-protection": () =>
      windowManager.toggleContentProtection(),
    "header:resize": (size) => windowManager.resizeHeaderWindow(size),
    "settings:get-content-protection-status": () =>
      windowManager.getContentProtectionStatus(),
    "settings:show": () => windowManager.showSettingsWindow(),
    "settings:hide": () => windowManager.hideSettingsWindow(),
    "screenshot:show": ({ base64Data, position }) =>
      windowManager.showScreenshotWindow({ base64Data, position }),
    "screenshot:hide": () => windowManager.hideScreenshotWindow(),
    "screenshot:cancel-hide": () => windowManager.cancelHideScreenshotWindow(),
    "plan:set-visible": ({ visible }) => windowManager.showPlanWindow(visible),
    "plan:hide": () => windowManager.hidePlanWindow(),
    "plan:cancel-hide": () => windowManager.cancelHidePlanWindow(),

    "recovery:show-toast": ({ sessionInfo, headerBounds }) => {
      windowManager.showRecoveryToast({ sessionInfo, headerBounds });
      return { success: true };
    },

    "settings:open-personalize-page": () =>
      windowManager.openPersonalizePage({ dashboardUrl }),
    "settings:move-window-step": ({ direction }) =>
      windowManager.moveWindowStep(direction),
    "app:open-external": (url) => shell.openExternal(url),

    "header:notify-state": ({ state }) =>
      windowManager.handleHeaderStateChanged(state),
    "header:get-position": () => windowManager.getHeaderPosition(),
    "header:move-to": ({ x, y }) =>
      windowManager.moveHeaderTo({ newX: x, newY: y }),
    "listen:adjust-window-height": ({ height }) =>
      windowManager.adjustWindowHeight({
        winName: "listen",
        targetHeight: height,
      }),
    "ask:adjust-window-height": ({ height }) =>
      windowManager.adjustWindowHeight({
        winName: "ask",
        targetHeight: height,
      }),

    "listen:set-window-visibility": ({ visible }) =>
      windowManager.setWindowVisibility({ name: "listen", visible }),
    "listen:is-window-visible": () => windowManager.isWindowVisible("listen"),

    "settings:get-displays": () => windowManager.listDisplays(),
    "settings:move-to-display": ({ displayId }) =>
      windowManager.moveToDisplay(displayId),

    "settings:show-permission-onboarding": () =>
      windowManager.forceShowPermissionOnboarding(),
  } satisfies Partial<IpcHandlers>);
}
