export function followGlassTransparency(): void {
  const apply = (transparency: number) =>
    document.documentElement.style.setProperty(
      "--glass-transparency",
      String(transparency),
    );
  window.api.events.on({
    channel: "settings:transparency-changed",
    listener: apply,
  });
  window.api.settings
    .getTransparency()
    .then(apply)
    .catch((error: unknown) =>
      console.warn("[Glass] Failed to read the transparency:", error),
    );
}
