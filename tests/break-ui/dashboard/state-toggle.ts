import { DATA_SETS, type DataSet } from "./fixture";

export const DASHBOARD_STATES = [
  ...DATA_SETS,
  "loading",
  "error",
  "signed-out",
] as const;

export type DashboardState = (typeof DASHBOARD_STATES)[number];

const LABELS = {
  demo: "Demo",
  worst: "Worst case",
  empty: "Empty",
  one: "One",
  many: "1,000 rows",
  loading: "Loading",
  error: "Error",
  "signed-out": "Signed out",
} satisfies Record<DashboardState, string>;

export const STATE_PARAM = "data";

export const dashboardStateOf = (
  value: string | undefined,
): DashboardState | null =>
  DASHBOARD_STATES.find((state) => state === value) ?? null;

export const dataSetIn = (state: DashboardState): DataSet =>
  DATA_SETS.find((dataSet) => dataSet === state) ?? "demo";

const STYLES = `
#break-ui-toggle { position: fixed; bottom: 12px; left: 50%; transform: translateX(-50%); z-index: 2147483647; display: flex; max-width: calc(100vw - 16px); overflow-x: auto; padding: 2px; border-radius: 8px; background: #d4d4d4; font: 12px/1.4 system-ui; }
#break-ui-toggle button { flex: none; border: 0; border-radius: 6px; padding: 4px 8px; background: transparent; color: #404040; font: inherit; cursor: pointer; }
#break-ui-toggle button[aria-pressed="true"] { background: #fff; color: #000; }
`;

export const toggleScript = (current: DashboardState): string => `<script>
addEventListener("load", () => {
  const style = document.createElement("style");
  style.textContent = ${JSON.stringify(STYLES)};
  const toggle = document.createElement("div");
  toggle.id = "break-ui-toggle";
  for (const [state, label] of ${JSON.stringify(Object.entries(LABELS))}) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.setAttribute("aria-pressed", String(state === ${JSON.stringify(current)}));
    button.addEventListener("click", () => {
      const url = new URL(location.href);
      url.searchParams.set(${JSON.stringify(STATE_PARAM)}, state);
      location.replace(url);
    });
    toggle.append(button);
  }
  document.documentElement.append(style, toggle);
});
</script>`;
