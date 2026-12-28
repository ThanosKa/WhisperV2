import type * as React from "react";

export function cssVars(
  vars: Record<`--${string}`, string | number | undefined>,
): React.CSSProperties {
  return vars;
}
