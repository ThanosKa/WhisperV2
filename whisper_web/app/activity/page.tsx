"use client";

import { useSignedInUser } from "@/lib/signed-in-user";
import { SessionList } from "@/components/activity/session-list";
import { StatsCards } from "@/components/activity/stats-cards";
import {
  useActivitySessions,
  type ActivityTab,
} from "@/components/activity/use-activity-sessions";
import { useSessionDelete } from "@/components/activity/use-session-delete";

const TABS = [
  { id: "meetings", label: "Meetings" },
  { id: "questions", label: "Questions" },
] satisfies { id: ActivityTab; label: string }[];

const getGreeting = () => {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
};

function ActivityTabs({
  active,
  onPick,
}: {
  active: ActivityTab;
  onPick: (tab: ActivityTab) => void;
}) {
  return (
    <div className="mb-8 flex justify-center">
      <div className="rounded-lg bg-well p-1">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            onClick={() => onPick(tab.id)}
            className={`rounded-md px-6 py-2 font-medium transition-colors ${
              active === tab.id
                ? "bg-surface text-ink shadow-xs"
                : "text-ink-muted hover:text-ink"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function ActivityPage() {
  const userInfo = useSignedInUser();
  const activity = useActivitySessions();
  const { activeTab } = activity;
  const sessionDelete = useSessionDelete({ onDeleted: activity.remove });

  const list = activity[activeTab];

  return (
    <div className="min-h-screen bg-canvas">
      <div className="max-w-4xl mx-auto px-8 py-12">
        <div className="text-center mb-12">
          <h1 className="text-2xl text-ink-muted">
            {getGreeting()}, {userInfo.display_name}
          </h1>
        </div>
        <StatsCards stats={activity.stats} />
        <div>
          <h2 className="text-2xl font-semibold text-ink mb-8 text-center">
            Your Past Activity
          </h2>

          <ActivityTabs active={activeTab} onPick={activity.setActiveTab} />

          <SessionList
            type={activeTab}
            list={list.list}
            onReachEnd={list.loadMore}
            onRetry={list.retry}
            deletingId={sessionDelete.deletingId}
            onDelete={sessionDelete.ask}
            onRenamed={list.replace}
          />
        </div>
      </div>

      {sessionDelete.dialog}
    </div>
  );
}
