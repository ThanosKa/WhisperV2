"use client";

import * as React from "react";
import { duration } from "@/app/prototypes/kosmos/_kosmos/lib/motion";

type ChartEntrance = "session" | "always" | "none";

const ChartEntranceContext = React.createContext<ChartEntrance>("session");

type EntrancePhase = "waiting" | "instant" | "entering" | "done";

const playedKey = "kosmos-chart-entrance";
let playedWithoutStorage = false;

function hasPlayed() {
  try {
    return playedWithoutStorage || sessionStorage.getItem(playedKey) === "1";
  } catch {
    return playedWithoutStorage;
  }
}

function markPlayed() {
  try {
    sessionStorage.setItem(playedKey, "1");
  } catch {
    playedWithoutStorage = true;
  }
}

function afterPaint(callback: () => void) {
  let inner = 0;
  const outer = requestAnimationFrame(() => {
    inner = requestAnimationFrame(callback);
  });
  return () => {
    cancelAnimationFrame(outer);
    cancelAnimationFrame(inner);
  };
}

function useChartEntrance({
  ref,
  entrance: entranceProp,
}: {
  ref: React.RefObject<Element | null>;
  entrance?: ChartEntrance | undefined;
}) {
  const fallback = React.useContext(ChartEntranceContext);
  const entrance = entranceProp ?? fallback;
  const [phase, setPhase] = React.useState<EntrancePhase>(
    entrance === "none" ? "instant" : "waiting",
  );

  React.useEffect(() => {
    if (phase !== "waiting") return;
    if (entrance === "none" || (entrance === "session" && hasPlayed())) {
      const frame = requestAnimationFrame(() => setPhase("instant"));
      return () => cancelAnimationFrame(frame);
    }
    const element = ref.current;
    if (!element) return;
    let cancelPaint = () => {};
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        observer.disconnect();
        markPlayed();
        cancelPaint = afterPaint(() => setPhase("entering"));
      },
      { threshold: 0.3 },
    );
    observer.observe(element);
    return () => {
      observer.disconnect();
      cancelPaint();
    };
  }, [phase, entrance, ref]);

  React.useEffect(() => {
    if (phase === "instant") return afterPaint(() => setPhase("done"));
  }, [phase]);

  return { revealed: phase !== "waiting", instant: phase === "instant" };
}

function useEntranceAnimation({
  entrance: entranceProp,
  data,
}: {
  entrance?: ChartEntrance | undefined;
  data: unknown;
}): "auto" | false {
  const fallback = React.useContext(ChartEntranceContext);
  const entrance = entranceProp ?? fallback;
  const [skip] = React.useState(
    () =>
      entrance === "none" ||
      (entrance === "session" && typeof window !== "undefined" && hasPlayed()),
  );
  const [firstData] = React.useState(data);
  React.useEffect(() => {
    if (!skip) markPlayed();
  }, [skip]);
  return skip && data === firstData ? false : "auto";
}

const reducedMotionQuery = "(prefers-reduced-motion: reduce)";

function subscribeToReducedMotion(onChange: () => void) {
  const list = window.matchMedia(reducedMotionQuery);
  list.addEventListener("change", onChange);
  return () => list.removeEventListener("change", onChange);
}

function useReducedMotion() {
  return React.useSyncExternalStore(
    subscribeToReducedMotion,
    () => window.matchMedia(reducedMotionQuery).matches,
    () => false,
  );
}

function useRechartsEntrance({
  ref,
  entrance,
  data,
}: {
  ref: React.RefObject<Element | null>;
  entrance?: ChartEntrance | undefined;
  data: unknown;
}) {
  const { revealed, instant } = useChartEntrance({ ref, entrance });
  const reduced = useReducedMotion();
  const [shownData, setShownData] = React.useState(data);
  const [version, setVersion] = React.useState(0);
  if (data !== shownData) {
    setShownData(data);
    setVersion(version + 1);
  }
  const [stillData, setStillData] = React.useState<unknown>(
    instant ? data : null,
  );
  if (instant && stillData !== data) setStillData(data);
  return {
    revealed,
    isAnimationActive:
      stillData === data ? (false as const) : ("auto" as const),
    remountKey: reduced ? version : "chart",
  };
}

const power3Out = (t: number) => 1 - (1 - t) ** 4;

function useCountUp({
  value,
  ready = true,
  instant = false,
}: {
  value: number;
  ready?: boolean;
  instant?: boolean;
}) {
  const reduced = useReducedMotion();
  const [shown, setShown] = React.useState(ready ? value : 0);
  const current = React.useRef(ready ? value : 0);
  const still = reduced || instant;

  React.useEffect(() => {
    if (!ready) return;
    if (still) {
      current.current = value;
      const frame = requestAnimationFrame(() => setShown(value));
      return () => cancelAnimationFrame(frame);
    }
    const from = current.current;
    const start = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      const t = Math.min((now - start) / (duration.reveal * 1000), 1);
      current.current = from + (value - from) * power3Out(t);
      setShown(current.current);
      if (t < 1) frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [value, ready, still]);

  return ready && still ? value : shown;
}

export {
  ChartEntranceContext,
  useChartEntrance,
  useCountUp,
  useEntranceAnimation,
  useReducedMotion,
  useRechartsEntrance,
  type ChartEntrance,
};
