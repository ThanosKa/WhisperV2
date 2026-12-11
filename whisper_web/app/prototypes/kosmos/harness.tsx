"use client";

import * as React from "react";
import { Picker } from "./picker";
import { Shell } from "./whisper/shell";
import {
  routeFromSearch,
  routeToSearch,
  useWhisperState,
  WhisperProvider,
  type Route,
} from "./whisper/store";

/** The five Kosmos presets, in picker order. The ids match html[data-kosmos-preset] in kosmos.generated.css. */
const KOSMOS_PRESETS = [
  { id: "warm", name: "Warm" },
  { id: "soft", name: "Soft" },
  { id: "console", name: "Console" },
  { id: "night", name: "Night" },
  { id: "iris", name: "Iris" },
] as const;

type Mode = "light" | "dark";

type UrlState = { variant: number; mode: Mode; route: Route };

function readUrl(): UrlState {
  const params = new URLSearchParams(window.location.search);
  const v = Number.parseInt(params.get("v") ?? "", 10);
  return {
    variant: v >= 1 && v <= KOSMOS_PRESETS.length ? v - 1 : 0,
    mode: params.get("mode") === "dark" ? "dark" : "light",
    route: routeFromSearch(params),
  };
}

function writeUrl({ variant, mode, route }: UrlState) {
  const url = new URL(window.location.href);
  url.searchParams.set("v", String(variant + 1));
  url.searchParams.set("mode", mode);
  routeToSearch(route, url.searchParams);
  history.replaceState(null, "", url);
}

export function Harness() {
  const [url, setUrl] = React.useState<UrlState | null>(null);
  const store = useWhisperState();

  // The URL is the source of truth across reloads; read it once on the client.
  React.useLayoutEffect(() => setUrl(readUrl()), []);

  React.useLayoutEffect(() => {
    if (!url) return;
    writeUrl(url);
    const html = document.documentElement;
    html.dataset.kosmosPreset = KOSMOS_PRESETS[url.variant]!.id;
    html.classList.toggle("dark", url.mode === "dark");
    html.style.colorScheme = url.mode;
  }, [url]);

  // Fonts and the preset live on <html> so portals (menus, dialogs, toasts) get them too.
  React.useLayoutEffect(() => {
    const html = document.documentElement;
    const fontClasses = (
      document.querySelector<HTMLElement>("[data-font-classes]")?.dataset
        .fontClasses ?? ""
    )
      .split(" ")
      .filter(Boolean);
    html.classList.add(...fontClasses);
    return () => {
      html.classList.remove(...fontClasses, "dark");
      delete html.dataset.kosmosPreset;
      html.style.colorScheme = "";
    };
  }, []);

  const setVariant = React.useCallback(
    (variant: number) => setUrl((u) => (u ? { ...u, variant } : u)),
    [],
  );
  const toggleMode = React.useCallback(
    () =>
      setUrl((u) =>
        u ? { ...u, mode: u.mode === "dark" ? "light" : "dark" } : u,
      ),
    [],
  );
  const navigate = React.useCallback((route: Route) => {
    setUrl((u) => (u ? { ...u, route } : u));
    window.scrollTo(0, 0);
  }, []);
  const onExtraKey = React.useCallback(
    (key: string) => {
      if (key !== "d" && key !== "D") return false;
      toggleMode();
      return true;
    },
    [toggleMode],
  );

  if (!url) return null;

  return (
    <>
      <WhisperProvider store={store} route={url.route} navigate={navigate}>
        {/* Switching re-mounts the variant (the picker contract); the data lives above, so edits survive. */}
        <Shell key={url.variant} />
      </WhisperProvider>
      <button
        type="button"
        className="proto-mode"
        aria-label={`Switch to ${url.mode === "dark" ? "light" : "dark"} mode (D)`}
        onClick={toggleMode}
      >
        {url.mode === "dark" ? "Dark" : "Light"}
      </button>
      <Picker
        names={KOSMOS_PRESETS.map((p) => p.name)}
        current={url.variant}
        onChange={setVariant}
        onExtraKey={onExtraKey}
      />
    </>
  );
}
