import "@/renderer/settings/settings.css";
import { Settings } from "@/renderer/settings/settings";
import { mountWindow } from "@/renderer/shared/mount-window";
import type { UserState } from "@/shared/ipc-types";
import { HEADER_FIXTURES, dataSetOf } from "./fixtures";
import { emit, installApi } from "./stub-api";

let stealth = true;

const query = new URLSearchParams(location.search);
const data = dataSetOf(query.get("data"));
const update = query.get("update");

const user: UserState = query.has("signed-out")
  ? { isLoggedIn: false, currentUser: null }
  : HEADER_FIXTURES[data].user;

const display = ({ id, name }: { id: number; name: string }) => ({
  id,
  name,
  isPrimary: id === 1,
  bounds: { x: 0, y: 0, width: 1440, height: 900 },
  workArea: { x: 0, y: 25, width: 1440, height: 875 },
  scaleFactor: 2,
});

installApi({
  isMac: HEADER_FIXTURES[data].isMac,
  handlers: {
    auth: { getCurrentUser: () => Promise.resolve(user) },
    settings: {
      getTransparency: () => Promise.resolve(55),
      getContentProtectionStatus: () => Promise.resolve(stealth),
      toggleContentProtection: () => {
        stealth = !stealth;
        return Promise.resolve(stealth);
      },
      getErrorReports: () => Promise.resolve(true),
      setErrorReports: ({ enabled }) => Promise.resolve(enabled),
      checkForUpdates: () => {
        if (update === "failed") {
          emit({ channel: "app:update-error", args: [{ error: "offline" }] });
        }
        if (update === "ready") {
          emit({
            channel: "app:update-downloaded",
            args: [
              { version: "2.0.1", releaseDate: "2026-01-01", releaseName: "" },
            ],
          });
        }
        return Promise.resolve({ success: true });
      },
      getAppVersion: () => Promise.resolve("2.0.0"),
      getDisplays: () =>
        Promise.resolve({
          currentDisplayId: 1,
          displays:
            data === "worst"
              ? [
                  display({ id: 1, name: "Built-in Retina Display" }),
                  display({
                    id: 2,
                    name: "Northwind UltraSharp 49 Curved Monitor",
                  }),
                  display({ id: 3, name: "Sidecar" }),
                ]
              : [],
        }),
    },
  },
});

mountWindow({ app: <Settings /> });
