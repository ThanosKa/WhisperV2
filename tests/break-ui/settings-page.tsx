import "@/renderer/settings/settings.css";
import { Settings } from "@/renderer/settings/settings";
import { mountWindow } from "@/renderer/shared/mount-window";
import { HEADER_FIXTURES, dataSetOf } from "./fixtures";
import { installApi } from "./stub-api";

const data = dataSetOf(new URLSearchParams(location.search).get("data"));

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
    auth: { getCurrentUser: () => Promise.resolve(HEADER_FIXTURES[data].user) },
    settings: {
      getTransparency: () => Promise.resolve(55),
      getContentProtectionStatus: () => Promise.resolve(true),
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
