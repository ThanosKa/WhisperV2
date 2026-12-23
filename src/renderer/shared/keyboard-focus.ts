import { movesFocus } from "./keyboard-focus-state";

const root = document.documentElement;

export function showFocusRing(): void {
  root.dataset["keyboardFocus"] = "";
}

export function followKeyboardFocus(): void {
  const hideRing = () => {
    delete root.dataset["keyboardFocus"];
  };
  window.addEventListener(
    "keydown",
    ({ key, metaKey, ctrlKey, altKey, target }) => {
      const targetTag = target instanceof Element ? target.tagName : null;
      if (movesFocus({ press: { key, metaKey, ctrlKey, altKey, targetTag } }))
        showFocusRing();
    },
    { capture: true },
  );
  window.addEventListener("pointerdown", hideRing, { capture: true });
  window.addEventListener("blur", hideRing);
  window.addEventListener("focus", hideRing);
}
