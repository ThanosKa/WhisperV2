// A Mac desktop during a video call, with Whisper's overlay windows placed the way
// src/main/window/window-layout.ts places them on a 1440×900 screen (menu bar 25px):
// header 21px under the menu bar, Listen and Ask 8px under the header (Listen pinned to
// x = 8 because Ask is centered and 750 wide), Settings 5px under the header.
import { useLayoutEffect, useRef, useState } from "react";
import { useMain } from "@proto/fake/main";
import { AskWindow } from "@proto/windows/ask";
import { HeaderBar } from "@proto/windows/header";
import { ListenWindow } from "@proto/windows/listen";
import { SettingsWindow } from "@proto/windows/settings";
import { OverlayWindow } from "@proto/windows/shell";

const HEADER_Y = 25 + 21;
const HEADER_H = 47;
const FEATURE_Y = HEADER_Y + HEADER_H + 8;

export function Scene() {
  const main = useMain();
  const headerRef = useRef<HTMLDivElement>(null);
  const [headerWidth, setHeaderWidth] = useState(353);

  useLayoutEffect(() => {
    const el = headerRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setHeaderWidth(Math.round(el.offsetWidth)));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const headerX = Math.round(720 - headerWidth / 2);
  const askX = 416;
  const settingsX = headerX + headerWidth - 240 + 100;
  const shown = main.windowsVisible;

  return (
    <div className="proto-desktop" data-slot="desktop">
      <CallBackdrop />

      {shown ? (
        <>
          <OverlayWindow
            name="header"
            style={{ left: headerX, top: HEADER_Y, height: HEADER_H }}
            className="w-max"
          >
            <HeaderBar ref={headerRef} />
          </OverlayWindow>

          {main.listenVisible && main.listenStatus !== "beforeSession" ? (
            <OverlayWindow name="listen" style={{ left: 8, top: FEATURE_Y, width: 400, height: 440 }}>
              <ListenWindow />
            </OverlayWindow>
          ) : null}

          {main.askVisible ? (
            <OverlayWindow name="ask" style={{ left: askX, top: FEATURE_Y, width: 750 }}>
              <AskWindow />
            </OverlayWindow>
          ) : null}

          {main.settingsVisible ? (
            <OverlayWindow
              name="settings"
              style={{ left: settingsX, top: HEADER_Y + HEADER_H + 5, width: 240 }}
              onMouseEnter={() => window.api.settings.show()}
              onMouseLeave={() => window.api.settings.hide()}
            >
              <SettingsWindow />
            </OverlayWindow>
          ) : null}
        </>
      ) : null}

      {main.toast ? (
        <div role="status" data-slot="overlay-window" data-window="toast" className="proto-toast text-small text-foreground">
          {main.toast}
        </div>
      ) : null}
    </div>
  );
}

// The call behind the overlay, drawn in CSS: a menu bar and a meeting app with four video tiles.
export function CallBackdrop() {
  const people = [
    { name: "Maya Chen · Northwind", tone: "a", speaking: true },
    { name: "Daniel Ortiz", tone: "b", speaking: false },
    { name: "Priya Raman", tone: "c", speaking: false },
    { name: "You", tone: "d", speaking: false },
  ];
  return (
    <div aria-hidden className="proto-backdrop">
      <div className="proto-menubar">
        <span className="proto-apple" />
        <b>Meet</b>
        <span>File</span>
        <span>Edit</span>
        <span>View</span>
        <span>Window</span>
        <span>Help</span>
        <span className="proto-menubar-end">Thu 11 Dec 14:32</span>
      </div>
      <div className="proto-call">
        <div className="proto-call-title">Northwind × Ledgerline: discovery</div>
        <div className="proto-call-grid">
          {people.map((person) => (
            <div key={person.name} className="proto-tile" data-tone={person.tone} data-speaking={person.speaking || undefined}>
              <div className="proto-person" />
              <span className="proto-tile-name">{person.name}</span>
            </div>
          ))}
        </div>
        <div className="proto-call-bar">
          <span />
          <span />
          <span data-end="" />
          <span />
        </div>
      </div>
    </div>
  );
}
