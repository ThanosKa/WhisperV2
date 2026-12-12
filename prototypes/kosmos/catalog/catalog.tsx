// The component catalog: every Kosmos component the Whisper migration uses, one section each,
// in three columns. Desktop is Soft dark on today's glass over the call; Dashboard is Soft with
// a light/dark switch; Site is Kosmos restyled with WhisperAPP's own tokens (catalog.css).
// Each column has its own scope element and its own portal root, so menus, dialogs and toasts
// opened from a column keep that column's look.
import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { PortalContainerContext } from "@proto/lib/portal-container";
import { cn } from "@proto/lib/cn";
import { CallBackdrop } from "@proto/scene";
import { TooltipProvider } from "@proto/ui/tooltip";
import { Toaster } from "@proto/ui/sonner";
import { ColumnContext, GlassWindow, type Column } from "./column";
import { sections, type Section } from "./sections";

const columns: { id: Column; title: string; detail: string; app: string }[] = [
  { id: "desktop", title: "Desktop app", detail: "Soft dark on today's glass", app: "the desktop app" },
  { id: "dashboard", title: "Dashboard", detail: "Soft, light and dark", app: "the dashboard" },
  { id: "site", title: "Site", detail: "Kosmos with WhisperAPP colors", app: "the site" },
];

function scopeOf(column: Column, dark: boolean) {
  if (column === "site") return { className: "site-scope dark cat-scope" };
  return {
    "data-preset": "soft",
    className: cn("cat-scope", (column === "desktop" || dark) && "dark"),
  };
}

const toasterPosition = { desktop: "top-center", dashboard: "bottom-right", site: "bottom-left" } as const;

export function Catalog() {
  const [dark, setDark] = useState(false);
  const [portals, setPortals] = useState<Record<Column, HTMLElement | null>>({
    desktop: null,
    dashboard: null,
    site: null,
  });
  // One stable ref callback per column: a new function each render would detach and reattach,
  // set state twice and render forever.
  const [portalRefs] = useState(() => {
    const refFor = (column: Column) => (el: HTMLDivElement | null) =>
      setPortals((current) => (current[column] === el ? current : { ...current, [column]: el }));
    return { desktop: refFor("desktop"), dashboard: refFor("dashboard"), site: refFor("site") };
  });

  return (
    <TooltipProvider>
      <header className="sticky top-0 z-30 border-b border-black/10 bg-white/85 backdrop-blur-md">
        <div className="flex h-12 items-center gap-4 px-5">
          <strong className="text-[14px] font-semibold">Whisper on Kosmos Soft · component catalog</strong>
          <span className="text-[12px] text-gray-500">Throwaway prototype. Every control is live.</span>
          <span className="flex-1" />
          <a
            href="/?v=2"
            className="rounded-md px-2 py-1 text-[13px] font-medium text-blue-700 hover:bg-blue-50 focus-visible:outline-2 focus-visible:outline-blue-600"
          >
            ← Desktop scene
          </a>
        </div>
        <div className="grid grid-cols-[200px_1fr] border-t border-black/5">
          <span />
          <div className="grid grid-cols-3 gap-4 px-5 py-2">
            {columns.map((column) => (
              <div key={column.id} className="flex items-center gap-2 text-[12px]">
                <b className="font-semibold">{column.title}</b>
                <span className="text-gray-500">{column.detail}</span>
                {column.id === "dashboard" ? (
                  <span role="group" aria-label="Dashboard mode" className="ms-auto inline-flex rounded-md bg-black/5 p-0.5">
                    {(["light", "dark"] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        aria-pressed={(mode === "dark") === dark}
                        data-catalog-mode={mode}
                        onClick={() => setDark(mode === "dark")}
                        className="rounded px-2 py-0.5 capitalize text-gray-600 aria-pressed:bg-white aria-pressed:text-gray-900 aria-pressed:shadow-sm focus-visible:outline-2 focus-visible:outline-blue-600"
                      >
                        {mode}
                      </button>
                    ))}
                  </span>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      </header>

      <div className="grid grid-cols-[200px_1fr]">
        <nav aria-label="Components" className="sticky top-[86px] h-[calc(100vh-86px)] overflow-y-auto border-e border-black/10 py-3">
          <ol className="flex flex-col text-[13px]">
            {sections.map((section, i) => (
              <li key={section.id}>
                {section.group ? (
                  <p className="mt-3 mb-1 border-t border-black/10 px-4 pt-3 text-[11px] font-semibold tracking-wide text-gray-500 uppercase">
                    {section.group}
                  </p>
                ) : null}
                <a
                  href={`#${section.id}`}
                  className="flex gap-2 px-4 py-1 text-gray-700 hover:bg-black/5 hover:text-gray-950 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-600"
                >
                  <span className="w-5 text-end text-gray-400 tabular-nums">{i + 1}</span>
                  {section.title}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <main className="flex min-w-0 flex-col gap-10 px-5 py-6">
          {sections.map((section, i) => (
            <CatalogSection key={section.id} section={section} index={i} dark={dark} portals={portals} />
          ))}
        </main>
      </div>

      {columns.map((column) => (
        <div key={column.id} data-catalog-portal={column.id} {...scopeOf(column.id, dark)}>
          {/* Popups and toasts get separate roots: Base UI appends nodes to its container, and React
              crashed inserting a toast next to them when both shared one. */}
          <div ref={portalRefs[column.id]} />
          <Toaster id={column.id} position={toasterPosition[column.id]} />
        </div>
      ))}
    </TooltipProvider>
  );
}

function CatalogSection({
  section,
  index,
  dark,
  portals,
}: {
  section: Section;
  index: number;
  dark: boolean;
  portals: Record<Column, HTMLElement | null>;
}) {
  return (
    <section id={section.id} data-catalog-section={section.id} className="flex scroll-mt-24 flex-col gap-3">
      {section.group ? (
        <div className="mt-6 border-t border-black/10 pt-6">
          <p className="text-[22px] font-semibold">{section.group}</p>
          <p className="text-[13px] text-gray-500">
            Kosmos agent components, judged against what Ask does today. Each says whether it fits.
          </p>
        </div>
      ) : null}
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="text-[17px] font-semibold">
          <span className="me-2 text-gray-400 tabular-nums">{index + 1}</span>
          {section.title}
        </h2>
        {section.verdict ? (
          <span
            data-verdict={section.verdict.fits ? "fits" : "does-not-fit"}
            className={cn(
              "rounded-full px-2 py-0.5 text-[12px] font-semibold",
              section.verdict.fits ? "bg-emerald-100 text-emerald-800" : "bg-gray-200 text-gray-700",
            )}
          >
            {section.verdict.fits ? "Fits" : "Does not fit"}
          </span>
        ) : null}
        {section.verdict ? <p className="text-[13px] text-gray-600">{section.verdict.why}</p> : null}
        {section.note ? <p className="text-[13px] text-gray-500">{section.note}</p> : null}
      </div>
      <div
        className="grid gap-4"
        style={{ gridTemplateColumns: section.wide ? "minmax(0,0.75fr) minmax(0,1.6fr) minmax(0,0.75fr)" : "repeat(3, minmax(0, 1fr))" }}
      >
        {columns.map((column) => {
          const render = section[column.id];
          if (!render)
            return (
              <div
                key={column.id}
                data-catalog-cell={column.id}
                data-unused=""
                className="flex min-h-24 items-center justify-center rounded-xl border border-dashed border-black/15 px-4 text-center text-[12px] text-gray-400"
              >
                Not used in {column.app}
              </div>
            );
          return (
            <ColumnContext key={column.id} value={column.id}>
              <PortalContainerContext value={portals[column.id]}>
                <div data-catalog-cell={column.id} className="min-w-0">
                  {column.id === "desktop" ? (
                    <DesktopStage bare={section.desktopBare}>{render()}</DesktopStage>
                  ) : (
                    <div
                      {...scopeOf(column.id, dark)}
                      className={cn(
                        scopeOf(column.id, dark).className,
                        "h-full rounded-xl bg-background p-5 text-body text-foreground ring-1 ring-black/10",
                      )}
                    >
                      {render()}
                    </div>
                  )}
                </div>
              </PortalContainerContext>
            </ColumnContext>
          );
        })}
      </div>
    </section>
  );
}

/** The call, scaled to fill the cell, with the content in a glass window over it. */
function DesktopStage({ children, bare }: { children: ReactNode; bare?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [call, setCall] = useState<CSSProperties>({ transform: "scale(0.5)" });

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      const { width, height } = el.getBoundingClientRect();
      const scale = Math.max(width / 1440, height / 900, 0.5);
      const x = (width - 1440 * scale) / 2;
      const y = (height - 900 * scale) / 2;
      setCall({ transform: `translate(${x}px, ${y}px) scale(${scale})` });
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref} {...scopeOf("desktop", true)} className="cat-scope dark cat-desktop-stage h-full p-5 text-body">
      <div className="cat-call" style={call}>
        <CallBackdrop />
      </div>
      {bare ? <div className="relative flex flex-col gap-3">{children}</div> : <GlassWindow>{children}</GlassWindow>}
    </div>
  );
}
