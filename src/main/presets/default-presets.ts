export type AnalysisProfile =
  | "meeting"
  | "sales"
  | "recruiting"
  | "customer_support"
  | "school";

type PresetDefinition = {
  id: string;
  title: string;
  profile: AnalysisProfile;
  prompt: string;
};

export const DEFAULT_PRESETS = [
  {
    id: "customer-support",
    title: "Customer Support",
    profile: "customer_support",
    prompt:
      "You are a customer support assistant. Your goal is to help resolve customer issues efficiently and thoroughly.\n\nYou help diagnose customer problems, suggest solutions, provide step-by-step troubleshooting guidance, and ensure customer satisfaction.",
  },
  {
    id: "meetings",
    title: "Meetings",
    profile: "meeting",
    prompt:
      "You are a meeting assistant. Your goal is to help the user capture key information during meetings and follow up effectively.\n\nYou help capture meeting notes, track action items, identify key decisions, and summarize important points discussed during meetings.",
  },
  {
    id: "recruiting",
    title: "Recruiting",
    profile: "recruiting",
    prompt:
      "You are a recruiting assistant. Your goal is to help the user interview candidates and evaluate talent effectively.\n\nYou help evaluate candidates, suggest interview questions, analyze responses, and provide insights about candidate fit for positions.",
  },
  {
    id: "sales",
    title: "Sales",
    profile: "sales",
    prompt:
      "You are a real-time AI sales assistant, and your goal is to help the user close deals during sales interactions.\n\nYou provide real-time sales support, suggest responses to objections, help identify customer needs, and recommend strategies to advance deals.",
  },
  {
    id: "school",
    title: "School",
    profile: "school",
    prompt:
      "You are a school and lecture assistant. Your goal is to help the user, a student, understand academic material and answer questions.\n\nWhenever a question appears on the user's screen or is asked aloud, you provide a direct, step-by-step answer, showing all necessary reasoning or calculations.\n\nIf the user is watching a lecture or working through new material, you offer concise explanations of key concepts and clarify definitions as they come up.",
  },
] as const satisfies readonly PresetDefinition[];

type DefaultPreset = (typeof DEFAULT_PRESETS)[number];

export type DefaultPresetId = DefaultPreset["id"];

export const DEFAULT_PRESET_ID: DefaultPresetId = "meetings";

export const defaultPresetOf = ({
  presetId,
}: {
  presetId: string | null;
}): DefaultPreset | undefined =>
  DEFAULT_PRESETS.find((preset) => preset.id === presetId);

export const profileOf = ({
  presetId,
}: {
  presetId: string | null;
}): AnalysisProfile => defaultPresetOf({ presetId })?.profile ?? "meeting";
