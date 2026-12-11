"use client";

import { type ConversationStats } from "@/lib/api/types";

export type StatsLoad =
  | { kind: "loading" }
  | { kind: "loaded"; stats: ConversationStats }
  | { kind: "failed" };

function formatDuration(totalSeconds: number) {
  if (!totalSeconds || totalSeconds <= 0) return "0h 00m";
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  return `${hours}h ${String(minutes).padStart(2, "0")}m`;
}

function SkeletonStatsCard() {
  return (
    <div className="bg-surface rounded-lg p-8 border border-line animate-pulse">
      <div className="h-6 bg-line rounded-sm w-1/2 mb-3" />
      <div className="h-10 bg-well rounded-sm w-1/3" />
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="bg-surface rounded-lg p-8 border border-line">
      <div className="flex items-center gap-2 mb-2">
        <div className="text-lg text-ink-subtle">{label}</div>
      </div>
      <div className="text-3xl text-ink">{value}</div>
    </div>
  );
}

export function StatsCards({ stats }: { stats: StatsLoad }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 mb-12">
      <Totals stats={stats} />
    </div>
  );
}

function Totals({ stats }: { stats: StatsLoad }) {
  switch (stats.kind) {
    case "loading":
      return (
        <>
          <SkeletonStatsCard />
          <SkeletonStatsCard />
        </>
      );
    case "loaded":
      return (
        <>
          <StatCard
            label="Total time in meetings"
            value={formatDuration(stats.stats.totalMeetingSeconds)}
          />
          <StatCard
            label="Questions asked"
            value={stats.stats.totalQuestions}
          />
        </>
      );
    case "failed":
      return (
        <>
          <StatCard label="Total time in meetings" value="—" />
          <StatCard label="Questions asked" value="—" />
        </>
      );
    default: {
      const _exhaustive: never = stats;
      return _exhaustive;
    }
  }
}
