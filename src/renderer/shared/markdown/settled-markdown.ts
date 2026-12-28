const fence = /^\s*(`{3,}|~{3,})(.*)$/;
const markWithNoText =
  /^\s*(?:#{1,6}|>|[-*+_=]{1,3}|`{1,2}|~{1,2}|\d{1,9}[.)]?|[-*+]\s+\[[ xX]?\]?)\s*$/;
const separatorSoFar = /^\s*\|[\s|:-]*$/;
const separator = /^\s*\|(?:\s*:?-+:?\s*\|)+\s*$/;
const linkText = /(^|[\s(*_>])\[([^\]\n]*[^\]\d\s][^\]\n]*)\]$/;

function openFence(lines: readonly string[]) {
  let open: { mark: string; line: number } | null = null;
  for (const [line, text] of lines.entries()) {
    const [, mark, rest = ""] = fence.exec(text) ?? [];
    if (!mark) continue;
    if (!open) open = { mark, line };
    else if (mark.startsWith(open.mark) && rest.trim() === "") open = null;
  }
  return open;
}

function unfinishedTableStart(lines: readonly string[]) {
  const last = lines.at(-1) === "" ? lines.length - 1 : lines.length;
  let start = last;
  while (start > 0 && lines[start - 1]?.trimStart().startsWith("|")) start -= 1;
  const [header, second] = lines.slice(start, last);
  if (header === undefined || last - start > 2) return null;
  if (second === undefined) return start;
  const finished = last < lines.length && separator.test(second);
  return !finished && separatorSoFar.test(second) ? start : null;
}

export function settledMarkdown(markdown: string): string {
  const lines = markdown.split("\n");
  const last = lines.length - 1;
  const code = openFence(lines);
  const lastLine = lines[last] ?? "";
  if (code) {
    const typingFence =
      code.line === last || /^\s*(?:`{1,2}|~{1,2})$/.test(lastLine);
    return typingFence ? lines.slice(0, last).join("\n") : markdown;
  }
  const table = unfinishedTableStart(lines);
  if (table !== null) return lines.slice(0, table).join("\n");
  if (markWithNoText.test(lastLine)) return lines.slice(0, last).join("\n");
  const insideCode = (lastLine.match(/`/g) ?? []).length % 2 === 1;
  return insideCode ? markdown : markdown.replace(linkText, "$1$2");
}
