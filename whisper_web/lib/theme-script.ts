export const THEME_COOKIE = "whisper-theme";
export const THEME_CHOSEN = "whisper-theme-chosen";
export const YEAR_IN_SECONDS = 31_536_000;

export const THEME_SCRIPT = `(() => {
  const root = document.documentElement;
  const system = window.matchMedia("(prefers-color-scheme: dark)");
  const chosen = () => document.cookie.match(/(?:^|; )${THEME_COOKIE}=(light|dark)(?:;|$)/)?.[1];
  const isDark = () => (chosen() ? chosen() === "dark" : system.matches);
  const change = () => {
    if (root.classList.contains("dark") === isDark()) return;
    const still = document.createElement("style");
    still.textContent = "*,*::before,*::after{transition:none!important}";
    document.head.append(still);
    root.classList.toggle("dark", isDark());
    void root.offsetHeight;
    requestAnimationFrame(() => requestAnimationFrame(() => still.remove()));
  };
  if (chosen()) document.cookie = "${THEME_COOKIE}=" + chosen() + "; path=/; max-age=${YEAR_IN_SECONDS}; samesite=lax";
  root.classList.toggle("dark", isDark());
  system.addEventListener("change", change);
  window.addEventListener("${THEME_CHOSEN}", change);
})();`;
