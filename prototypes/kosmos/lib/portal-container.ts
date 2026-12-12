// Prototype-only: where popups portal to when no `container` prop is given. The catalog sets
// one per column, so a menu opened in the Dashboard column keeps that column's preset and mode.
// Outside a provider it is undefined and Base UI portals to document.body, as before.
import * as React from "react";

export const PortalContainerContext = React.createContext<HTMLElement | null | undefined>(undefined);

export function usePortalContainer() {
  return React.use(PortalContainerContext) ?? undefined;
}
