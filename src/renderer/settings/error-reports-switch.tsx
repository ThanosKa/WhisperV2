import { Switch } from "@whisper/ui/components/switch";
import { useState } from "react";
import { useMountEffect } from "@/renderer/shared/hooks/use-mount-effect";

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

  const on = enabled === true;
  return (
    <div
      className={`flex items-center gap-2 py-2 transition-opacity ${on ? "" : "opacity-50"}`}
    >
      <span className="flex flex-1 flex-col">
        <span className="text-caption font-medium">Send error reports</span>
        <span className="text-caption text-muted-foreground">
          Errors only, never your calls.
        </span>
      </span>
      <Switch
        aria-label="Send error reports"
        checked={on}
        disabled={enabled === null}
        onCheckedChange={toggle}
      />
    </div>
  );
}
