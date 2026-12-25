const MOVES_IN_TEXT = new Set(["TEXTAREA", "INPUT"]);
const MOVES = new Set([
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "Home",
  "End",
]);

export type KeyPress = {
  key: string;
  metaKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
  targetTag: string | null;
};

export function movesFocus({ press }: { press: KeyPress }): boolean {
  if (press.metaKey || press.ctrlKey || press.altKey) return false;
  if (press.key === "Tab") return true;
  return MOVES.has(press.key) && !MOVES_IN_TEXT.has(press.targetTag ?? "");
}
