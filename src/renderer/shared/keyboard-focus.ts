import { movesFocus } from "./keyboard-focus-state";

export function followKeyboardFocus(): void {
  const root = document.documentElement;
  const hideRing = () => {
    delete root.dataset["keyboardFocus"];
  };
  window.addEventListener(
    "keydown",
    ({ key, metaKey, ctrlKey, altKey, target }) => {
      const targetTag = target instanceof Element ? target.tagName : null;
      if (movesFocus({ press: { key, metaKey, ctrlKey, altKey, targetTag } }))
        root.dataset["keyboardFocus"] = "";
    },
    { capture: true },
  );
  window.addEventListener("pointerdown", hideRing, { capture: true });
  window.addEventListener("blur", hideRing);
  window.addEventListener("focus", hideRing);
}
