import "./harness.css";
import { useState } from "react";
import { createRoot } from "react-dom/client";
import { useMountEffect } from "@/renderer/shared/hooks/use-mount-effect";
import { HEADER_WINDOW_SIZES } from "@/renderer/header/header-state";
import {
  DATA_SETS,
  DATA_SET_LABELS,
  dataSetOf,
  type DataSet,
} from "./fixtures";

const WINDOWS = ["ask", "header", "sign-in"] as const;
type WindowKind = (typeof WINDOWS)[number];

const WINDOW_LABELS: Record<WindowKind, string> = {
  ask: "Ask",
  header: "Header",
  "sign-in": "Sign-in",
};

const ASK_WIDTH = 750;
const ASK_FIRST_HEIGHT = 400;
const HEADER_FIRST_SIZE = { width: 353, height: 47 };

const firstSize = (kind: WindowKind) =>
  kind === "ask"
    ? { width: ASK_WIDTH, height: ASK_FIRST_HEIGHT }
    : HEADER_FIRST_SIZE;

const windowOf = (value: string | null): WindowKind =>
  WINDOWS.find((kind) => kind === value) ?? "ask";

function Harness() {
  const params = new URLSearchParams(location.search);
  const [kind, setKind] = useState(windowOf(params.get("window")));
  const [data, setData] = useState(dataSetOf(params.get("data")));
  const [size, setSize] = useState(firstSize(kind));

  const choose = ({ next, set }: { next: WindowKind; set: DataSet }) => {
    const url = new URL(location.href);
    url.searchParams.set("window", next);
    url.searchParams.set("data", set);
    history.replaceState(null, "", url);
    setKind(next);
    setData(set);
    setSize(firstSize(next));
  };

  useMountEffect(() => {
    const listener = (event: MessageEvent) => {
      const message = event.data as {
        kind?: string;
        width?: number;
        height?: number;
      };
      if (message.kind !== "size" || message.height === undefined) return;
      const { width, height } = message;
      setSize((current) => ({ width: width ?? current.width, height }));
    };
    window.addEventListener("message", listener);
    return () => window.removeEventListener("message", listener);
  });

  const page = kind === "ask" ? "ask.html" : "header.html";
  return (
    <>
      <div className="stage">
        <iframe
          key={`${kind}-${data}`}
          title={WINDOW_LABELS[kind]}
          src={`${page}?window=${kind}&data=${data}`}
          style={{ width: size.width, height: size.height }}
        />
        <p className="size">
          {size.width} × {size.height} (main header{" "}
          {HEADER_WINDOW_SIZES.main.width} wide)
        </p>
      </div>
      <div className="toggles">
        <fieldset className="toggle" aria-label="Window">
          {WINDOWS.map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={option === kind}
              onClick={() => choose({ next: option, set: data })}
            >
              {WINDOW_LABELS[option]}
            </button>
          ))}
        </fieldset>
        <fieldset className="toggle" aria-label="Data">
          {DATA_SETS.map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={option === data}
              onClick={() => choose({ next: kind, set: option })}
            >
              {DATA_SET_LABELS[option]}
            </button>
          ))}
        </fieldset>
      </div>
    </>
  );
}

const container = document.getElementById("root");
if (container !== null) createRoot(container).render(<Harness />);
