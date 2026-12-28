import type { Nodes, Root } from "mdast";

const LINE_BREAK = /^<br\s*\/?>$/i;

function breakLines(node: Nodes) {
  if (!("children" in node)) return;
  for (const [index, child] of node.children.entries()) {
    if (child.type === "html" && LINE_BREAK.test(child.value.trim()))
      node.children.splice(index, 1, { type: "break" });
    else breakLines(child);
  }
}

export function remarkLineBreakTags() {
  return (tree: Root) => breakLines(tree);
}
