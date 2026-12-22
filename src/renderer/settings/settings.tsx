import { Button } from "@whisper/ui/components/button";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@whisper/ui/components/tabs";
import { useEffectEvent, useState, type ReactNode } from "react";
import { useIpcEvent } from "@/renderer/shared/hooks/use-ipc-event";
import { useMountEffect } from "@/renderer/shared/hooks/use-mount-effect";
import type { DisplayList } from "@/shared/ipc-types";
import { AccountTab } from "./account-tab";
import { GeneralTab } from "./general-tab";
import {
  accountOf,
  nextUpdateStatus,
  type Account,
  type UpdateEvent,
  type UpdateStatus,
} from "./settings-state";

const NO_DISPLAYS: DisplayList = { currentDisplayId: null, displays: [] };

const CONTAINER =
  "block max-h-screen w-85 cursor-default overflow-y-auto overscroll-contain rounded-2xl p-4 font-sans text-foreground select-none " +
  "[&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-border [&::-webkit-scrollbar-track]:bg-transparent";

const fitWindow = (content: HTMLDivElement) => {
  const shell = content.parentElement;
  if (!shell) return;
  const fit = () =>
    window.api.settings.adjustWindowHeight({
      height: shell.scrollHeight + shell.offsetHeight - shell.clientHeight,
    });
  fit();
  const observer = new ResizeObserver(fit);
  observer.observe(content);
  return () => observer.disconnect();
};

export function Settings() {
  const [account, setAccount] = useState<Account | null>(null);
  const [stealth, setStealth] = useState<boolean | null>(null);
  const [displayList, setDisplayList] = useState<DisplayList>(NO_DISPLAYS);
  const [loggingOut, setLoggingOut] = useState(false);
  const [updateStatus, setUpdateStatus] = useState<UpdateStatus>("idle");
  const [appVersion, setAppVersion] = useState<string | null>(null);

  const loadDisplays = () =>
    window.api.settings
      .getDisplays()
      .then((result) => {
        if (Array.isArray(result.displays)) setDisplayList(result);
      })
      .catch((error: unknown) =>
        console.warn("[Settings] Failed to load the displays:", error),
      );

  const loadAccount = () =>
    window.api.auth
      .getCurrentUser()
      .then((userState) => setAccount(accountOf({ userState })))
      .catch((error: unknown) => {
        console.warn("[Settings] Failed to load the account:", error);
        setAccount({ kind: "signed-out" });
      });

  const loadStealth = () =>
    window.api.settings
      .getContentProtectionStatus()
      .then(setStealth)
      .catch((error: unknown) =>
        console.warn("[Settings] Failed to load Stealth Mode:", error),
      );

  useIpcEvent({
    channel: "auth:user-state-changed",
    listener: (userState) => {
      setAccount(accountOf({ userState }));
      setLoggingOut(false);
    },
  });
  const onUpdateEvent = (event: UpdateEvent) => () =>
    setUpdateStatus((current) => nextUpdateStatus({ current, event }));
  useIpcEvent({
    channel: "app:update-available",
    listener: onUpdateEvent("app:update-available"),
  });
  useIpcEvent({
    channel: "app:update-downloaded",
    listener: onUpdateEvent("app:update-downloaded"),
  });
  useIpcEvent({
    channel: "app:update-not-available",
    listener: onUpdateEvent("app:update-not-available"),
  });
  useIpcEvent({
    channel: "app:update-error",
    listener: onUpdateEvent("app:update-error"),
  });

  const checkForUpdates = () => {
    window.api.settings.checkForUpdates().catch(() => undefined);
  };

  const loadOnMount = useEffectEvent(() => {
    void loadAccount();
    void loadStealth();
    void loadDisplays();
    window.api.settings
      .getAppVersion()
      .then((version) => setAppVersion(version))
      .catch(() => setAppVersion("unknown"));
    checkForUpdates();
  });

  useMountEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") window.api.settings.hide();
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  });

  useMountEffect(() => loadOnMount());

  const toggleStealth = () => {
    window.api.settings
      .toggleContentProtection()
      .then(setStealth)
      .catch(() => undefined);
  };

  const selectDisplay = (displayId: number) => {
    window.api.settings
      .moveToDisplay({ displayId })
      .then((result) => {
        if (result.success)
          setDisplayList((current) => ({
            ...current,
            currentDisplayId: displayId,
          }));
      })
      .catch(() => undefined);
  };

  const logout = () => {
    setLoggingOut(true);
    window.api.settings
      .signOut()
      .catch(() => undefined)
      .finally(() => setLoggingOut(false));
  };

  const installUpdate = () => {
    window.api.settings.installUpdate().catch(() => setUpdateStatus("failed"));
  };

  const retryUpdate = () => {
    setUpdateStatus("idle");
    checkForUpdates();
  };

  return (
    <div
      data-glass="solid"
      className={CONTAINER}
      onMouseEnter={() => {
        window.api.settings.show();
        void loadDisplays();
      }}
      onMouseLeave={() => window.api.settings.hide()}
    >
      <div ref={fitWindow} className="flex flex-col">
        <h1 className="sr-only">Settings</h1>
        <Tabs defaultValue="general" className="settings-tabs gap-3">
          <TabsList aria-label="Settings">
            <TabsTrigger value="general">General</TabsTrigger>
            <TabsTrigger value="account">Account</TabsTrigger>
          </TabsList>
          <div className="grid grid-cols-[minmax(0,1fr)]">
            <Panel value="general">
              <GeneralTab
                stealth={stealth}
                onToggleStealth={toggleStealth}
                displayList={displayList}
                onSelectDisplay={selectDisplay}
              />
            </Panel>
            <Panel value="account">
              <AccountTab
                account={account}
                loggingOut={loggingOut}
                onLogout={logout}
                appVersion={appVersion}
                updateStatus={updateStatus}
                onRetryUpdate={retryUpdate}
              />
            </Panel>
          </div>
        </Tabs>
        {updateStatus === "ready" && (
          <div className="flex items-center justify-between gap-4 pt-4">
            <span className="text-body font-medium">An update is ready</span>
            <Button size="sm" variant="primary" onClick={installUpdate}>
              Update &amp; Restart
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

function Panel({ value, children }: { value: string; children: ReactNode }) {
  return (
    <TabsContent
      value={value}
      keepMounted
      tabIndex={-1}
      className="col-start-1 row-start-1 flex flex-col data-hidden:invisible"
      render={({ hidden: _hidden, ...props }) => <div {...props} />}
    >
      {children}
    </TabsContent>
  );
}
