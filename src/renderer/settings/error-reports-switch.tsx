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
      className={`flex items-center justify-between py-2 transition-all ${on ? "opacity-100" : "opacity-50"}`}
    >
      <div className="flex flex-1 flex-col">
        <span className="text-old-caption font-medium text-old-foreground">
          Send error reports
        </span>
        <span className="text-label text-white-a70">
          Errors only, never your calls.
        </span>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label="Send error reports"
        disabled={enabled === null}
        className={`plain-button relative block h-4 w-8 shrink-0 cursor-pointer rounded-full transition-all duration-(--transition-duration-old-base) ${on ? "bg-blue-500" : "bg-white-a20"}`}
        onClick={toggle}
      >
        <span
          className={`absolute top-0.5 left-0.5 size-3 rounded-circle bg-old-foreground shadow-old-control transition-transform duration-(--transition-duration-old-base) ${on ? "translate-x-4" : ""}`}
        />
      </button>
    </div>
  );
}
