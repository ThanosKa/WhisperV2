import { shell } from "electron";
import * as windowManager from "./window-manager";
import { handle, on } from "@/main/ipc/typed-ipc";

export function registerWindowIpc({
  dashboardUrl,
}: {
  dashboardUrl: string | null;
}) {
  handle({
    channel: "settings:toggle-content-protection",
    handler: () => windowManager.toggleContentProtection(),
  });
  handle({
    channel: "header:resize",
    handler: (args) => windowManager.resizeHeaderWindow(args),
  });
  handle({
    channel: "settings:get-content-protection-status",
    handler: () => windowManager.getContentProtectionStatus(),
  });
  on({
    channel: "settings:show",
    listener: () => windowManager.showSettingsWindow(),
  });
  on({
    channel: "settings:hide",
    listener: () => windowManager.hideSettingsWindow(),
  });
  on({
    channel: "screenshot:show",
    listener: ({ base64Data, position }) =>
      windowManager.showScreenshotWindow({ base64Data, position }),
  });
  on({
    channel: "screenshot:hide",
    listener: () => windowManager.hideScreenshotWindow(),
  });
  on({
    channel: "screenshot:cancel-hide",
    listener: () => windowManager.cancelHideScreenshotWindow(),
  });
  on({
    channel: "plan:set-visible",
    listener: ({ visible }) => windowManager.showPlanWindow(visible),
  });
  on({
    channel: "plan:hide",
    listener: () => windowManager.hidePlanWindow(),
  });
  on({
    channel: "plan:cancel-hide",
    listener: () => windowManager.cancelHidePlanWindow(),
  });

  handle({
    channel: "recovery:show-toast",
    handler: (sessionInfo, headerBounds) => {
      windowManager.showRecoveryToast({ sessionInfo, headerBounds });
      return { success: true };
    },
  });

  handle({
    channel: "settings:open-personalize-page",
    handler: () => windowManager.openPersonalizePage({ dashboardUrl }),
  });
  handle({
    channel: "settings:move-window-step",
    handler: (direction) => windowManager.moveWindowStep(direction),
  });
  handle({
    channel: "app:open-external",
    handler: (url) => shell.openExternal(url),
  });

  on({
    channel: "header:notify-state",
    listener: (state) => windowManager.handleHeaderStateChanged(state),
  });
  handle({
    channel: "header:get-position",
    handler: () => windowManager.getHeaderPosition(),
  });
  handle({
    channel: "header:move-to",
    handler: (newX, newY) => windowManager.moveHeaderTo({ newX, newY }),
  });
  handle({
    channel: "adjust-window-height",
    handler: ({ winName, height }) =>
      windowManager.adjustWindowHeight({ winName, targetHeight: height }),
  });

  handle({
    channel: "listen:set-window-visibility",
    handler: ({ name, visible }) =>
      windowManager.setWindowVisibility({ name, visible }),
  });
  handle({
    channel: "listen:is-window-visible",
    handler: (name) => windowManager.isWindowVisible(name),
  });

  handle({
    channel: "settings:get-displays",
    handler: () => windowManager.listDisplays(),
  });
  handle({
    channel: "settings:move-to-display",
    handler: (displayId) => windowManager.moveToDisplay(displayId),
  });

  handle({
    channel: "settings:show-permission-onboarding",
    handler: () => windowManager.forceShowPermissionOnboarding(),
  });
}
