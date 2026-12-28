import type { DashboardData } from "@/main/dashboard/dashboard-data";

const boom = (name: string) => () => {
  throw new Error(`screens: ${name} failed on purpose`);
};

// Every read and write throws, so each route answers its own 500.
export const failingData = (): DashboardData => ({
  profile: boom("profile"),
  sessions: boom("sessions"),
  liveSessionId: boom("liveSessionId"),
  questionCount: boom("questionCount"),
  meetingSummaries: boom("meetingSummaries"),
  sessionDetails: boom("sessionDetails"),
  presets: boom("presets"),
  renameSession: boom("renameSession"),
  deleteSession: boom("deleteSession"),
  updatePreset: boom("updatePreset"),
});

// Signed in, but the data fails: the profile still reads, so the dashboard
// shows its pages and then meets the errors.
export const failingDataButProfile = (working: DashboardData): DashboardData => ({
  ...failingData(),
  profile: working.profile,
});
