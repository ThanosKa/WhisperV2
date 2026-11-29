import "./main-header.js";
import "./auth-header.js";
import "./auth-refresh-button.js";
import "./drag-handle.js";
import "./permission-header.js";

const DEV_HEADER_OVERRIDE = null;

const APP_CONTENT_WIDTH = 950;
const APP_CONTENT_HEIGHT = 750;

const logFailure =
  ({ action }) =>
  (error) => {
    console.error(`[HeaderController] ${action} failed:`, error);
  };

class HeaderTransitionManager {
  constructor() {
    this.headerContainer = document.getElementById("header-container");
    this.currentHeaderType = null;
    this.devOverride = DEV_HEADER_OVERRIDE;
    this.mainHeader = null;
    this.permissionHeader = null;
    this.handlePermissionLoginRequest = () => {
      console.log("[HeaderController] Permission header requested auth flow");
      this.disableDevOverride();
      this.transitionToAuthHeader({ startLogin: true }).catch(
        logFailure({ action: "transitionToAuthHeader" }),
      );
    };

    this.ensureHeader = (type) => {
      console.log(
        "[HeaderController] ensureHeader: Ensuring header of type:",
        type,
      );
      if (this.currentHeaderType === type) {
        console.log(
          "[HeaderController] ensureHeader: Header of type:",
          type,
          "already exists.",
        );
        return;
      }

      this.headerContainer.innerHTML = "";

      this.mainHeader = null;
      this.permissionHeader = null;
      this.authHeader = null;
      this.authRefreshButton = null;
      this.dragHandle = null;

      if (type === "auth") {
        this.authHeader = document.createElement("auth-header");
        this.headerContainer.appendChild(this.authHeader);
        this.authHeader.startSlideInAnimation?.();

        this.authRefreshButton = document.createElement("auth-refresh-button");
        this.headerContainer.appendChild(this.authRefreshButton);

        console.log(
          "[HeaderController] ensureHeader: Header of type:",
          type,
          "created.",
        );
      } else if (type === "permission") {
        this.permissionHeader = document.createElement("permission-setup");
        this.permissionHeader.addEventListener("request-resize", (e) => {
          this._resizeForPermissionHeader(e.detail.height).catch(
            logFailure({ action: "_resizeForPermissionHeader" }),
          );
        });
        this.permissionHeader.addEventListener(
          "request-auth",
          this.handlePermissionLoginRequest,
        );
        this.permissionHeader.continueCallback = async () => {
          if (window.api && window.api.headerController) {
            console.log(
              "[HeaderController] Re-initializing model state after permission grant...",
            );
            await window.api.headerController.reInitializeModelState();
          }
          try {
            const userState = await window.api?.common.getCurrentUser();
            const isLoggedIn = !!(userState && userState.isLoggedIn);
            if (!isLoggedIn) {
              console.warn(
                "[HeaderController] Continue blocked: user not logged in",
              );
              return;
            }
          } catch {
            console.warn(
              "[HeaderController] Continue blocked due to failed user check",
            );
            return;
          }
          this.transitionToMainHeader().catch(
            logFailure({ action: "transitionToMainHeader" }),
          );
        };
        this.headerContainer.appendChild(this.permissionHeader);
      } else {
        this.mainHeader = document.createElement("main-header");
        this.headerContainer.appendChild(this.mainHeader);
        this.mainHeader.startSlideInAnimation?.();

        this.dragHandle = document.createElement("drag-handle");
        this.headerContainer.appendChild(this.dragHandle);
      }

      this.currentHeaderType = type;
      this.notifyHeaderState(type);
    };

    console.log("[HeaderController] Manager initialized");

    if (this.devOverride) {
      this.applyDevOverride().catch(logFailure({ action: "applyDevOverride" }));
    } else {
      this._bootstrap().catch(logFailure({ action: "_bootstrap" }));
    }

    if (window.api) {
      window.api.headerController.onUserStateChanged((event, userState) => {
        console.log(
          "[HeaderController] Received user state change:",
          userState,
        );
        if (this.devOverride && userState?.isLoggedIn) return;
        this.handleStateUpdate(userState).catch(
          logFailure({ action: "handleStateUpdate" }),
        );
      });

      window.api.headerController.onAuthFailed((event, { message }) => {
        console.error(
          "[HeaderController] Received auth failure from main process:",
          message,
        );
      });

      window.api.headerController.onAuthStarted(() => {
        if (this.authRefreshButton) {
          this.authRefreshButton.isLoggingIn = true;
          this.authRefreshButton.requestUpdate();
        }
      });

      window.api.headerController.onForceShowPermission(() => {
        console.log(
          "[HeaderController] Received force-show-permission command",
        );
        this.forceShowPermissionHeader().catch(
          logFailure({ action: "forceShowPermissionHeader" }),
        );
      });
    }
  }

  async applyDevOverride() {
    const type = String(this.devOverride).toLowerCase();
    switch (type) {
      case "auth":
        await this._resizeForAuth();
        this.ensureHeader("auth");
        break;
      case "permission":
        await this._resizeForPermissionHeader();
        this.ensureHeader("permission");
        break;
      case "main":
        await this._resizeForMain();
        this.ensureHeader("main");
        break;
      default:
        console.warn(
          "[HeaderController] Unknown DEV_HEADER_OVERRIDE:",
          this.devOverride,
        );
    }
    this.notifyHeaderState(type);
  }

  notifyHeaderState(stateOverride) {
    const state = stateOverride || this.currentHeaderType || "auth";
    if (window.api) {
      window.api.headerController.sendHeaderStateChanged(state);
    }
  }

  async _bootstrap() {
    if (window.api) {
      const userState = await window.api.common.getCurrentUser();
      console.log(
        "[HeaderController] Bootstrapping with initial user state:",
        userState,
      );
      if (!this.devOverride) {
        this.handleStateUpdate(userState).catch(
          logFailure({ action: "handleStateUpdate" }),
        );
      }
    } else {
      if (this.devOverride) {
        this.applyDevOverride().catch(
          logFailure({ action: "applyDevOverride" }),
        );
      } else {
        this.ensureHeader("auth");
      }
    }
  }

  async handleStateUpdate(userState) {
    const isLoggedIn = !!(userState && userState.isLoggedIn);
    if (!isLoggedIn) {
      await this.transitionToAuthHeader();
      return;
    }

    const permissionResult = await this.checkPermissions();
    if (permissionResult.success) {
      this.transitionToMainHeader().catch(
        logFailure({ action: "transitionToMainHeader" }),
      );
    } else {
      this.transitionToPermissionHeader().catch(
        logFailure({ action: "transitionToPermissionHeader" }),
      );
    }
  }

  async transitionToPermissionHeader() {
    if (this.currentHeaderType === "permission") {
      console.log(
        "[HeaderController] Already showing permission setup, skipping transition",
      );
      return;
    }

    const initialHeight = APP_CONTENT_HEIGHT;
    await this._resizeForPermissionHeader(initialHeight);
    this.ensureHeader("permission");
  }

  async forceShowPermissionHeader() {
    const initialHeight = APP_CONTENT_HEIGHT;
    await this._resizeForPermissionHeader(initialHeight);
    this.ensureHeader("permission");
  }

  async transitionToAuthHeader({ startLogin = false } = {}) {
    this.disableDevOverride();
    await this._resizeForAuth();

    if (this.currentHeaderType !== "auth") {
      this.ensureHeader("auth");
    }

    if (!this.authHeader) {
      this.authHeader = this.headerContainer.querySelector("auth-header");
    }
    if (!this.authRefreshButton) {
      this.authRefreshButton = this.headerContainer.querySelector(
        "auth-refresh-button",
      );
    }

    if (startLogin && this.authHeader?.startLogin) {
      try {
        if (this.authHeader.updateComplete) {
          await this.authHeader.updateComplete;
        }
      } catch (error) {
        console.warn(
          "[HeaderController] Auth header updateComplete rejected:",
          error,
        );
      }
      this.authHeader.startLogin({ ignoreDrag: true });
      if (this.authRefreshButton) {
        this.authRefreshButton.isLoggingIn = true;
        this.authRefreshButton.requestUpdate();
      }
    }
  }

  async transitionToMainHeader() {
    if (window.api) {
      try {
        const userState = await window.api.common.getCurrentUser();
        const isLoggedIn = !!(userState && userState.isLoggedIn);
        if (!isLoggedIn) {
          console.warn(
            "[HeaderController] Blocked transition to main: user not logged in",
          );
          return;
        }
      } catch {
        console.warn(
          "[HeaderController] Blocked transition to main: user check failed",
        );
        return;
      }
    }

    if (this.currentHeaderType === "main") {
      return this._resizeForMain();
    }

    await this._resizeForMain();
    this.ensureHeader("main");
  }

  async _resizeForMain() {
    if (!window.api) return;
    console.log("[HeaderController] _resizeForMain: Resizing window to 600x50");
    return window.api.headerController
      .resizeHeaderWindow({ width: 600, height: 50 })
      .catch(logFailure({ action: "resize the window for main" }));
  }

  async _resizeForAuth(height = 50) {
    if (!window.api) return;
    console.log(
      `[HeaderController] _resizeForAuth: Resizing window to 260x${height}`,
    );
    return window.api.headerController
      .resizeHeaderWindow({ width: 260, height })
      .catch(logFailure({ action: "resize the window for auth" }));
  }

  async _resizeForPermissionHeader(height) {
    if (!window.api) return;
    const finalHeight = height || APP_CONTENT_HEIGHT;
    return window.api.headerController
      .resizeHeaderWindow({ width: APP_CONTENT_WIDTH, height: finalHeight })
      .catch(logFailure({ action: "resize the window for permission setup" }));
  }

  async checkPermissions() {
    if (!window.api) {
      return { success: true };
    }

    try {
      const permissions =
        await window.api.headerController.checkSystemPermissions();
      console.log("[HeaderController] Current permissions:", permissions);

      if (!permissions.needsSetup) {
        return { success: true };
      }

      let errorMessage = "";
      if (!permissions.microphone && !permissions.screen) {
        errorMessage = "Microphone and screen recording access required";
      }

      return {
        success: false,
        error: errorMessage,
      };
    } catch (error) {
      console.error("[HeaderController] Error checking permissions:", error);
      return {
        success: false,
        error: "Failed to check permissions",
      };
    }
  }

  disableDevOverride() {
    if (this.devOverride) {
      console.log(
        "[HeaderController] Disabling dev header override at runtime",
      );
      this.devOverride = null;
    }
  }
}

window.addEventListener("DOMContentLoaded", () => {
  new HeaderTransitionManager();
});
