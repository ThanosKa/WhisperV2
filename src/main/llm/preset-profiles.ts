export type ProfilePreset =
  | "meeting"
  | "sales"
  | "recruiting"
  | "customer_support"
  | "school";

export function profilePresetOf({
  presetId,
}: {
  presetId: string | null;
}): ProfilePreset {
  switch (presetId) {
    case "sales":
      return "sales";
    case "recruiting":
      return "recruiting";
    case "customer-support":
      return "customer_support";
    case "school":
      return "school";
    case null:
    default:
      return "meeting";
  }
}
