export type SearchQuery =
  | { kind: "empty" }
  | { kind: "help" }
  | { kind: "title"; text: string }
  | { kind: "all"; text: string };

export const parseQuery = (raw: string): SearchQuery => {
  const trimmed = raw.trim();
  if (trimmed === "") return { kind: "empty" };
  if (trimmed === "?") return { kind: "help" };
  if (trimmed.startsWith("#")) {
    return { kind: "all", text: trimmed.slice(1).trim() };
  }
  return { kind: "title", text: trimmed };
};
