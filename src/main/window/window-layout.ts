import type { Rectangle } from "electron";
import { HEADER_SIZE } from "./window-catalog";

export type Position = { x: number; y: number };
export type Size = { width: number; height: number };
export type Direction = "left" | "right" | "up" | "down";
export type WindowLayout = Partial<Record<"listen" | "ask", Rectangle>>;

const FEATURE_PAD = 8;
const BELOW_HEADER_GAP = 5;
const SCREEN_MARGIN = 10;
const STEP = 80;
const ROOM_FOR_WINDOWS = 400;
const ROOM_BESIDE = 800;
const RECOVERY_TOAST = { width: 270, height: 125, gap: 10 };

const clamp = ({
  value,
  min,
  max,
}: {
  value: number;
  min: number;
  max: number;
}) => Math.max(min, Math.min(max, value));

const rounded = ({ x, y, width, height }: Rectangle): Rectangle => ({
  x: Math.round(x),
  y: Math.round(y),
  width,
  height,
});

const placed = ({ x, y, size }: Position & { size: Size }): Rectangle =>
  rounded({ x, y, width: size.width, height: size.height });

const opensAbove = ({
  header,
  workArea,
}: {
  header: Rectangle;
  workArea: Rectangle;
}) => {
  const spaceLeft = header.x - workArea.x;
  const spaceRight = workArea.width - (spaceLeft + header.width);
  const spaceAbove = header.y - workArea.y;
  const spaceBelow = workArea.height - (spaceAbove + header.height);
  const relativeX = (spaceLeft + header.width / 2) / workArea.width;
  if (spaceBelow >= ROOM_FOR_WINDOWS) return false;
  if (spaceAbove >= ROOM_FOR_WINDOWS) return true;
  if (relativeX < 0.3 && spaceRight >= ROOM_BESIDE) return false;
  if (relativeX > 0.7 && spaceLeft >= ROOM_BESIDE) return false;
  return spaceAbove >= spaceBelow;
};

export function initialHeaderBounds({
  workArea,
}: {
  workArea: Rectangle;
}): Rectangle {
  return {
    x: Math.round((workArea.width - HEADER_SIZE.width) / 2),
    y: workArea.y + 21,
    ...HEADER_SIZE,
  };
}

export function featureWindowLayout({
  header,
  workArea,
  ask,
  listen,
}: {
  header: Rectangle;
  workArea: Rectangle;
  ask: Size | null;
  listen: Size | null;
}): WindowLayout {
  const above = opensAbove({ header, workArea });
  const centerX = header.x - workArea.x + header.width / 2;
  const yFor = (size: Size) =>
    above
      ? header.y - FEATURE_PAD - size.height
      : header.y + header.height + FEATURE_PAD;

  if (ask && listen) {
    let askX = centerX - ask.width / 2;
    let listenX = askX - listen.width - FEATURE_PAD;
    if (listenX < FEATURE_PAD) {
      listenX = FEATURE_PAD;
      askX = listenX + listen.width + FEATURE_PAD;
    }
    if (askX + ask.width > workArea.width - FEATURE_PAD) {
      askX = workArea.width - FEATURE_PAD - ask.width;
      listenX = askX - listen.width - FEATURE_PAD;
    }
    return {
      ask: placed({ x: askX + workArea.x, y: yFor(ask), size: ask }),
      listen: placed({
        x: listenX + workArea.x,
        y: yFor(listen),
        size: listen,
      }),
    };
  }

  const name = ask ? "ask" : "listen";
  const size = ask ?? listen;
  if (!size) return {};
  const x = clamp({
    value: centerX - size.width / 2,
    min: FEATURE_PAD,
    max: workArea.width - size.width - FEATURE_PAD,
  });
  return { [name]: placed({ x: x + workArea.x, y: yFor(size), size }) };
}

function belowHeader({
  header,
  size,
  workArea,
  x,
}: {
  header: Rectangle;
  size: Size;
  workArea: Rectangle;
  x: number;
}): Position {
  const y = header.y + header.height + BELOW_HEADER_GAP;
  return {
    x: Math.round(
      clamp({
        value: x,
        min: workArea.x + SCREEN_MARGIN,
        max: workArea.x + workArea.width - size.width - SCREEN_MARGIN,
      }),
    ),
    y: Math.round(
      clamp({
        value: y,
        min: workArea.y + SCREEN_MARGIN,
        max: workArea.y + workArea.height - size.height - SCREEN_MARGIN,
      }),
    ),
  };
}

export function settingsPosition({
  header,
  settings,
  workArea,
}: {
  header: Rectangle;
  settings: Size;
  workArea: Rectangle;
}): Position {
  const x = header.x + header.width - settings.width + 100;
  return belowHeader({ header, size: settings, workArea, x });
}

export function planPosition({
  header,
  plan,
  workArea,
}: {
  header: Rectangle;
  plan: Size;
  workArea: Rectangle;
}): Position {
  return belowHeader({ header, size: plan, workArea, x: header.x + 12 });
}

export function recoveryToastBounds({
  header,
}: {
  header: Rectangle;
}): Rectangle {
  return rounded({
    x: header.x + header.width / 2 - RECOVERY_TOAST.width / 2,
    y: header.y + header.height + RECOVERY_TOAST.gap,
    width: RECOVERY_TOAST.width,
    height: RECOVERY_TOAST.height,
  });
}

export function headerResize({
  header,
  workArea,
  width,
  height,
}: {
  header: Rectangle;
  workArea: Rectangle;
  width: number;
  height: number;
}): Rectangle {
  const x = Math.round(header.x + header.width / 2 - width / 2);
  return {
    x: clamp({
      value: x,
      min: workArea.x,
      max: workArea.x + workArea.width - width,
    }),
    y: header.y,
    width,
    height,
  };
}

export function clampToWorkArea({
  position,
  size,
  workArea,
}: {
  position: Position;
  size: Size;
  workArea: Rectangle;
}): Position {
  return {
    x: clamp({
      value: position.x,
      min: workArea.x,
      max: workArea.x + workArea.width - size.width,
    }),
    y: clamp({
      value: position.y,
      min: workArea.y,
      max: workArea.y + workArea.height - size.height,
    }),
  };
}

export function stepPosition({
  header,
  direction,
  workArea,
}: {
  header: Rectangle;
  direction: Direction;
  workArea: Rectangle;
}): Position {
  const step = {
    left: { x: -STEP, y: 0 },
    right: { x: STEP, y: 0 },
    up: { x: 0, y: -STEP },
    down: { x: 0, y: STEP },
  }[direction];
  return clampToWorkArea({
    position: { x: header.x + step.x, y: header.y + step.y },
    size: header,
    workArea,
  });
}

export function edgePosition({
  header,
  direction,
  workArea,
}: {
  header: Rectangle;
  direction: Direction;
  workArea: Rectangle;
}): Position {
  switch (direction) {
    case "left":
      return { x: workArea.x, y: header.y };
    case "right":
      return { x: workArea.x + workArea.width - header.width, y: header.y };
    case "up":
      return { x: header.x, y: workArea.y };
    case "down":
      return { x: header.x, y: workArea.y + workArea.height - header.height };
  }
}

export function heightAdjustment({
  bounds,
  targetHeight,
  minHeight,
  maxHeight,
  workArea,
  header,
}: {
  bounds: Rectangle;
  targetHeight: number;
  minHeight: number;
  maxHeight: number;
  workArea: Rectangle;
  header: Rectangle | null;
}): Rectangle {
  const atLeastMin = Math.max(minHeight, targetHeight);
  const height = maxHeight > 0 ? Math.min(maxHeight, atLeastMin) : atLeastMin;
  const minY = header ? header.y + header.height + FEATURE_PAD : workArea.y;
  const maxBottom = workArea.y + workArea.height - SCREEN_MARGIN;
  const y =
    bounds.y + height > maxBottom
      ? Math.max(minY, maxBottom - height)
      : bounds.y;
  return { x: bounds.x, y: Math.round(y), width: bounds.width, height };
}

export function positionOnDisplay({
  bounds,
  from,
  to,
}: {
  bounds: Rectangle;
  from: Rectangle;
  to: Rectangle;
}): Position {
  const relativeX = (bounds.x - from.x) / from.width;
  const relativeY = (bounds.y - from.y) / from.height;
  const position = clampToWorkArea({
    position: {
      x: to.x + to.width * relativeX,
      y: to.y + to.height * relativeY,
    },
    size: bounds,
    workArea: to,
  });
  return { x: Math.round(position.x), y: Math.round(position.y) };
}
