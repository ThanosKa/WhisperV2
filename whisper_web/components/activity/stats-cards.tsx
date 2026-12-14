"use client";

import { Clock, Sparkles } from "lucide-react";
import {
  StatCard,
  StatCardContent,
  StatCardHeader,
  StatCardIcon,
  StatCardLabel,
  StatCardValue,
} from "@whisper/ui/components/stat-card";
import { type ConversationStats } from "@/lib/api/types";
import { formatCount } from "@/lib/count";

export type StatsLoad =
  | { kind: "loading" }
  | { kind: "loaded"; stats: ConversationStats }
  | { kind: "failed" };

function formatDuration(totalSeconds: number) {
  if (!totalSeconds || totalSeconds <= 0) return "0h 00m";
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  return `${formatCount(hours)}h ${String(minutes).padStart(2, "0")}m`;
}

type Totals = { meetingTime: string; questions: string };

const totalsOf = (stats: StatsLoad): Totals | null => {
  switch (stats.kind) {
    case "loading":
      return null;
    case "loaded":
      return {
        meetingTime: formatDuration(stats.stats.totalMeetingSeconds),
        questions: formatCount(stats.stats.totalQuestions),
      };
    case "failed":
      return { meetingTime: "—", questions: "—" };
    default: {
      const _exhaustive: never = stats;
      return _exhaustive;
    }
  }
};

function Stat({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string | null;
}) {
  return (
    <StatCard loading={value === null}>
      <StatCardHeader>
        <StatCardIcon>{icon}</StatCardIcon>
        <StatCardLabel>{label}</StatCardLabel>
      </StatCardHeader>
      <StatCardContent>
        <StatCardValue>{value}</StatCardValue>
      </StatCardContent>
    </StatCard>
  );
}

export function StatsCards({ stats }: { stats: StatsLoad }) {
  const totals = totalsOf(stats);
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <Stat
        icon={<Clock />}
        label="Total time in meetings"
        value={totals?.meetingTime ?? null}
      />
      <Stat
        icon={<Sparkles />}
        label="Questions asked"
        value={totals?.questions ?? null}
      />
    </div>
  );
}
