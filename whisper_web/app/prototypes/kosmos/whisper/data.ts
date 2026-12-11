// Fake data for the Kosmos dashboard prototype. Shapes follow the real dashboard
// (session list, session details, role presets); every value is invented.

export type SessionKind = "meeting" | "question";

/** Whose audio stream a line came from: the user's mic ("me") or the call ("them"). */
export type Speaker = "me" | "them";

export type TranscriptLine = {
  id: string;
  speaker: Speaker;
  /** The name shown on the line. */
  name: string;
  /** Seconds from the start of the session. */
  at: number;
  text: string;
};

export type QaPair = { id: string; question: string; answer: string };

export type SessionSummary = {
  tldr: string;
  keyPoints: string[];
  actionItems: string[];
};

export type Session = {
  id: string;
  kind: SessionKind;
  title: string;
  /** ISO date and time the session started. */
  startedAt: string;
  /** Length in seconds. */
  duration: number;
  /** The role preset it ran with. */
  presetId: string;
  /** Still listening: no summary yet. */
  active?: boolean;
  summary?: SessionSummary;
  transcript: TranscriptLine[];
  questions: QaPair[];
};

export type RolePreset = { id: string; title: string; prompt: string };

export const profile = {
  displayName: "Maya Lindqvist",
  email: "maya.lindqvist@northwind.example",
  accountId: "usr_8f3k2m9q4x7t",
  plan: "Pro",
  initials: "ML",
};

export const DEFAULT_ROLE_PRESET_ID = "meetings";
export const INSTRUCTIONS_LIMIT = 2000;

export const sessions: Session[] = [
  {
    id: "s-0413",
    kind: "meeting",
    title: "Design sync",
    startedAt: "2026-12-12T10:00:00",
    duration: 1260,
    presetId: "meetings",
    transcript: [
      {
        id: "l40",
        speaker: "them",
        name: "Leo Martins",
        at: 3,
        text: "Let's start with the settings page.",
      },
      {
        id: "l41",
        speaker: "me",
        name: "Maya",
        at: 9,
        text: "I'd keep the profile on top and move privacy into its own tab.",
      },
    ],
    questions: [],
    active: true,
  },
  {
    id: "s-0412",
    kind: "meeting",
    title: "Northwind pricing call",
    startedAt: "2026-12-11T14:02:00",
    duration: 2840,
    presetId: "sales",
    transcript: [
      {
        id: "l1",
        speaker: "them",
        name: "Daniel Okafor",
        at: 4,
        text: "Thanks for making time. We looked at the proposal, and the main question on our side is the per-seat price for the support team.",
      },
      {
        id: "l2",
        speaker: "me",
        name: "Maya",
        at: 15,
        text: "Sure. How many agents would be on it in the first quarter?",
      },
      {
        id: "l3",
        speaker: "them",
        name: "Daniel Okafor",
        at: 21,
        text: "Around forty, maybe sixty by the summer.",
      },
      {
        id: "l4",
        speaker: "me",
        name: "Maya",
        at: 29,
        text: "At forty seats you're on the team tier. Past fifty, the volume price kicks in, which is about eighteen percent lower per seat.",
      },
      {
        id: "l5",
        speaker: "them",
        name: "Priya Raman",
        at: 44,
        text: "Does that include the analytics add-on, or is that separate?",
      },
      {
        id: "l6",
        speaker: "me",
        name: "Maya",
        at: 51,
        text: "Analytics is included from the team tier. Call transcripts are kept for twelve months.",
      },
      {
        id: "l7",
        speaker: "them",
        name: "Daniel Okafor",
        at: 68,
        text: "Okay. Our security team will want the data processing agreement before we sign anything.",
      },
      {
        id: "l8",
        speaker: "me",
        name: "Maya",
        at: 77,
        text: "I'll send the DPA and the SOC 2 report today. Can we hold Thursday for a call with your security lead?",
      },
      {
        id: "l9",
        speaker: "them",
        name: "Priya Raman",
        at: 92,
        text: "Thursday at two works for us.",
      },
      {
        id: "l10",
        speaker: "me",
        name: "Maya",
        at: 98,
        text: "Great, I'll send the invite with both documents attached.",
      },
    ],
    questions: [
      {
        id: "q1",
        question: "What is the volume discount past 50 seats?",
        answer:
          "Past 50 seats the volume price applies, about 18% lower per seat than the team tier. Mention it now: they expect 60 agents by summer.",
      },
      {
        id: "q2",
        question: "Is analytics included in the team tier?",
        answer:
          "Yes. Analytics is included from the team tier, and call transcripts are kept for 12 months.",
      },
    ],
    summary: {
      tldr: "Northwind wants per-seat pricing for 40 to 60 support agents and will not sign before their security team reviews the DPA.",
      keyPoints: [
        "40 seats now, up to 60 by summer, so the volume price applies from 50.",
        "Analytics is included from the team tier; transcripts are kept 12 months.",
        "Security review is the blocker before signing.",
      ],
      actionItems: [
        "Send the DPA and SOC 2 report to Daniel today.",
        "Invite Northwind's security lead to Thursday at 2pm.",
        "Prepare a 60-seat quote with the volume price.",
      ],
    },
  },
  {
    id: "s-0411",
    kind: "meeting",
    title: "Engineering standup",
    startedAt: "2026-12-11T09:30:00",
    duration: 912,
    presetId: "meetings",
    transcript: [
      {
        id: "l11",
        speaker: "them",
        name: "Jonas Weber",
        at: 3,
        text: "Yesterday I finished the export fix. Today I'm on the onboarding emails.",
      },
      {
        id: "l12",
        speaker: "them",
        name: "Aiko Tanaka",
        at: 14,
        text: "I'm still blocked on the staging database. The migration hangs on the sessions table.",
      },
      {
        id: "l13",
        speaker: "me",
        name: "Maya",
        at: 26,
        text: "Do you need someone from infra, or is it a lock?",
      },
      {
        id: "l14",
        speaker: "them",
        name: "Aiko Tanaka",
        at: 31,
        text: "Probably a lock. A long-running job is holding it.",
      },
      {
        id: "l15",
        speaker: "me",
        name: "Maya",
        at: 38,
        text: "Let's pair after this. Jonas, can you take the release notes for Friday?",
      },
      {
        id: "l16",
        speaker: "them",
        name: "Jonas Weber",
        at: 47,
        text: "Yes, I'll draft them by Thursday.",
      },
    ],
    questions: [
      {
        id: "q3",
        question: "What is blocking the staging migration?",
        answer:
          "A long-running job holds a lock on the sessions table. Ask Aiko to find and stop the job, then rerun the migration.",
      },
    ],
    summary: {
      tldr: "The export fix shipped; the staging migration is blocked by a lock on the sessions table.",
      keyPoints: [
        "Jonas finished the export fix and moves to onboarding emails.",
        "Aiko's staging migration hangs on a table lock.",
      ],
      actionItems: [
        "Maya pairs with Aiko on the lock after standup.",
        "Jonas drafts Friday's release notes by Thursday.",
      ],
    },
  },
  {
    id: "s-0410",
    kind: "question",
    title: "How do I explain usage-based pricing?",
    startedAt: "2026-12-10T17:45:00",
    duration: 96,
    presetId: "sales",
    transcript: [],
    questions: [
      {
        id: "q4",
        question: "How do I explain usage-based pricing to a finance team?",
        answer:
          "Lead with predictability: show last quarter's usage at the new price, give a monthly cap, and offer a true-up at quarter end so there are no surprise invoices.",
      },
    ],
  },
  {
    id: "s-0409",
    kind: "meeting",
    title: "Interview: Sam Carter, frontend",
    startedAt: "2026-12-10T11:00:00",
    duration: 2710,
    presetId: "recruiting",
    transcript: [
      {
        id: "l17",
        speaker: "me",
        name: "Maya",
        at: 5,
        text: "Tell me about a project where the requirements changed halfway through.",
      },
      {
        id: "l18",
        speaker: "them",
        name: "Sam Carter",
        at: 12,
        text: "At my last job we built a billing page, and two weeks in, finance switched from monthly to usage-based pricing.",
      },
      {
        id: "l19",
        speaker: "them",
        name: "Sam Carter",
        at: 27,
        text: "I split the work so the invoice view could ship first, then rebuilt the price logic behind a flag.",
      },
      {
        id: "l20",
        speaker: "me",
        name: "Maya",
        at: 44,
        text: "How did you keep the old customers working during the switch?",
      },
      {
        id: "l21",
        speaker: "them",
        name: "Sam Carter",
        at: 52,
        text: "Both price models ran side by side for a month, and we compared the totals every night.",
      },
      {
        id: "l22",
        speaker: "me",
        name: "Maya",
        at: 71,
        text: "What would you do differently?",
      },
      {
        id: "l23",
        speaker: "them",
        name: "Sam Carter",
        at: 77,
        text: "I'd write the comparison job first. We found two rounding bugs late.",
      },
    ],
    questions: [
      {
        id: "q5",
        question: "Good follow-up on the billing project?",
        answer:
          "Ask how they decided what shipped first, and who they had to convince. It shows how they trade scope against risk.",
      },
      {
        id: "q6",
        question: "Red flags so far?",
        answer:
          "None. The answers are concrete and own the mistakes (the late rounding bugs).",
      },
    ],
    summary: {
      tldr: "Sam gave concrete answers about rebuilding billing mid-project and owned what went wrong.",
      keyPoints: [
        "Shipped the invoice view first, then the new price logic behind a flag.",
        "Ran both price models side by side for a month.",
        "Would write the comparison job first next time.",
      ],
      actionItems: [
        "Send Sam to the system design round.",
        "Share notes with the hiring panel by Friday.",
      ],
    },
  },
  {
    id: "s-0408",
    kind: "meeting",
    title: "Thermodynamics lecture 9",
    startedAt: "2026-12-09T10:15:00",
    duration: 4980,
    presetId: "school",
    transcript: [
      {
        id: "l24",
        speaker: "them",
        name: "Prof. Elena Costa",
        at: 6,
        text: "Today we cover the second law of thermodynamics and what entropy means in a closed system.",
      },
      {
        id: "l25",
        speaker: "them",
        name: "Prof. Elena Costa",
        at: 33,
        text: "Entropy never decreases in an isolated system. Heat flows from hot to cold on its own, never the other way.",
      },
      {
        id: "l26",
        speaker: "them",
        name: "Prof. Elena Costa",
        at: 71,
        text: "For the exam, know the Carnot efficiency: one minus the cold temperature over the hot temperature, in kelvin.",
      },
      {
        id: "l27",
        speaker: "me",
        name: "Maya",
        at: 104,
        text: "Is the efficiency formula on the formula sheet?",
      },
      {
        id: "l28",
        speaker: "them",
        name: "Prof. Elena Costa",
        at: 110,
        text: "Yes, but you need to know when it applies: only to reversible engines.",
      },
    ],
    questions: [
      {
        id: "q7",
        question: "What is the Carnot efficiency formula?",
        answer:
          "η = 1 − T_cold / T_hot, with both temperatures in kelvin. It holds only for reversible engines and is the upper limit for any heat engine between those temperatures.",
      },
      {
        id: "q8",
        question: "Why can't entropy decrease?",
        answer:
          "In an isolated system every spontaneous process moves toward more likely states. A decrease is possible only if the system exchanges energy with its surroundings.",
      },
    ],
    summary: {
      tldr: "The second law: entropy never decreases in an isolated system, and the Carnot limit bounds every heat engine.",
      keyPoints: [
        "Heat flows from hot to cold on its own.",
        "Carnot efficiency = 1 − Tc/Th, in kelvin.",
        "The formula applies only to reversible engines.",
      ],
      actionItems: [
        "Review problem set 9, questions 3 to 6.",
        "Know when the Carnot formula applies for the exam.",
      ],
    },
  },
  {
    id: "s-0407",
    kind: "question",
    title: "Reply to a refund request",
    startedAt: "2026-12-09T08:20:00",
    duration: 64,
    presetId: "customer-support",
    transcript: [],
    questions: [
      {
        id: "q9",
        question: "How do I say no to a refund politely?",
        answer:
          "Thank them, explain the policy in one sentence, then offer what you can: a credit, an extension, or a plan change. End with a clear next step.",
      },
    ],
  },
  {
    id: "s-0406",
    kind: "meeting",
    title: "Support call: sync stopped",
    startedAt: "2026-12-08T15:40:00",
    duration: 410,
    presetId: "customer-support",
    transcript: [
      {
        id: "l29",
        speaker: "them",
        name: "Lucas Martin",
        at: 4,
        text: "Hi, the desktop app stopped syncing my notes since yesterday.",
      },
      {
        id: "l30",
        speaker: "me",
        name: "Maya",
        at: 12,
        text: "Sorry about that. Which version are you on? It's under Settings, About.",
      },
      {
        id: "l31",
        speaker: "them",
        name: "Lucas Martin",
        at: 22,
        text: "It says 4.2.1.",
      },
      {
        id: "l32",
        speaker: "me",
        name: "Maya",
        at: 28,
        text: "That version had a token refresh bug. Updating to 4.2.3 fixes it. Can you try that now?",
      },
      {
        id: "l33",
        speaker: "them",
        name: "Lucas Martin",
        at: 61,
        text: "Updated. It's syncing again.",
      },
      {
        id: "l34",
        speaker: "me",
        name: "Maya",
        at: 66,
        text: "Great. Your notes from yesterday should appear in a minute or two.",
      },
    ],
    questions: [
      {
        id: "q10",
        question: "Which version has the token refresh bug?",
        answer: "4.2.1. Updating to 4.2.3 fixes it.",
      },
    ],
    summary: {
      tldr: "Notes stopped syncing on 4.2.1 because of a token refresh bug; updating to 4.2.3 fixed it.",
      keyPoints: [
        "The customer was on 4.2.1.",
        "Updating to 4.2.3 restored sync.",
      ],
      actionItems: [
        "Tag the ticket as the 4.2.1 sync bug.",
        "Follow up tomorrow to confirm yesterday's notes arrived.",
      ],
    },
  },
  {
    id: "s-0405",
    kind: "meeting",
    title: "Weekly product review",
    startedAt: "2026-12-07T13:00:00",
    duration: 3320,
    presetId: "meetings",
    transcript: [
      {
        id: "l35",
        speaker: "them",
        name: "Hana Kim",
        at: 5,
        text: "Activation is up four points since the new onboarding.",
      },
      {
        id: "l36",
        speaker: "me",
        name: "Maya",
        at: 18,
        text: "Do we know which step moved it?",
      },
      {
        id: "l37",
        speaker: "them",
        name: "Hana Kim",
        at: 24,
        text: "The sample session on the first screen. People who open it activate twice as often.",
      },
    ],
    questions: [
      {
        id: "q11",
        question: "How do I measure the onboarding change?",
        answer:
          "Compare activation for sign-ups before and after the release, and split by whether they opened the sample session.",
      },
    ],
    summary: {
      tldr: "Activation rose four points after the new onboarding, mostly from the sample session.",
      keyPoints: [
        "People who open the sample session activate twice as often.",
      ],
      actionItems: ["Hana shares the activation split by Monday."],
    },
  },
  {
    id: "s-0404",
    kind: "question",
    title: "Summarise the Q4 roadmap email",
    startedAt: "2026-12-06T09:05:00",
    duration: 48,
    presetId: "meetings",
    transcript: [],
    questions: [
      {
        id: "q12",
        question: "Summarise this email in three bullets.",
        answer:
          "1. The mobile app moves to January. 2. Team plans ship in Q4 as planned. 3. The API beta opens to ten customers in November.",
      },
    ],
  },
  {
    id: "s-0403",
    kind: "meeting",
    title: "Client kickoff: Fjord Logistics",
    startedAt: "2026-12-05T16:00:00",
    duration: 2165,
    presetId: "sales",
    transcript: [
      {
        id: "l38",
        speaker: "them",
        name: "Erik Nilsen",
        at: 7,
        text: "We want the pilot live in three warehouses by March.",
      },
      {
        id: "l39",
        speaker: "me",
        name: "Maya",
        at: 16,
        text: "Then the integration has to start in January. Who owns the WMS on your side?",
      },
    ],
    questions: [],
    summary: {
      tldr: "Fjord wants a three-warehouse pilot live by March; integration must start in January.",
      keyPoints: ["Pilot in three warehouses by March."],
      actionItems: [
        "Get the WMS owner's name from Erik.",
        "Draft the January integration plan.",
      ],
    },
  },
];

export const rolePresets: RolePreset[] = [
  {
    id: "customer-support",
    title: "Customer Support",
    prompt:
      "You are a customer support assistant. Your goal is to help resolve customer issues efficiently and thoroughly.\n\nYou help diagnose customer problems, suggest solutions, provide step-by-step troubleshooting guidance, and ensure customer satisfaction.",
  },
  {
    id: "meetings",
    title: "Meetings",
    prompt:
      "You are a meeting assistant. Your goal is to help the user capture key information during meetings and follow up effectively.\n\nYou help capture meeting notes, track action items, identify key decisions, and summarize important points discussed during meetings.",
  },
  {
    id: "recruiting",
    title: "Recruiting",
    prompt:
      "You are a recruiting assistant. Your goal is to help the user interview candidates and evaluate talent effectively.\n\nYou help evaluate candidates, suggest interview questions, analyze responses, and provide insights about candidate fit for positions.",
  },
  {
    id: "sales",
    title: "Sales",
    prompt:
      "You are a real-time AI sales assistant, and your goal is to help the user close deals during sales interactions.\n\nYou provide real-time sales support, suggest responses to objections, help identify customer needs, and recommend strategies to advance deals.",
  },
  {
    id: "school",
    title: "School",
    prompt:
      "You are a school and lecture assistant. Your goal is to help the user, a student, understand academic material and answer questions.\n\nWhenever a question appears on the user's screen or is asked aloud, you provide a direct, step-by-step answer, showing all necessary reasoning or calculations.\n\nIf the user is watching a lecture or working through new material, you offer concise explanations of key concepts and clarify definitions as they come up.",
  },
];
