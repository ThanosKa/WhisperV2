// A discovery call: Alex (me, the seller at Ledgerline) with Maya Chen, Head of Finance
// Operations at Northwind Freight (them). Invented people and companies.
export type Speaker = "me" | "them";
export type Line = { speaker: Speaker; text: string };

export const transcript: Line[] = [
  { speaker: "them", text: "Thanks for making time. I've got about twenty-five minutes before our close review." },
  { speaker: "me", text: "Perfect. Could you walk me through how invoices move today, from receipt to payment?" },
  { speaker: "them", text: "Sure. We take in around twenty-four hundred a month across three entities. Most come in by email, some through the carrier portal." },
  { speaker: "them", text: "Four people on AP key them into NetSuite by hand, then approvals go round in Slack. It's a mess at month end." },
  { speaker: "me", text: "How long does the close take right now?" },
  { speaker: "them", text: "Nine working days. The CFO wants five by the end of Q2, and that's the number I get judged on." },
  { speaker: "me", text: "Got it. Where do the extra days go, mostly?" },
  { speaker: "them", text: "Chasing approvals and fixing coding errors. Freight invoices have fuel surcharges that never match the PO." },
  { speaker: "me", text: "That's exactly where line-level matching helps. We flag the surcharge variance before it hits an approver." },
  { speaker: "them", text: "Okay, but pricing worries me. Per-seat won't work, we bring on six seasonal contractors every autumn." },
  { speaker: "me", text: "Fair. We also price by invoice volume, which wouldn't change when your team grows for peak." },
  { speaker: "them", text: "That's more interesting. And it has to sync both ways with NetSuite, including the custom segments." },
  { speaker: "them", text: "Security will want your SOC 2 Type II report before legal even opens the contract." },
  { speaker: "me", text: "I can send the report today under NDA. Who else signs off besides you?" },
  { speaker: "them", text: "Daniel Ortiz, our CFO. Budget for next year gets locked in mid-January, so timing matters." },
  { speaker: "me", text: "Would it help if we ran a pilot on one entity in December, so Daniel sees real numbers first?" },
  { speaker: "them", text: "Possibly. If it can show the close dropping on the UK entity, that's an easy story to tell him." },
];

export const startLines = 9;

export type AnalysisPreset = {
  id: string;
  label: string;
  title: string;
  summary: string[];
  actions: string[];
};

export const fixedPrompts = [
  "✨ What should I say next?",
  "💬 Suggest follow-up questions",
  "🗒️ Recap meeting so far",
];

export const analysisPresets: AnalysisPreset[] = [
  {
    id: "sales",
    label: "Sales",
    title: "Sales Insights",
    summary: [
      "Northwind runs about 2,400 invoices a month across 3 entities, keyed by hand by an AP team of 4.",
      "Pain: month-end close takes 9 days; the CFO's target is 5 by the end of Q2.",
      "Objection: per-seat pricing clashes with 6 seasonal contractors each autumn.",
      "Blockers: two-way NetSuite sync with custom segments, and a SOC 2 Type II report before legal.",
      "Decision: Maya and CFO Daniel Ortiz. Budget locks mid-January.",
    ],
    actions: [
      "Propose a December pilot on the UK entity",
      "Ask how fuel surcharge variances are approved today",
    ],
  },
  {
    id: "recruiting",
    label: "Recruiting",
    title: "Candidate Insights",
    summary: [
      "Explains processes clearly and ties them to a measurable target (close from 9 to 5 days).",
      "Owns the AP outcome but depends on the CFO for budget decisions.",
      "Raises cost structure and security early: thinks a step ahead.",
    ],
    actions: ["Ask for an example of a process she rebuilt", "Probe how she handled the seasonal hiring spike"],
  },
  {
    id: "support",
    label: "Customer support",
    title: "Support Insights",
    summary: [
      "Main issue: approvals stall in Slack and coding errors on freight surcharges.",
      "Integration need: NetSuite, both directions, with custom segments.",
      "Sentiment: interested, cautious about cost.",
    ],
    actions: ["Share the NetSuite sync setup guide", "Open a ticket for custom segment mapping"],
  },
  {
    id: "meetings",
    label: "Meetings",
    title: "Meeting Notes",
    summary: [
      "Walked through the invoice flow across 3 entities.",
      "Agreed the target: a 5-day close by the end of Q2.",
      "Next: SOC 2 report under NDA, then a pilot proposal.",
    ],
    actions: ["Draft the follow-up email", "Book a call with Daniel Ortiz"],
  },
];

export const followUps = [
  "Send the SOC 2 Type II report under NDA today",
  "Write a one-page pilot plan for the UK entity",
  "Price the volume tier at 2,400 invoices a month",
];

export const initialQuestion = "What should I say next?";

export const answers: { match: RegExp; answer: string }[] = [
  {
    match: /next|say/i,
    answer: `### Anchor the pilot on her number

Maya is judged on **the 9 → 5 day close**. Tie the pilot to that, not to features.

1. **Name the win:** "If the UK entity closes in five days in December, Daniel sees it before budgets lock."
2. **Remove the pricing worry:** confirm the *volume tier*, so the seasonal contractors cost nothing extra.
3. **Clear security early:** offer the SOC 2 Type II report today, under NDA.

> "What would Daniel need to see from a December pilot to put this in January's budget?"

Then stop talking and let her answer.`,
  },
  {
    match: /follow|question/i,
    answer: `### Follow-up questions

- How are fuel surcharge variances **approved today**, and by whom?
- Which **custom segments** in NetSuite must sync back?
- What did the last close look like on the **UK entity** specifically?
- Who in security reviews vendors, and how long does it take?`,
  },
  {
    match: /recap|summar/i,
    answer: `### Recap so far

- **Volume:** ~2,400 invoices a month, 3 entities, AP team of 4.
- **Goal:** close from 9 to 5 days by the end of Q2.
- **Concerns:** per-seat pricing, NetSuite sync, SOC 2 Type II.
- **Next:** pilot on the UK entity in December; budget locks mid-January.`,
  },
];

export function answerFor(question: string): string {
  const found = answers.find(({ match }) => match.test(question));
  if (found) return found.answer;
  return `### On "${question.slice(0, 60)}"

From the call so far, the strongest angle is **time to close**: Maya owns the 9 → 5 day target.

- Keep the answer tied to the **UK entity pilot**.
- Mention the **volume tier** if cost comes up.
- Offer the **SOC 2 report** before she asks again.`;
}

// The four models and their texts, from src/shared/agent-contract.ts (AI_MODELS). `free` is
// WhisperAPP's freeAllowed: the free plan locks Fable and Opus. Ask and Listen pick from the same list.
export const aiModels = [
  { value: "fable", label: "Fable 5.2", description: "The most capable model, for the hardest questions.", free: false },
  { value: "opus", label: "Opus 5.5", description: "Deep reasoning for complex questions and long calls.", free: false },
  { value: "sonnet", label: "Sonnet 5.5", description: "Strong answers at a balanced speed and cost.", free: true },
  { value: "haiku", label: "Haiku 5.5", description: "The fastest and cheapest, for quick help during a call.", free: true },
];
export const askModels = aiModels;
export const listenModels = aiModels;

// EFFORTS and EFFORT_LABELS from src/shared/agent-contract.ts; the chip drops the "(Recommended)".
export const efforts = ["low", "medium", "high", "xhigh", "max"] as const;
export type Effort = (typeof efforts)[number];
export const effortLabels: Record<Effort, string> = {
  low: "Low",
  medium: "Medium (Recommended)",
  high: "High",
  xhigh: "Extra",
  max: "Max",
};
export const maxEffortWarning = "Max uses far more Credits.";
