"use client";

import { useRedirectIfNotAuth } from "@/lib/auth";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { type UserProfile } from "@/lib/api/types";
import { Loader2 } from "lucide-react";
import {
  SessionList,
  type ActivityTab,
} from "@/components/activity/session-list";
import { StatsCards } from "@/components/activity/stats-cards";
import { useActivitySessions } from "@/components/activity/use-activity-sessions";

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

export default function ActivityPage() {
  const userInfo = useRedirectIfNotAuth();
  return <ActivityContent key={userInfo?.uid ?? ""} userInfo={userInfo} />;
}

function ActivityContent({ userInfo }: { userInfo: UserProfile | null }) {
  const activity = useActivitySessions();
  const { activeTab, deletingId, deleteConfirmId } = activity;

  if (!userInfo) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-ink-muted mx-auto"></div>
          <p className="mt-4 text-ink-muted">Loading...</p>
        </div>
      </div>
    );
  }

  const list = activity[activeTab];

  return (
    <div className="min-h-screen bg-canvas">
      <div className="max-w-4xl mx-auto px-8 py-12">
        <div className="text-center mb-12">
          <h1 className="text-2xl text-ink-muted">
            {getGreeting()}, {userInfo.display_name}
          </h1>
        </div>
        <StatsCards
          isLoading={activity.isStatsLoading}
          totalMeetingSeconds={activity.totalMeetingSeconds}
          totalQuestions={activity.totalQuestions}
        />
        <div>
          <h2 className="text-2xl font-semibold text-ink mb-8 text-center">
            Your Past Activity
          </h2>

          <div className="flex justify-center mb-8">
            <div className="bg-well p-1 rounded-lg">
              {TABS.map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => activity.setActiveTab(tab.id)}
                  className={`px-6 py-2 rounded-md font-medium transition-colors ${
                    activeTab === tab.id
                      ? "bg-surface text-ink shadow-xs"
                      : "text-ink-muted hover:text-ink"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {activity.isLoading ? (
            <div className="flex flex-col items-center justify-center py-16">
              <Loader2 className="h-8 w-8 text-ink-faint animate-spin mb-4" />
              <p className="text-ink-muted">Loading your activity...</p>
            </div>
          ) : (
            <div>
              <SessionList
                type={activeTab}
                sessions={list.sessions}
                isLoadingMore={list.isLoadingMore}
                hasMore={list.hasMore}
                onReachEnd={() => void list.loadMore()}
                deletingId={deletingId}
                onDelete={activity.setDeleteConfirmId}
                onTitleUpdate={() => void activity.fetchSessions()}
              />
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={!!deleteConfirmId}
        onOpenChange={(open) =>
          activity.setDeleteConfirmId(open ? deleteConfirmId : null)
        }
        title="Delete"
        description="Are you sure you want to delete this activity? This cannot be undone."
        confirmLabel={
          deletingId && deleteConfirmId === deletingId
            ? "Deleting..."
            : "Delete"
        }
        cancelLabel="Cancel"
        variant="destructive"
        loading={!!deletingId && deleteConfirmId === deletingId}
        onConfirm={() => {
          if (deleteConfirmId) void activity.handleDelete(deleteConfirmId);
        }}
      />
    </div>
  );
}
