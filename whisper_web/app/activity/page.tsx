"use client";

import {
  Panel,
  PanelAction,
  PanelContent,
  PanelDescription,
  PanelHeader,
  PanelTitle,
} from "@whisper/ui/components/panel";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "@whisper/ui/components/segmented-control";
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

const greetingFor = (displayName: string) => {
  const name = displayName.trim();
  return name ? `${getGreeting()}, ${name}` : getGreeting();
};

function ActivityTabs({
  active,
  onPick,
}: {
  active: ActivityTab;
  onPick: (tab: ActivityTab) => void;
}) {
  return (
    <SegmentedControl
      aria-label="Activity type"
      value={active}
      onValueChange={(value) => {
        const tab = TABS.find((item) => item.id === value);
        if (tab) onPick(tab.id);
      }}
    >
      {TABS.map((tab) => (
        <SegmentedControlItem key={tab.id} value={tab.id}>
          {tab.label}
        </SegmentedControlItem>
      ))}
    </SegmentedControl>
  );
}

export default function ActivityPage() {
  const userInfo = useSignedInUser();
  const activity = useActivitySessions();
  const { activeTab } = activity;
  const sessionDelete = useSessionDelete({ onDeleted: activity.remove });

  const list = activity[activeTab];

  return (
    <div className="min-h-full bg-background">
      <div className="mx-auto flex max-w-4xl flex-col gap-8 px-4 py-12 sm:px-8">
        <h1 className="text-heading font-semibold text-balance text-foreground">
          {greetingFor(userInfo.display_name)}
        </h1>
        <StatsCards stats={activity.stats} />
        <Panel>
          <PanelHeader>
            <PanelTitle>Your Past Activity</PanelTitle>
            <PanelDescription className="whitespace-normal">
              Open a session to read its summary, transcript and answers.
            </PanelDescription>
            <PanelAction>
              <ActivityTabs active={activeTab} onPick={activity.setActiveTab} />
            </PanelAction>
          </PanelHeader>
          <PanelContent>
            <SessionList
              type={activeTab}
              list={list.list}
              onReachEnd={list.loadMore}
              onRetry={list.retry}
              deletingId={sessionDelete.deletingId}
              onDelete={sessionDelete.ask}
              onRenamed={list.replace}
            />
          </PanelContent>
        </Panel>
      </div>

      {sessionDelete.dialog}
    </div>
  );
}
