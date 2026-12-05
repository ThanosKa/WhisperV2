// The fixed desktop the screenshots are taken on: the same pages on every run.
import { SessionIdSchema } from "@desktop/shared/session-id";
import type { MemoryDesktop } from "@desktop-tests/support/memory-dashboard-data";

type DesktopUser = NonNullable<MemoryDesktop["user"]>;
type PromptPreset = MemoryDesktop["presets"][number];
type Session = MemoryDesktop["sessions"][number];

export const FIXTURE_NOW = 1_768_478_400;

const FIXTURE_UID = "dev_user";

const fixtureUser = (): DesktopUser => ({
  uid: FIXTURE_UID,
  display_name: "Dev User",
  email: "dev@example.com",
  created_at: FIXTURE_NOW - 86_400,
  auto_update_enabled: 1,
});

const fixturePresets = (): PromptPreset[] => [
  {
    id: "preset-1",
    uid: FIXTURE_UID,
    title: "Brainstorm",
    prompt: "You are a creative assistant",
    append_text: "",
    is_default: 1,
    created_at: FIXTURE_NOW - 5000,
    sync_state: "clean",
  },
  {
    id: "preset-2",
    uid: FIXTURE_UID,
    title: "Summarize",
    prompt: "Summarize the following content",
    append_text: "",
    is_default: 0,
    created_at: FIXTURE_NOW - 4500,
    sync_state: "clean",
  },
  {
    id: "preset-3",
    uid: FIXTURE_UID,
    title: "Code Review",
    prompt: "Review the code and suggest improvements",
    append_text: "Focus on performance",
    is_default: 0,
    created_at: FIXTURE_NOW - 4000,
    sync_state: "clean",
  },
];

const MEETING_TITLES = [
  "Product Roadmap Review",
  "Sprint Planning Session",
  "Client Presentation Prep",
  "Bug Triage Meeting",
  "Design System Discussion",
];
const QUESTION_TITLES = [
  "API Integration Help",
  "Database Optimization",
  "UI Component Design",
  "Testing Strategy",
  "Deployment Process",
];

const sessionTitle = ({
  i,
  isListen,
}: {
  i: number;
  isListen: boolean;
}): string => {
  if (i > 16)
    return (isListen ? MEETING_TITLES : QUESTION_TITLES)[(i - 17) % 5] ?? "";
  return isListen ? `Team Sync #${i / 2}` : `Question #${i}`;
};

const aiMessages = ({
  sessionIndex,
  sessionId,
  startTime,
}: {
  sessionIndex: number;
  sessionId: Session["id"];
  startTime: number;
}) => {
  const message = ({
    n,
    role,
    content,
  }: {
    n: number;
    role: "user" | "assistant";
    content: string;
  }) => {
    const sentAt = startTime + n * 10 + (role === "user" ? 0 : 10);
    return {
      id: `ai-${sessionIndex}-${sentAt}`,
      session_id: sessionId,
      sent_at: sentAt,
      role,
      content,
      tokens: null,
      model: null,
      created_at: sentAt,
      sync_state: "clean",
    };
  };
  const numbers = [1, 2, 3, 4, 5];
  return [
    ...numbers.map((n) =>
      message({ n, role: "user", content: `How do I structure feature ${n}?` }),
    ),
    ...numbers.map((n) =>
      message({
        n,
        role: "assistant",
        content:
          "Consider splitting into small components and testing them independently.",
      }),
    ),
  ];
};

const fixtureSessions = () => {
  const sessions: Session[] = [];
  const content: MemoryDesktop["content"] = {};
  for (let i = 1; i <= 26; i++) {
    const isListen = i % 2 === 0;
    const early = i <= 16;
    const start = FIXTURE_NOW - i * 3600;
    const id = SessionIdSchema.parse(`sess-${i}`);
    const session: Session = {
      id,
      uid: FIXTURE_UID,
      title: sessionTitle({ i, isListen }),
      session_type: isListen ? "listen" : "ask",
      started_at: start,
      ended_at: isListen ? start + 1800 + ((i * 617) % 1800) : null,
      sync_state: "clean",
      updated_at: start + 60,
    };
    sessions.push(session);

    const transcript = ({
      n,
      speaker,
      text,
    }: {
      n: number;
      speaker: "me" | "them";
      text: string;
    }) => ({
      id: `tr-${i}-${n}`,
      session_id: id,
      start_at: start + (n - 1) * 120,
      end_at: start + (n - 1) * 120 + 60,
      speaker,
      lang: null,
      text,
      created_at: start + (n - 1) * 120 + 61,
      sync_state: "clean",
    });
    content[id] = {
      transcripts: isListen
        ? [
            transcript({
              n: 1,
              speaker: "me",
              text: early
                ? `Opening remarks for meeting ${i}`
                : getMeetingTranscript({ i }),
            }),
            transcript({
              n: 2,
              speaker: "them",
              text: early
                ? "Discussion about roadmap and priorities"
                : getMeetingDiscussion({ i }),
            }),
            transcript({
              n: 3,
              speaker: "me",
              text: early
                ? "Following up on the key points from last meeting"
                : getMeetingTranscript2({ i }),
            }),
            transcript({
              n: 4,
              speaker: "them",
              text: early
                ? "Good progress made on the deliverables"
                : getMeetingDiscussion2({ i }),
            }),
            transcript({
              n: 5,
              speaker: "me",
              text: early
                ? "Let's schedule the next follow-up session"
                : getMeetingTranscript3({ i }),
            }),
          ]
        : [],
      ai_messages: isListen
        ? []
        : aiMessages({ sessionIndex: i, sessionId: id, startTime: start }),
      summary: isListen
        ? {
            session_id: id,
            generated_at: start + 200,
            model: null,
            tokens_used: null,
            text: early
              ? `Summary for meeting ${i}`
              : getMeetingSummaryText({ i }),
            tldr: early
              ? `Meeting ${i} covered roadmap and tasks`
              : getMeetingTLDR({ i }),
            bullet_json: early
              ? JSON.stringify([
                  "Roadmap updates",
                  "Action items assigned",
                  "Deadlines discussed",
                ])
              : getMeetingBullets({ i }),
            action_json: early
              ? JSON.stringify([
                  "Prepare Q3 plan",
                  "Follow up with stakeholders",
                ])
              : getMeetingActions({ i }),
            updated_at: start + 210,
            sync_state: "clean",
          }
        : null,
      insights: null,
    };
  }
  return { sessions, content };
};

export const fixtureState = (): MemoryDesktop => {
  const { sessions, content } = fixtureSessions();
  return {
    user: fixtureUser(),
    presets: fixturePresets(),
    sessions,
    content,
  };
};

function getMeetingTranscript({ i }: { i: number }): string {
  const transcripts = [
    "Opening remarks for product roadmap review",
    "Starting sprint planning discussion",
    "Beginning client presentation preparation",
    "Initiating bug triage process",
    "Starting design system conversation",
  ];
  return transcripts[(i - 17) % 5] ?? "";
}

function getMeetingDiscussion({ i }: { i: number }): string {
  const discussions = [
    "Reviewing upcoming product features and timelines",
    "Planning tasks for the next development sprint",
    "Coordinating presentation materials and talking points",
    "Categorizing and prioritizing reported issues",
    "Discussing component library updates and guidelines",
  ];
  return discussions[(i - 17) % 5] ?? "";
}

function getMeetingSummaryText({ i }: { i: number }): string {
  const summaries = [
    "Product roadmap review covered Q4 features and strategic priorities. Team discussed upcoming product launches, feature prioritization, and resource allocation for the next quarter. Key decisions were made about timeline adjustments and dependency management.",
    "Sprint planning established goals and task assignments for next iteration. Development team reviewed backlog items, estimated story points, and allocated tasks based on team capacity and expertise. Sprint goals were clearly defined with measurable outcomes.",
    "Client presentation prep aligned on messaging and deliverables. Marketing and product teams collaborated on presentation structure, key talking points, and visual materials. Timeline for delivery and follow-up actions were established.",
    "Bug triage identified critical issues and assigned ownership. Development team categorized reported bugs by severity, assigned responsible developers, and established priority order for resolution. Root cause analysis was initiated for high-impact issues.",
    "Design system discussion established new component standards. Design and development teams reviewed component library updates, established migration strategy, and created implementation guidelines for consistent UI across the application.",
  ];
  return summaries[(i - 17) % 5] ?? "";
}

function getMeetingTLDR({ i }: { i: number }): string {
  const tldrs = [
    "Q4 roadmap finalized with feature priorities, timeline adjustments, and resource allocation decisions",
    "Sprint goals established with task assignments, story point estimates, and capacity planning",
    "Client presentation structure completed with messaging alignment and delivery timeline",
    "Bug triage completed with severity categorization and developer assignments",
    "Design system standards established with migration strategy and implementation guidelines",
  ];
  return tldrs[(i - 17) % 5] ?? "";
}

function getMeetingBullets({ i }: { i: number }): string {
  const bullets = [
    [
      "Q4 feature priorities established with stakeholder input",
      "Timeline adjusted to accommodate key dependencies",
      "Resource allocation reviewed and approved",
      "Risk mitigation strategies discussed in detail",
      "Stakeholder communication plan outlined",
    ],
    [
      "Sprint backlog items estimated using planning poker",
      "Task assignments distributed based on team expertise",
      "Team capacity calculated including time off",
      "Sprint goals defined with measurable success metrics",
      "Daily standup schedule confirmed for the week",
    ],
    [
      "Presentation structure finalized with executive approval",
      "Key messaging points aligned across all slides",
      "Visual materials gathered from design team",
      "Q&A preparation initiated with common questions",
      "Delivery timeline established with buffer time",
    ],
    [
      "Bug severity levels assigned using standard criteria",
      "Critical path issues identified for immediate focus",
      "Developer ownership established with backup assignments",
      "Priority matrix created for transparent decision making",
      "Resolution timeline set with realistic deadlines",
    ],
    [
      "Component library audit completed with usage statistics",
      "Migration strategy defined with phased rollout",
      "Implementation guidelines created for consistency",
      "Team training plan outlined with hands-on sessions",
      "Deprecation timeline established for legacy components",
    ],
  ];
  return JSON.stringify(bullets[(i - 17) % 5]);
}

function getMeetingActions({ i }: { i: number }): string {
  const actions = [
    [
      "Schedule quarterly roadmap review with key stakeholders next week",
      "Update project timeline in project management tool by Friday",
      "Prepare detailed implementation plans for Q4 features",
      "Identify and schedule dependency meetings with external teams",
      "Create comprehensive risk mitigation action plan",
    ],
    [
      "Create detailed task breakdown for each sprint item with acceptance criteria",
      "Set team capacity limits and allocate 20% buffer time",
      "Schedule daily standup meetings at 9 AM for the sprint",
      "Set up sprint tracking dashboard with burndown charts",
      "Prepare sprint retrospective agenda with improvement focus",
    ],
    [
      "Finalize presentation deck with final edits and executive approval",
      "Schedule presentation practice session with team next Monday",
      "Prepare comprehensive Q&A response document with sources",
      "Coordinate with design team for final visual enhancements",
      "Set up presentation delivery logistics and backup plans",
    ],
    [
      "Fix critical authentication bugs by end of week with priority",
      "Update bug tracking system with new priorities and timelines",
      "Communicate status updates to affected users via email",
      "Schedule code review for bug fixes with security team",
      "Create regression testing checklist for authentication flows",
    ],
    [
      "Update component library with new design system standards",
      "Schedule team training sessions on new guidelines next month",
      "Migrate high-priority components to new standards first",
      "Create migration documentation with code examples",
      "Set up component usage monitoring and compliance tracking",
    ],
  ];
  return JSON.stringify(actions[(i - 17) % 5]);
}

function getMeetingDiscussion2({ i }: { i: number }): string {
  const discussions = [
    "The Q4 features look solid, but we need to ensure proper testing coverage before release",
    "Sprint capacity looks good, but we should allocate time for technical debt and refactoring",
    "The presentation structure is clear, but we need more compelling visuals and data points",
    "Most bugs are in the authentication flow, should prioritize those for security reasons",
    "The new design system will require updating 50+ components across the entire application",
  ];
  return discussions[(i - 17) % 5] ?? "";
}

function getMeetingTranscript2({ i }: { i: number }): string {
  const transcripts = [
    "Following up on the Q4 roadmap priorities we discussed last time",
    "Reviewing the sprint backlog and task assignments for this iteration",
    "Going over the client presentation deck and key messaging points",
    "Prioritizing the critical bugs that need immediate developer attention",
    "Discussing the component library migration strategy and timeline",
  ];
  return transcripts[(i - 17) % 5] ?? "";
}

function getMeetingTranscript3({ i }: { i: number }): string {
  const transcripts = [
    "Let me know if you need any additional resources or support for the roadmap execution",
    "I'll send out the sprint planning notes and task breakdown by end of day",
    "Let's schedule a dry run for the client presentation next Tuesday morning",
    "I'll create tickets for the high-priority bugs we identified in the triage session",
    "I'll prepare the migration documentation and component usage guidelines for the team",
  ];
  return transcripts[(i - 17) % 5] ?? "";
}
