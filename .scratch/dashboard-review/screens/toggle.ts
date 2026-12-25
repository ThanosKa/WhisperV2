const STATES = [
  { scenario: "full", label: "Demo" },
  { scenario: "worst", label: "Worst case" },
  { scenario: "empty", label: "Empty" },
  { scenario: "one", label: "One" },
  { scenario: "huge", label: "1,000 rows" },
];

const mount = (states: typeof STATES) => {
  const current = location.hostname.split(".")[0];
  const nav = document.createElement("nav");
  nav.setAttribute("aria-label", "Data set");
  nav.dataset["screensToggle"] = "";
  Object.assign(nav.style, {
    position: "fixed",
    bottom: "12px",
    left: "50%",
    transform: "translateX(-50%)",
    zIndex: "2147483647",
    display: "flex",
    gap: "2px",
    padding: "3px",
    background: "var(--muted)",
    boxShadow: "var(--shadow-popover)",
    borderRadius: "var(--radius-2xl)",
    font: "500 12px/1 system-ui, sans-serif",
    whiteSpace: "nowrap",
  });
  for (const state of states) {
    const link = document.createElement("a");
    const active = state.scenario === current;
    link.textContent = state.label;
    link.href = "#";
    if (active) link.setAttribute("aria-current", "true");
    Object.assign(link.style, {
      padding: "6px 10px",
      borderRadius: "var(--radius-xl)",
      textDecoration: "none",
      color: active ? "var(--foreground)" : "var(--muted-foreground)",
      background: active ? "var(--card)" : "transparent",
      boxShadow: active ? "var(--shadow-control)" : "none",
    });
    link.addEventListener("click", (event) => {
      event.preventDefault();
      const port = location.port ? `:${location.port}` : "";
      location.href = `${location.protocol}//${state.scenario}.localhost${port}${location.pathname}${location.search}`;
    });
    nav.append(link);
  }
  document.body.append(nav);
};

export const toggleScript = `<script>window.addEventListener("load",()=>(${mount.toString()})(${JSON.stringify(STATES)}))</script>`;
