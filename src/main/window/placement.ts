import type { Rectangle } from "electron";
import type { PanelContent } from "@/shared/ipc-channels";
import { PANEL_HEIGHT, type Panel } from "@/shared/panel-height";
import { HEADER_SIZE } from "./window-catalog";

export type Point = { x: number; y: number };
export type Size = { width: number; height: number };
export type Direction = "left" | "right" | "up" | "down";
export type PanelFrames = Partial<Record<Panel, Rectangle>>;
type PanelSize = PanelContent & { width: number };
type PanelRoom = { side: "above" | "below"; height: number };

const PANEL_GAP = 8;
const POPOVER_GAP = 5;
const POPOVER_MARGIN = 10;
const SCREEN_MARGIN = 10;
const STEP_PX = 80;
const TALLEST_PANEL = Math.max(
  ...Object.values(PANEL_HEIGHT).map(({ max }) => max),
);
const STEP_BY_DIRECTION: Record<Direction, Point> = {
  left: { x: -STEP_PX, y: 0 },
  right: { x: STEP_PX, y: 0 },
  up: { x: 0, y: -STEP_PX },
  down: { x: 0, y: STEP_PX },
};
const TOAST = { width: 270, height: 125, gap: 10 };
const HEADER_TOP = 21;

const within = ({
  value,
  low,
  high,
}: {
  value: number;
  low: number;
  high: number;
}) => Math.max(low, Math.min(high, value));

const right = (r: Rectangle) => r.x + r.width;
const bottom = (r: Rectangle) => r.y + r.height;

export function keptOnScreen({
  point,
  size,
  screen,
}: {
  point: Point;
  size: Size;
  screen: Rectangle;
}): Point {
  return {
    x: within({
      value: point.x,
      low: screen.x,
      high: right(screen) - size.width,
    }),
    y: within({
      value: point.y,
      low: screen.y,
      high: bottom(screen) - size.height,
    }),
  };
}

export function startingHeader({ screen }: { screen: Rectangle }): Rectangle {
  return {
    ...HEADER_SIZE,
    x: Math.round(screen.x + (screen.width - HEADER_SIZE.width) / 2),
    y: screen.y + HEADER_TOP,
  };
}

export function panelRoom({
  header,
  screen,
}: {
  header: Rectangle;
  screen: Rectangle;
}): PanelRoom {
  const above = header.y - PANEL_GAP - (screen.y + SCREEN_MARGIN);
  const below = bottom(screen) - SCREEN_MARGIN - (bottom(header) + PANEL_GAP);
  return below >= TALLEST_PANEL || below > above
    ? { side: "below", height: below }
    : { side: "above", height: above };
}

const panelHeight = ({
  panel,
  content: { height, menuRoom },
  room,
}: {
  panel: Panel;
  content: PanelContent;
  room: PanelRoom;
}): number =>
  Math.min(
    room.height,
    within({
      value: height,
      low: PANEL_HEIGHT[panel].min,
      high: PANEL_HEIGHT[panel].max,
    }) + menuRoom,
  );

export function panelFrames({
  header,
  screen,
  listen,
  ask,
}: {
  header: Rectangle;
  screen: Rectangle;
  listen: PanelSize | null;
  ask: PanelSize | null;
}): PanelFrames {
  const room = panelRoom({ header, screen });
  const centre = header.x - screen.x + header.width / 2;
  const frame = ({
    panel,
    size,
    offsetX,
  }: {
    panel: Panel;
    size: PanelSize;
    offsetX: number;
  }): Rectangle => {
    const height = Math.round(panelHeight({ panel, content: size, room }));
    return {
      x: Math.round(screen.x + offsetX),
      y: Math.round(
        room.side === "above"
          ? header.y - PANEL_GAP - height
          : bottom(header) + PANEL_GAP,
      ),
      width: size.width,
      height,
    };
  };

  if (listen && ask) {
    const rowWidth = listen.width + PANEL_GAP + ask.width;
    const centredLeft = centre - ask.width / 2 - PANEL_GAP - listen.width;
    const rowLeft = Math.min(
      Math.max(centredLeft, PANEL_GAP),
      screen.width - PANEL_GAP - rowWidth,
    );
    return {
      listen: frame({ panel: "listen", size: listen, offsetX: rowLeft }),
      ask: frame({
        panel: "ask",
        size: ask,
        offsetX: rowLeft + listen.width + PANEL_GAP,
      }),
    };
  }

  const only = ask ? "ask" : listen ? "listen" : null;
  const size = ask ?? listen;
  if (!only || !size) return {};
  const left = within({
    value: centre - size.width / 2,
    low: PANEL_GAP,
    high: screen.width - PANEL_GAP - size.width,
  });
  return { [only]: frame({ panel: only, size, offsetX: left }) };
}

function popoverSpot({
  x,
  header,
  size,
  screen,
}: {
  x: number;
  header: Rectangle;
  size: Size;
  screen: Rectangle;
}): Point {
  const inset: Rectangle = {
    x: screen.x + POPOVER_MARGIN,
    y: screen.y + POPOVER_MARGIN,
    width: screen.width - 2 * POPOVER_MARGIN,
    height: screen.height - 2 * POPOVER_MARGIN,
  };
  const spot = keptOnScreen({
    point: { x, y: bottom(header) + POPOVER_GAP },
    size,
    screen: inset,
  });
  return { x: Math.round(spot.x), y: Math.round(spot.y) };
}

export function settingsSpot({
  header,
  settings,
  screen,
}: {
  header: Rectangle;
  settings: Size;
  screen: Rectangle;
}): Point {
  return popoverSpot({
    x: right(header) - settings.width + 100,
    header,
    size: settings,
    screen,
  });
}

export function settingsFrame({
  header,
  settings,
  screen,
}: {
  header: Rectangle;
  settings: Size;
  screen: Rectangle;
}): Rectangle {
  const size = {
    width: settings.width,
    height: Math.min(settings.height, screen.height - 2 * POPOVER_MARGIN),
  };
  return { ...settingsSpot({ header, settings: size, screen }), ...size };
}

export function planSpot({
  header,
  plan,
  screen,
}: {
  header: Rectangle;
  plan: Size;
  screen: Rectangle;
}): Point {
  return popoverSpot({ x: header.x + 12, header, size: plan, screen });
}

export function toastFrame({ header }: { header: Rectangle }): Rectangle {
  return {
    x: Math.round(header.x + (header.width - TOAST.width) / 2),
    y: Math.round(bottom(header) + TOAST.gap),
    width: TOAST.width,
    height: TOAST.height,
  };
}

export function resizedHeader({
  header,
  size,
  screen,
}: {
  header: Rectangle;
  size: Size;
  screen: Rectangle;
}): Rectangle {
  const x = Math.round(header.x + (header.width - size.width) / 2);
  return {
    x: within({ value: x, low: screen.x, high: right(screen) - size.width }),
    y: header.y,
    ...size,
  };
}

export function steppedHeader({
  header,
  direction,
  screen,
}: {
  header: Rectangle;
  direction: Direction;
  screen: Rectangle;
}): Point {
  const step = STEP_BY_DIRECTION[direction];
  return keptOnScreen({
    point: { x: header.x + step.x, y: header.y + step.y },
    size: header,
    screen,
  });
}

export function snappedHeader({
  header,
  direction,
  screen,
}: {
  header: Rectangle;
  direction: Direction;
  screen: Rectangle;
}): Point {
  switch (direction) {
    case "left":
      return { x: screen.x, y: header.y };
    case "right":
      return { x: right(screen) - header.width, y: header.y };
    case "up":
      return { x: header.x, y: screen.y };
    case "down":
      return { x: header.x, y: bottom(screen) - header.height };
  }
}

export function carriedToScreen({
  frame,
  from,
  to,
}: {
  frame: Rectangle;
  from: Rectangle;
  to: Rectangle;
}): Point {
  const share = {
    x: (frame.x - from.x) / from.width,
    y: (frame.y - from.y) / from.height,
  };
  const spot = keptOnScreen({
    point: { x: to.x + to.width * share.x, y: to.y + to.height * share.y },
    size: frame,
    screen: to,
  });
  return { x: Math.round(spot.x), y: Math.round(spot.y) };
}
