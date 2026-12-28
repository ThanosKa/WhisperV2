import { useState } from "react";
import { useMountEffect } from "@/renderer/shared/hooks/use-mount-effect";
import { SwitchRow } from "./setting-row";

export function ErrorReportsSwitch() {
  const [enabled, setEnabled] = useState<boolean | null>(null);

  useMountEffect(() => {
    window.api.settings
      .getErrorReports()
      .then(setEnabled)
      .catch(() => setEnabled(null));
  });

  const toggle = () => {
    if (enabled === null) return;
    window.api.settings
      .setErrorReports({ enabled: !enabled })
      .then(setEnabled)
      .catch(() => undefined);
  };

  return (
    <SwitchRow
      title="Send error reports"
      hint="Errors only, never your calls."
      checked={enabled}
      onToggle={toggle}
    />
  );
}
