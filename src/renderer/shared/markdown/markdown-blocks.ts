const fence = /^( *)(`{3,}|~{3,})(.*)$/;
const nestedFence = /^\s*(?:[-*+>]|\d{1,9}[.)])\s*.*(?:`{3,}|~{3,})/;
const listItem = /^ {0,3}(?:[-*+]|\d{1,9}[.)])(?:\s|$)/;
const htmlLine = /^ {0,3}<[a-z/!?]/i;
const linkDefinition = /^ {0,3}\[[^\]\n]+\]:/m;

const isBlank = (line: string) => line.trim() === "";
const indentOf = (line: string) => line.length - line.trimStart().length;

export function markdownBlocks(markdown: string): string[] {
  if (linkDefinition.test(markdown) || markdown.includes("\r"))
    return [markdown];
  const lines = markdown.split("\n");
  const blocks: string[] = [];
  let open: { mark: string; indent: number } | null = null;
  let start = 0;
  let inList = false;
  let afterBlank = false;
  const rest = () => lines.slice(start).join("\n");

  for (const [at, line] of lines.entries()) {
    const [, indent = "", mark, info = ""] = fence.exec(line) ?? [];
    if (open !== null) {
      const closes = mark?.startsWith(open.mark) && isBlank(info);
      if (!isBlank(line) && indentOf(line) < open.indent)
        return [...blocks, rest()];
      if (closes) open = null;
      continue;
    }
    if (isBlank(line)) {
      afterBlank = true;
      continue;
    }
    const continues = indentOf(line) > 0 || (inList && listItem.test(line));
    if (afterBlank && !continues) {
      if (at > start) blocks.push(lines.slice(start, at).join("\n"));
      start = at;
      inList = false;
    }
    if (nestedFence.test(line) || htmlLine.test(line))
      return [...blocks, rest()];
    afterBlank = false;
    if (listItem.test(line)) inList = true;
    if (mark !== undefined) open = { mark, indent: indent.length };
  }
  return [...blocks, rest()];
}
