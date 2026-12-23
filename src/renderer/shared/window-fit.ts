import { useRef } from "react";
import type { PanelContent, PanelFit } from "@/shared/ipc-channels";
import { PANEL_HEIGHT, type Panel } from "@/shared/panel-height";
import { wholeHeight } from "./window-fit-state";

export function watchHeight({
  frame,
  shrinking,
  onHeight,
}: {
  frame: HTMLElement;
  shrinking: HTMLElement[];
  onHeight: (height: number) => void;
}): () => void {
  const report = () => onHeight(wholeHeight({ frame, shrinking }));
  const observer = new ResizeObserver(report);
  observer.observe(frame);
  for (const box of shrinking) {
    observer.observe(box);
    for (const content of box.children) observer.observe(content);
  }
  report();
  return () => observer.disconnect();
}

export const insideWindow = ({ panel }: { panel: Panel }) => {
  const { min, max } = PANEL_HEIGHT[panel];
  return {
    minHeight: `min(100vh, ${min}px)`,
    maxHeight: `min(100vh, ${max}px)`,
  };
};

export function usePanelFit({
  adjust,
}: {
  adjust: (content: PanelContent) => Promise<PanelFit>;
}) {
  const content = useRef<PanelContent>({ height: 0, menuRoom: 0 });
  const send = (change: Partial<PanelContent>) => {
    content.current = { ...content.current, ...change };
    return adjust(content.current);
  };
  return {
    fitTo: (height: number) => {
      send({ height }).catch(() => undefined);
    },
    makeMenuRoom: ({ menuRoom }: { menuRoom: number }) => send({ menuRoom }),
  };
}
