"use client";

import { useDirection } from "@base-ui/react/direction-provider";
import { mergeProps } from "@base-ui/react/merge-props";
import { Popover as PopoverPrimitive } from "@base-ui/react/popover";
import { Tooltip as TooltipPrimitive } from "@base-ui/react/tooltip";
import { useRender } from "@base-ui/react/use-render";
import {
  ChevronDown,
  ChevronRight,
  ChevronsUpDown,
  PanelLeftIcon,
} from "lucide-react";
import * as React from "react";
import { cn } from "@/app/prototypes/kosmos/_kosmos/lib/cn";
import { cssVars } from "@/app/prototypes/kosmos/_kosmos/lib/css-vars";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@/app/prototypes/kosmos/_kosmos/ui/avatar";
import {
  Button,
  type ButtonProps,
} from "@/app/prototypes/kosmos/_kosmos/ui/button";
import {
  Collapsible,
  CollapsibleContent,
} from "@/app/prototypes/kosmos/_kosmos/ui/collapsible";
import {
  Drawer,
  DrawerContent,
  DrawerTitle,
} from "@/app/prototypes/kosmos/_kosmos/ui/drawer";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/app/prototypes/kosmos/_kosmos/ui/dropdown-menu";
import { Kbd, KbdGroup } from "@/app/prototypes/kosmos/_kosmos/ui/kbd";
import {
  ScrollArea,
  type ScrollAreaProps,
} from "@/app/prototypes/kosmos/_kosmos/ui/scroll-area";
import { Separator } from "@/app/prototypes/kosmos/_kosmos/ui/separator";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
} from "@/app/prototypes/kosmos/_kosmos/ui/tooltip";

const MOBILE_BREAKPOINT = 768;
const KEYBOARD_STEP = 16;
const ICON_WIDTH = 48;

const ICON_TOOLTIP_OFFSET = 15;

type SidebarCollapsible = "offcanvas" | "icon";

type SidebarContextValue = {
  open: boolean;
  setOpen: (open: boolean) => void;
  setOpenInstantly: (open: boolean) => void;
  openMobile: boolean;
  setOpenMobile: (open: boolean) => void;
  toggleSidebar: () => void;
  collapsible: SidebarCollapsible;
  setCollapsible: (collapsible: SidebarCollapsible) => void;
  storageKey: string | null;
  keyboardShortcut: string | null;
  isMobile: boolean;
  usesDefaultBreakpoint: boolean;
  width: number;
  setWidth: (width: number) => void;
  defaultWidth: number;
  minWidth: number;
  maxWidth: number;
  resizing: boolean;
  setResizing: (resizing: boolean) => void;
  sidebarId: string;
};

const SidebarContext = React.createContext<SidebarContextValue | null>(null);

function useSidebar() {
  const context = React.useContext(SidebarContext);
  if (!context)
    throw new Error("useSidebar must be used inside a SidebarProvider.");
  return context;
}

function useIsMobile(breakpoint: number) {
  const query = `(max-width: ${breakpoint - 1}px)`;
  const subscribe = React.useCallback(
    (onChange: () => void) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    [query],
  );
  return React.useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
}

const subscribeNever = () => () => {};

function useHydrated() {
  return React.useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false,
  );
}

function useIsMac() {
  return React.useSyncExternalStore(
    subscribeNever,
    () => /Mac|iPhone|iPad/.test(navigator.userAgent),
    () => true,
  );
}

const storageListeners = new Set<() => void>();

function subscribeStorage(onChange: () => void) {
  storageListeners.add(onChange);
  window.addEventListener("storage", onChange);
  return () => {
    storageListeners.delete(onChange);
    window.removeEventListener("storage", onChange);
  };
}

function readStorage(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage({ key, value }: { key: string; value: string }) {
  try {
    localStorage.setItem(key, value);
  } catch {
    return;
  }
  storageListeners.forEach((listener) => listener());
}

function useStoredOpen(key: string | null) {
  const stored = React.useSyncExternalStore(
    subscribeStorage,
    () => (key ? readStorage(key) : null),
    () => null,
  );
  return stored === "expanded" ? true : stored === "collapsed" ? false : null;
}

const restoreScript = ({
  key,
  collapsible,
}: {
  key: string;
  collapsible: SidebarCollapsible;
}) =>
  `(function(e,k,m){try{var v=localStorage.getItem(k);if(v!=='expanded'&&v!=='collapsed')return;e.setAttribute('data-state',v);e.setAttribute('data-collapsible',v==='collapsed'?m:'')}catch(_){}})(document.currentScript.parentElement,${JSON.stringify(key)},${JSON.stringify(collapsible)})`;

const inertScript =
  "(function(e){e.previousElementSibling.firstElementChild.inert=e.parentElement.getAttribute('data-collapsible')==='offcanvas'})(document.currentScript)";

function useControllable<T>({
  value,
  defaultValue,
  onChange,
}: {
  value: T | undefined;
  defaultValue: T;
  onChange?: ((value: T) => void) | undefined;
}) {
  const [uncontrolled, setUncontrolled] = React.useState(defaultValue);
  const current = value === undefined ? uncontrolled : value;
  const setValue = React.useCallback(
    (next: T) => {
      if (value === undefined) setUncontrolled(next);
      onChange?.(next);
    },
    [value, onChange],
  );
  return [current, setValue] as const;
}

type SidebarProviderProps = React.ComponentProps<"div"> & {
  /** Whether the sidebar starts open from `mobileBreakpoint` up. */
  defaultOpen?: boolean;
  /** Whether the sidebar is open from `mobileBreakpoint` up. Use with `onOpenChange`. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** The starting width in pixels. A double click on the resize handle returns to it. */
  defaultWidth?: number;
  /** The width in pixels. Use with `onWidthChange`, for example to save it. */
  width?: number;
  onWidthChange?: (width: number) => void;
  minWidth?: number;
  maxWidth?: number;
  /** Below this viewport width in pixels the sidebar opens as a drawer instead. */
  mobileBreakpoint?: number;
  /**
   * The local storage key that keeps the open state between visits; `false` keeps nothing. Unused while `open` is
   * controlled. Give each sidebar on a page its own key.
   */
  storageKey?: string | false;
  /**
   * The key that collapses and reopens the sidebar beside the page together with ⌘ (Ctrl on Windows and Linux); it
   * does nothing to the phone drawer. `false` turns it off.
   */
  keyboardShortcut?: string | false;
};

function SidebarProvider({
  defaultOpen = true,
  open: openProp,
  onOpenChange,
  defaultWidth = 256,
  width: widthProp,
  onWidthChange,
  minWidth = 208,
  maxWidth = 384,
  mobileBreakpoint = MOBILE_BREAKPOINT,
  storageKey: storageKeyProp = "sidebar-state",
  keyboardShortcut: keyboardShortcutProp = "b",
  className,
  style,
  children,
  ...props
}: SidebarProviderProps) {
  const isMobile = useIsMobile(mobileBreakpoint);
  const usesDefaultBreakpoint = mobileBreakpoint === MOBILE_BREAKPOINT;
  const storageKey =
    openProp === undefined && storageKeyProp !== false ? storageKeyProp : null;
  const keyboardShortcut =
    keyboardShortcutProp === false ? null : keyboardShortcutProp.toLowerCase();
  const storedOpen = useStoredOpen(storageKey);
  const [openState, setOpenState] = useControllable({
    value: openProp,
    defaultValue: defaultOpen,
    onChange: onOpenChange,
  });
  const open =
    openProp === undefined && storedOpen !== null ? storedOpen : openState;
  const [width, setWidthState] = useControllable({
    value: widthProp,
    defaultValue: defaultWidth,
    onChange: onWidthChange,
  });
  const [openMobile, setOpenMobile] = React.useState(false);
  const [resizing, setResizing] = React.useState(false);
  const [snapping, setSnapping] = React.useState(false);
  const [collapsible, setCollapsible] =
    React.useState<SidebarCollapsible>("offcanvas");
  const sidebarId = React.useId();

  const setOpen = React.useCallback(
    (next: boolean) => {
      setOpenState(next);
      if (storageKey)
        writeStorage({
          key: storageKey,
          value: next ? "expanded" : "collapsed",
        });
    },
    [setOpenState, storageKey],
  );

  const setOpenInstantly = React.useCallback(
    (next: boolean) => {
      setSnapping(true);
      setOpen(next);
      requestAnimationFrame(() =>
        requestAnimationFrame(() => setSnapping(false)),
      );
    },
    [setOpen],
  );

  const setWidth = React.useCallback(
    (next: number) =>
      setWidthState(Math.round(Math.min(maxWidth, Math.max(minWidth, next)))),
    [setWidthState, minWidth, maxWidth],
  );
  const toggleSidebar = React.useCallback(() => {
    if (isMobile) setOpenMobile((value) => !value);
    else setOpen(!open);
  }, [isMobile, open, setOpen]);

  React.useEffect(() => {
    if (!keyboardShortcut || isMobile) return;
    function onKeyDown(event: KeyboardEvent) {
      const modifier = /Mac|iPhone|iPad/.test(navigator.userAgent)
        ? event.metaKey
        : event.ctrlKey;
      if (
        event.key.toLowerCase() !== keyboardShortcut ||
        !modifier ||
        event.altKey ||
        event.shiftKey
      )
        return;
      if (
        event.defaultPrevented ||
        (event.target instanceof HTMLElement && event.target.isContentEditable)
      )
        return;
      event.preventDefault();
      setOpenInstantly(!open);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [keyboardShortcut, isMobile, open, setOpenInstantly]);

  const context = React.useMemo<SidebarContextValue>(
    () => ({
      open,
      setOpen,
      setOpenInstantly,
      openMobile,
      setOpenMobile,
      toggleSidebar,
      collapsible,
      setCollapsible,
      storageKey,
      keyboardShortcut,
      isMobile,
      usesDefaultBreakpoint,
      width,
      setWidth,
      defaultWidth,
      minWidth,
      maxWidth,
      resizing,
      setResizing,
      sidebarId,
    }),
    [
      open,
      setOpen,
      setOpenInstantly,
      openMobile,
      toggleSidebar,
      collapsible,
      storageKey,
      keyboardShortcut,
      isMobile,
      usesDefaultBreakpoint,
      width,
      setWidth,
      defaultWidth,
      minWidth,
      maxWidth,
      resizing,
      sidebarId,
    ],
  );

  return (
    <SidebarContext.Provider value={context}>
      <div
        data-slot="sidebar-wrapper"
        data-resizing={resizing ? "" : undefined}
        data-snapping={snapping ? "" : undefined}
        style={{
          ...cssVars({
            "--sidebar-width": `${width}px`,
            "--sidebar-width-icon": `${ICON_WIDTH}px`,
          }),
          ...style,
        }}
        className={cn(
          "group/sidebar-wrapper flex min-h-svh w-full bg-background text-foreground data-resizing:cursor-col-resize data-resizing:select-none",
          className,
        )}
        {...props}
      >
        {children}
      </div>
    </SidebarContext.Provider>
  );
}

type SidebarProps = React.ComponentProps<"div"> & {
  /** The drawer's accessible name on phones, where the sidebar opens as a dialog. */
  label?: string;
  /** How the sidebar collapses: to the edge (`offcanvas`), or to a column of icons that name their item in a tooltip (`icon`). */
  collapsible?: SidebarCollapsible;
};

function Sidebar({
  className,
  children,
  label = "Sidebar",
  collapsible = "offcanvas",
  ...props
}: SidebarProps) {
  const {
    isMobile,
    usesDefaultBreakpoint,
    open,
    openMobile,
    setOpenMobile,
    setCollapsible,
    storageKey,
    sidebarId,
  } = useSidebar();
  const hydrated = useHydrated();
  const side = useDirection() === "rtl" ? "right" : "left";

  React.useLayoutEffect(
    () => setCollapsible(collapsible),
    [collapsible, setCollapsible],
  );

  if (isMobile) {
    return (
      <Drawer
        open={openMobile}
        onOpenChange={setOpenMobile}
        swipeDirection={side}
      >
        <DrawerContent
          id={sidebarId}
          showCloseButton={false}
          className={cn(
            "bg-sidebar text-sidebar-foreground",
            "data-[swipe-direction=left]:w-72 data-[swipe-direction=left]:max-w-[calc(100%-1rem)] sm:data-[swipe-direction=left]:w-72",
            "data-[swipe-direction=right]:w-72 data-[swipe-direction=right]:max-w-[calc(100%-1rem)] sm:data-[swipe-direction=right]:w-72",
          )}
        >
          <DrawerTitle className="sr-only">{label}</DrawerTitle>
          <div
            data-slot="sidebar"
            data-mobile=""
            className={cn("flex min-h-0 flex-1 flex-col", className)}
            {...props}
          >
            {children}
          </div>
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <div
      data-slot="sidebar"
      data-state={open ? "expanded" : "collapsed"}
      data-collapsible={open ? "" : collapsible}
      suppressHydrationWarning
      className={cn(
        "group/sidebar relative w-(--sidebar-width) shrink-0 data-[collapsible=icon]:w-(--sidebar-width-icon) data-[collapsible=offcanvas]:w-0",
        usesDefaultBreakpoint && "max-md:hidden",
        "motion-safe:transition-[width] motion-safe:duration-slow motion-safe:ease-smooth-in-out",
        "motion-reduce:[transition:opacity_var(--transition-duration-fast)_var(--ease-power3-out),width_0s] motion-reduce:data-[collapsible=offcanvas]:opacity-0",
        "motion-reduce:data-[state=collapsed]:[transition:opacity_var(--transition-duration-fast)_var(--ease-power3-out),width_0s_var(--transition-duration-fast)]",
        "group-data-resizing/sidebar-wrapper:transition-none group-data-snapping/sidebar-wrapper:transition-none",
      )}
    >
      {storageKey && !hydrated ? (
        <script
          dangerouslySetInnerHTML={{
            __html: restoreScript({ key: storageKey, collapsible }),
          }}
        />
      ) : null}
      <div
        data-slot="sidebar-inner"
        className="sticky top-0 h-svh max-h-full overflow-hidden border-e border-sidebar-border bg-sidebar text-sidebar-foreground group-data-[collapsible=offcanvas]/sidebar:border-e-0"
      >
        <div
          inert={!open && collapsible === "offcanvas"}
          suppressHydrationWarning
          className={cn(
            "flex h-full flex-col",
            collapsible === "icon" ? "w-full" : "w-(--sidebar-width)",
            className,
          )}
          {...props}
          id={sidebarId}
        >
          <TooltipProvider>{children}</TooltipProvider>
        </div>
      </div>
      {storageKey && !hydrated ? (
        <script dangerouslySetInnerHTML={{ __html: inertScript }} />
      ) : null}
    </div>
  );
}

function SidebarResizeHandle({
  className,
  ...props
}: React.ComponentProps<"div">) {
  const {
    isMobile,
    usesDefaultBreakpoint,
    open,
    setOpen,
    setOpenInstantly,
    width,
    setWidth,
    defaultWidth,
    minWidth,
    maxWidth,
    setResizing,
    collapsible,
    sidebarId,
  } = useSidebar();
  const collapsedWidth = collapsible === "icon" ? ICON_WIDTH : 0;
  const drag = React.useRef<{
    startX: number;
    startWidth: number;
    direction: number;
  } | null>(null);
  const [dragging, setDragging] = React.useState(false);

  if (isMobile) return null;

  const direction = (element: HTMLElement) =>
    getComputedStyle(element).direction === "rtl" ? -1 : 1;

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    event.currentTarget.focus({ preventScroll: true });
    drag.current = {
      startX: event.clientX,
      startWidth: open ? width : collapsedWidth,
      direction: direction(event.currentTarget),
    };
    setDragging(true);
    setResizing(true);
  };

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    const next =
      drag.current.startWidth +
      (event.clientX - drag.current.startX) * drag.current.direction;
    if (next < (collapsedWidth + minWidth) / 2) {
      if (open) setOpen(false);
      return;
    }
    if (!open) setOpen(true);
    setWidth(next);
  };

  const endDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId))
      event.currentTarget.releasePointerCapture(event.pointerId);
    drag.current = null;
    setDragging(false);
    setResizing(false);
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? KEYBOARD_STEP * 4 : KEYBOARD_STEP;
    const sign = direction(event.currentTarget);
    let next: number | null = null;
    if (event.key === "ArrowRight") next = width + step * sign;
    else if (event.key === "ArrowLeft") next = width - step * sign;
    else if (event.key === "Home") next = minWidth;
    else if (event.key === "End") next = maxWidth;
    else if (event.key === "Enter") {
      event.preventDefault();
      setOpenInstantly(!open);
      return;
    } else return;
    event.preventDefault();
    setResizing(true);
    if (!open) {
      if (next <= width && event.key !== "Home" && event.key !== "End") return;
      setOpen(true);
    }
    setWidth(next);
  };

  return (
    <div
      role="separator"
      tabIndex={0}
      aria-orientation="vertical"
      aria-controls={sidebarId}
      aria-label="Resize sidebar"
      aria-valuenow={open ? width : collapsedWidth}
      aria-valuemin={collapsedWidth}
      aria-valuemax={maxWidth}
      aria-valuetext={
        open
          ? `${width} pixels`
          : collapsible === "icon"
            ? "Collapsed to icons"
            : "Collapsed"
      }
      data-slot="sidebar-resize-handle"
      data-state={open ? "expanded" : "collapsed"}
      data-dragging={dragging ? "" : undefined}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onKeyDown={onKeyDown}
      onKeyUp={() => setResizing(false)}
      onBlur={() => setResizing(false)}
      onDoubleClick={() => {
        setOpen(true);
        setWidth(defaultWidth);
      }}
      className={cn(
        "relative z-20 w-0 shrink-0 cursor-col-resize touch-none self-stretch",
        "my-0.5",
        usesDefaultBreakpoint && "max-md:hidden",
        "focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-ring",
        "before:absolute before:inset-y-0 before:-start-1 before:w-2",
        "after:pointer-events-none after:absolute after:inset-y-0 after:-start-px after:w-0.5 after:bg-transparent after:transition-[background-color]",
        "hover:after:bg-sidebar-foreground/20 data-dragging:after:bg-sidebar-foreground/20",
        className,
      )}
      {...props}
    />
  );
}

type SidebarTriggerProps = Omit<
  Extract<ButtonProps, { href?: undefined }>,
  "variant" | "size"
>;

function SidebarTrigger({ className, onClick, ...props }: SidebarTriggerProps) {
  const {
    toggleSidebar,
    isMobile,
    open,
    openMobile,
    keyboardShortcut,
    sidebarId,
  } = useSidebar();
  const isMac = useIsMac();
  const key = isMobile ? undefined : keyboardShortcut?.toUpperCase();
  return (
    <Tooltip>
      <TooltipPrimitive.Trigger
        render={
          <Button
            variant="secondary"
            size="icon"
            data-slot="sidebar-trigger"
            aria-label="Toggle sidebar"
            aria-expanded={isMobile ? openMobile : open}
            aria-controls={isMobile && !openMobile ? undefined : sidebarId}
            aria-keyshortcuts={
              key ? `${isMac ? "Meta" : "Control"}+${key}` : undefined
            }
            className={className}
            onClick={(event) => {
              onClick?.(event);
              toggleSidebar();
            }}
            {...props}
          >
            <PanelLeftIcon aria-hidden />
          </Button>
        }
      />
      <TooltipContent
        side="bottom"
        className={cn(key && "flex items-center gap-2 pe-1")}
      >
        Toggle sidebar
        {key ? (
          <KbdGroup>
            <Kbd>{isMac ? "⌘" : "Ctrl"}</Kbd>
            <Kbd>{key}</Kbd>
          </KbdGroup>
        ) : null}
      </TooltipContent>
    </Tooltip>
  );
}

function SidebarInset({
  className,
  render,
  ...props
}: useRender.ComponentProps<"main">) {
  return useRender({
    defaultTagName: "main",
    render,
    props: mergeProps<"main">(
      {
        className: cn(
          "relative flex min-w-0 flex-1 flex-col bg-background",
          className,
        ),
      },
      props,
    ),
    state: { slot: "sidebar-inset" },
  });
}

function SidebarHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sidebar-header"
      className={cn(
        "flex shrink-0 flex-col gap-2 border-b border-sidebar-border p-2",
        className,
      )}
      {...props}
    />
  );
}

function SidebarFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sidebar-footer"
      className={cn(
        "mt-auto flex shrink-0 flex-col gap-2 border-t border-sidebar-border p-2",
        className,
      )}
      {...props}
    />
  );
}

function SidebarContent({
  className,
  render = <div />,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  render?: ScrollAreaProps["viewportRender"];
}) {
  const viewportRender: ScrollAreaProps["viewportRender"] =
    typeof render === "function"
      ? (viewportProps, state) => {
          const { tw, ...merged } = mergeProps<"div">(viewportProps, props);
          return render({ ...merged, ...(tw !== undefined && { tw }) }, state);
        }
      : React.cloneElement(render, props);
  return (
    <ScrollArea
      data-slot="sidebar-content"
      focusable={false}
      className="min-h-0 flex-1 rounded-none group-data-[collapsible=icon]/sidebar:[&>[data-slot=scroll-area-scrollbar]]:hidden"
      viewportClassName={cn(
        "overscroll-contain",
        "group-data-[collapsible=icon]/sidebar:data-has-overflow-y:pe-0 [&>[data-slot=scroll-area-content]]:min-w-0!",
        className,
      )}
      viewportRender={viewportRender}
    >
      {children}
    </ScrollArea>
  );
}

function SidebarSeparator({
  className,
  ...props
}: React.ComponentProps<typeof Separator>) {
  return (
    <Separator
      data-slot="sidebar-separator"
      className={cn(
        "mx-2 border-sidebar-border data-[orientation=horizontal]:w-auto",
        className,
      )}
      {...props}
    />
  );
}

function SidebarGroup({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sidebar-group"
      className={cn(
        "flex w-full min-w-0 flex-col px-2 py-3 not-first:border-t not-first:border-sidebar-border",
        className,
      )}
      {...props}
    />
  );
}

function SidebarGroupLabel({
  className,
  render,
  ...props
}: useRender.ComponentProps<"div">) {
  return useRender({
    defaultTagName: "div",
    render,
    props: mergeProps<"div">(
      {
        title: typeof props.children === "string" ? props.children : undefined,
        className: cn(
          "flex h-6 shrink-0 items-center truncate px-2 text-caption tracking-[0.08em] text-muted-foreground uppercase",
          "transition-[opacity] group-data-[collapsible=icon]/sidebar:opacity-0 group-data-snapping/sidebar-wrapper:transition-none",
          "motion-safe:group-data-[state=expanded]/sidebar:delay-(--transition-duration-fast) group-data-snapping/sidebar-wrapper:delay-0",
          className,
        ),
      },
      props,
    ),
    state: { slot: "sidebar-group-label" },
  });
}

function SidebarMenu({ className, ...props }: React.ComponentProps<"ul">) {
  return (
    <ul
      data-slot="sidebar-menu"
      className={cn("flex w-full min-w-0 flex-col gap-0.5", className)}
      {...props}
    />
  );
}

function SidebarMenuItem({ className, ...props }: React.ComponentProps<"li">) {
  return (
    <li
      data-slot="sidebar-menu-item"
      className={cn("group/menu-item relative", className)}
      {...props}
    />
  );
}

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown
  ? Omit<T, K>
  : never;

type SidebarMenuButtonProps = DistributiveOmit<
  ButtonProps,
  "variant" | "size"
> & {
  /** Marks the current page: `aria-current="page"` on a link, a highlight (flat in light, raised in dark) and the label and icon in `accent-text`. */
  isActive?: boolean;
  /** The item's name, shown in a tooltip beside the icon while the sidebar is collapsed to icons. */
  tooltip?: React.ReactNode;
};

function useIconsOnly() {
  const sidebar = React.useContext(SidebarContext);
  return (
    sidebar !== null &&
    !sidebar.isMobile &&
    !sidebar.open &&
    sidebar.collapsible === "icon"
  );
}

function SidebarMenuButton({
  isActive = false,
  tooltip,
  className,
  ...props
}: SidebarMenuButtonProps) {
  const sidebar = React.useContext(SidebarContext);
  const iconsOnly = useIconsOnly();
  const isLink = props.href !== undefined;
  const {
    onClickCapture,
  }: {
    onClickCapture?: React.MouseEventHandler<HTMLElement> | undefined;
  } = props;
  const button = (
    <Button
      variant="item"
      size="md"
      data-slot="sidebar-menu-button"
      data-active={isActive ? "" : undefined}
      aria-current={isActive ? (isLink ? "page" : "true") : undefined}
      title={!iconsOnly && typeof tooltip === "string" ? tooltip : undefined}
      className={cn(
        "relative h-7.5 w-full min-w-0 justify-start gap-2 overflow-hidden rounded-[calc(var(--radius-lg)-4px)] px-2 font-normal text-muted-foreground",
        "transition-[background-color,color,box-shadow] hover:not-data-disabled:bg-sidebar-accent hover:not-data-disabled:text-sidebar-foreground",
        "data-active:bg-sidebar-accent data-active:text-accent-text hover:data-active:not-data-disabled:bg-sidebar-accent hover:data-active:not-data-disabled:text-accent-text",
        "dark:data-active:bg-muted dark:data-active:shadow-control dark:hover:data-active:not-data-disabled:bg-muted",
        "[&>span]:min-w-0 [&>span]:truncate [&_svg]:text-muted-foreground data-active:[&_svg]:text-accent-text",
        "[&>span]:transition-[opacity] group-data-[collapsible=icon]/sidebar:[&>span:not(:first-child)]:opacity-0",
        "motion-safe:group-data-[state=expanded]/sidebar:[&>span]:delay-(--transition-duration-fast) group-data-snapping/sidebar-wrapper:[&>span]:transition-none group-data-snapping/sidebar-wrapper:[&>span]:delay-0",
        className,
      )}
      {...props}
      onClickCapture={(event: React.MouseEvent<HTMLElement>) => {
        onClickCapture?.(event);
        if (isLink && sidebar?.isMobile) sidebar.setOpenMobile(false);
      }}
    />
  );
  if (tooltip === undefined) return button;
  return (
    <Tooltip disabled={!iconsOnly}>
      <TooltipPrimitive.Trigger render={button} />
      <TooltipContent side="inline-end" sideOffset={ICON_TOOLTIP_OFFSET}>
        {tooltip}
      </TooltipContent>
    </Tooltip>
  );
}

function SidebarMenuBadge({
  className,
  ...props
}: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="sidebar-menu-badge"
      className={cn(
        "ms-auto inline-flex h-4.5 min-w-4.5 shrink-0 items-center justify-center rounded-full border border-input bg-muted px-1.5 text-caption leading-none font-medium text-muted-foreground tabular-nums",
        className,
      )}
      {...props}
    />
  );
}

type SidebarSubmenuContextValue = {
  open: boolean;
  setOpen: (open: boolean) => void;
  popoverOpen: boolean;
  setPopoverOpen: (open: boolean) => void;
  iconsOnly: boolean;
  label: React.ReactNode;
  panelId: string;
};

const SidebarSubmenuContext =
  React.createContext<SidebarSubmenuContextValue | null>(null);

function useSidebarSubmenu() {
  const context = React.useContext(SidebarSubmenuContext);
  if (!context)
    throw new Error(
      "SidebarSubmenu parts must be used inside a SidebarSubmenu.",
    );
  return context;
}

const SidebarSubmenuPopupContext = React.createContext(false);

type SidebarSubmenuProps = {
  /** The submenu's name, the heading of its popover in icon mode. Usually the trigger's label. */
  label: React.ReactNode;
  /** Whether the panel starts open. */
  defaultOpen?: boolean;
  /** Whether the panel is open. Use with `onOpenChange`. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Whether the popover is open in icon mode. Use with `onPopoverOpenChange`. */
  popoverOpen?: boolean;
  onPopoverOpenChange?: (open: boolean) => void;
  className?: string;
  children?: React.ReactNode;
};

function SidebarSubmenu({
  label,
  defaultOpen = false,
  open: openProp,
  onOpenChange,
  popoverOpen: popoverOpenProp,
  onPopoverOpenChange,
  className,
  children,
}: SidebarSubmenuProps) {
  const iconsOnly = useIconsOnly();
  const [open, setOpen] = useControllable({
    value: openProp,
    defaultValue: defaultOpen,
    onChange: onOpenChange,
  });
  const [popoverOpenState, setPopoverOpen] = useControllable({
    value: popoverOpenProp,
    defaultValue: false,
    onChange: onPopoverOpenChange,
  });
  const popoverOpen = iconsOnly && popoverOpenState;
  React.useEffect(() => {
    if (!iconsOnly && popoverOpenState) setPopoverOpen(false);
  }, [iconsOnly, popoverOpenState, setPopoverOpen]);
  const panelId = React.useId();
  const context = React.useMemo<SidebarSubmenuContextValue>(
    () => ({
      open,
      setOpen,
      popoverOpen,
      setPopoverOpen,
      iconsOnly,
      label,
      panelId,
    }),
    [open, setOpen, popoverOpen, setPopoverOpen, iconsOnly, label, panelId],
  );
  return (
    <SidebarSubmenuContext.Provider value={context}>
      <PopoverPrimitive.Root
        open={popoverOpen}
        onOpenChange={(next) => {
          if (iconsOnly || !next) setPopoverOpen(next);
        }}
      >
        <Collapsible
          data-slot="sidebar-submenu"
          open={open && !iconsOnly}
          onOpenChange={(next) => {
            if (!iconsOnly) setOpen(next);
          }}
          className={className}
        >
          {children}
        </Collapsible>
      </PopoverPrimitive.Root>
    </SidebarSubmenuContext.Provider>
  );
}

type SidebarSubmenuTriggerProps = Omit<
  Extract<ButtonProps, { href?: undefined }>,
  "variant" | "size"
> & {
  /**
   * Marks the submenu that holds the current page. The trigger takes the current page's highlight while the page is
   * out of sight: while the panel is closed, and in icon mode.
   */
  isActive?: boolean;
};

function SidebarSubmenuTrigger({
  isActive = false,
  className,
  children,
  onClick,
  ...props
}: SidebarSubmenuTriggerProps) {
  const { open, setOpen, iconsOnly, panelId } = useSidebarSubmenu();
  const panelOpen = open && !iconsOnly;
  const disclosure = iconsOnly
    ? {}
    : {
        "aria-haspopup": undefined,
        "aria-expanded": panelOpen,
        "aria-controls": panelId,
      };
  return (
    <PopoverPrimitive.Trigger
      openOnHover={iconsOnly}
      {...disclosure}
      render={
        <SidebarMenuButton
          data-slot="sidebar-submenu-trigger"
          data-active={isActive && !panelOpen ? "" : undefined}
          aria-current={isActive && !panelOpen ? "true" : undefined}
          data-panel-open={panelOpen ? "" : undefined}
          className={cn(
            "group/submenu-trigger data-popup-open:bg-sidebar-accent",
            className,
          )}
          onClick={(event: Parameters<NonNullable<typeof onClick>>[0]) => {
            onClick?.(event);
            if (!iconsOnly && !event.defaultPrevented) setOpen(!open);
          }}
          {...props}
        />
      }
    >
      {children}
      <span
        aria-hidden
        className="relative ms-auto -me-0.5 size-3.5 shrink-0 *:absolute *:inset-0"
      >
        <ChevronRight
          className={cn(
            "transition-[rotate,opacity] duration-fast ease-power3-out rtl:rotate-180 group-data-panel-open/submenu-trigger:duration-slow",
            "motion-safe:group-data-panel-open/submenu-trigger:rotate-90 motion-safe:group-data-panel-open/submenu-trigger:ease-smooth-in-out",
            "motion-reduce:group-data-panel-open/submenu-trigger:opacity-0",
          )}
        />
        <ChevronDown className="opacity-0 transition-[opacity] duration-fast motion-reduce:group-data-panel-open/submenu-trigger:opacity-100" />
      </span>
    </PopoverPrimitive.Trigger>
  );
}

type SidebarSubmenuContentProps = React.ComponentProps<"ul"> & {
  /** The element the popover renders into in icon mode. Defaults to `document.body`. */
  container?: PopoverPrimitive.Portal.Props["container"];
};

function SidebarSubmenuContent({
  className,
  children,
  container,
  id,
  ...props
}: SidebarSubmenuContentProps) {
  const { label, panelId } = useSidebarSubmenu();
  return (
    <>
      <CollapsibleContent id={panelId} hiddenUntilFound>
        <ul
          id={id}
          data-slot="sidebar-submenu-content"
          className={cn(
            "flex w-full min-w-0 flex-col gap-0.5 ps-5.5 pt-0.5",
            className,
          )}
          {...props}
        >
          {children}
        </ul>
      </CollapsibleContent>
      <PopoverPrimitive.Portal container={container}>
        <PopoverPrimitive.Positioner
          side="inline-end"
          align="start"
          sideOffset={ICON_TOOLTIP_OFFSET}
          alignOffset={-4}
          collisionPadding={16}
          className="isolate z-50"
        >
          <PopoverPrimitive.Popup
            data-slot="sidebar-submenu-popup"
            className={cn(
              "flex max-h-(--available-height) w-max max-w-[min(16rem,var(--available-width))] min-w-44 origin-(--transform-origin) flex-col overflow-hidden rounded-lg border border-transparent bg-popover text-body text-popover-foreground shadow-popover dark:scheme-dark",
              "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
              "transition-[opacity,scale] duration-base",
              "data-starting-style:opacity-0 data-ending-style:opacity-0 data-ending-style:duration-fast",
              "motion-safe:data-starting-style:scale-[0.97] motion-safe:data-ending-style:scale-[0.97]",
            )}
          >
            <ScrollArea
              focusable={false}
              className="rounded-none"
              viewportClassName="overscroll-contain scroll-py-1 [&>[data-slot=scroll-area-content]]:min-w-0!"
            >
              <div className="p-1">
                <PopoverPrimitive.Title
                  render={<div />}
                  title={typeof label === "string" ? label : undefined}
                  className="truncate px-2 pt-2 pb-1 text-caption font-medium text-muted-foreground"
                >
                  {label}
                </PopoverPrimitive.Title>
                <SidebarSubmenuPopupContext.Provider value>
                  <ul
                    data-slot="sidebar-submenu-content"
                    className={cn(
                      "flex w-full min-w-0 flex-col gap-0.5",
                      className,
                    )}
                    {...props}
                  >
                    {children}
                  </ul>
                </SidebarSubmenuPopupContext.Provider>
              </div>
            </ScrollArea>
          </PopoverPrimitive.Popup>
        </PopoverPrimitive.Positioner>
      </PopoverPrimitive.Portal>
    </>
  );
}

function SidebarSubmenuItem({
  className,
  ...props
}: React.ComponentProps<"li">) {
  return (
    <li
      data-slot="sidebar-submenu-item"
      className={cn("relative", className)}
      {...props}
    />
  );
}

type SidebarSubmenuButtonProps = DistributiveOmit<
  SidebarMenuButtonProps,
  "tooltip"
>;

function SidebarSubmenuButton({
  className,
  ...props
}: SidebarSubmenuButtonProps) {
  const submenu = React.useContext(SidebarSubmenuContext);
  const inPopup = React.useContext(SidebarSubmenuPopupContext);
  const {
    onClickCapture,
  }: {
    onClickCapture?: React.MouseEventHandler<HTMLElement> | undefined;
  } = props;
  return (
    <SidebarMenuButton
      data-slot="sidebar-submenu-button"
      className={cn(
        "focus-visible:-outline-offset-2",
        inPopup &&
          "h-auto min-h-7.5 py-1 text-start [&>span]:whitespace-normal hover:not-data-disabled:bg-accent hover:not-data-disabled:text-popover-foreground data-active:bg-accent hover:data-active:not-data-disabled:bg-accent dark:data-active:bg-accent dark:data-active:shadow-none dark:hover:data-active:not-data-disabled:bg-accent",
        className,
      )}
      {...props}
      onClickCapture={(event: React.MouseEvent<HTMLElement>) => {
        onClickCapture?.(event);
        if (inPopup) submenu?.setPopoverOpen(false);
      }}
    />
  );
}

type SidebarMenuRootProps = Omit<
  React.ComponentProps<typeof DropdownMenu>,
  "children"
>;

const menuTriggerClass =
  "h-10 gap-2.5 px-1.5 text-sidebar-foreground data-popup-open:bg-sidebar-accent group-data-[collapsible=icon]/sidebar:px-1";
const hiddenInIconMode =
  "transition-[opacity] group-data-[collapsible=icon]/sidebar:opacity-0 motion-safe:group-data-[state=expanded]/sidebar:delay-(--transition-duration-fast) group-data-snapping/sidebar-wrapper:transition-none group-data-snapping/sidebar-wrapper:delay-0";

function useMenuPlacement(side: "bottom" | "top") {
  const iconsOnly = useIconsOnly();
  return iconsOnly
    ? ({
        side: "inline-end",
        align: side === "bottom" ? "start" : "end",
        sideOffset: ICON_TOOLTIP_OFFSET,
      } as const)
    : ({ side, align: "start" } as const);
}

function MenuText({
  title,
  description,
}: {
  title: string;
  description?: string | undefined;
}) {
  return (
    <span className="flex min-w-0 flex-1 flex-col text-start">
      <span title={title} className="truncate font-medium">
        {title}
      </span>
      {description ? (
        <span
          title={description}
          className="truncate text-caption text-muted-foreground"
        >
          {description}
        </span>
      ) : null}
    </span>
  );
}

type SidebarWorkspace = {
  id: string;
  name: string;
  /** A second line under the name, such as the plan. */
  description?: string;
  /** Replaces the name's first letter in the workspace's mark, such as an `<img>` of its logo. */
  logo?: React.ReactNode;
};

function WorkspaceMark({
  workspace,
  className,
}: {
  workspace: SidebarWorkspace;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-6 shrink-0 items-center justify-center overflow-hidden rounded-md bg-sidebar-primary text-caption font-medium text-sidebar-primary-foreground [&>img]:size-full [&>img]:object-cover",
        className,
      )}
    >
      {workspace.logo ?? workspace.name.trim().charAt(0).toUpperCase()}
    </span>
  );
}

type SidebarWorkspaceSwitcherProps = SidebarMenuRootProps & {
  /** The workspaces in the menu. With none, the switcher renders nothing. */
  workspaces: SidebarWorkspace[];
  /** The `id` of the current workspace. Use with `onValueChange`. */
  value?: string | undefined;
  /** The workspace shown at first, when the switcher keeps its own state. Defaults to the first one. */
  defaultValue?: string | undefined;
  onValueChange?: ((id: string) => void) | undefined;
  /** The heading over the workspaces in the menu. */
  label?: string;
  /** More menu items after the workspaces, below a line: `DropdownMenuItem`s such as "Add workspace". */
  children?: React.ReactNode;
  /** Classes for the trigger. */
  className?: string;
};

function SidebarWorkspaceSwitcher({
  workspaces,
  value,
  defaultValue,
  onValueChange,
  label = "Workspaces",
  children,
  className,
  ...props
}: SidebarWorkspaceSwitcherProps) {
  const [selected, setSelected] = useControllable({
    value,
    defaultValue: defaultValue ?? workspaces[0]?.id ?? "",
    onChange: onValueChange,
  });
  const placement = useMenuPlacement("bottom");
  const current =
    workspaces.find((workspace) => workspace.id === selected) ?? workspaces[0];
  if (!current) return null;
  return (
    <DropdownMenu {...props}>
      <DropdownMenuTrigger
        render={
          <SidebarMenuButton
            data-slot="sidebar-workspace-switcher"
            tooltip={current.name}
            className={cn(menuTriggerClass, className)}
          />
        }
        aria-label={`${current.name}, switch workspace`}
      >
        <WorkspaceMark workspace={current} />
        <MenuText title={current.name} description={current.description} />
        <ChevronsUpDown
          aria-hidden
          className={cn("ms-auto", hiddenInIconMode)}
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        {...placement}
        className="min-w-(--anchor-width) sm:min-w-56"
      >
        <DropdownMenuRadioGroup
          value={current.id}
          onValueChange={(id: string) => setSelected(id)}
        >
          <DropdownMenuLabel>{label}</DropdownMenuLabel>
          {workspaces.map((workspace) => (
            <DropdownMenuRadioItem key={workspace.id} value={workspace.id}>
              <WorkspaceMark workspace={workspace} className="size-5" />
              <span title={workspace.name} className="min-w-0 truncate">
                {workspace.name}
              </span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        {children ? (
          <>
            <DropdownMenuSeparator />
            {children}
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

type SidebarUser = {
  name: string;
  email?: string;
  /** The address of the user's photo. Without it, or while it loads, the avatar shows `initials`. */
  avatar?: string;
  /** Defaults to the first letter of the name. */
  initials?: string;
};

function UserDetails({ user }: { user: SidebarUser }) {
  return (
    <>
      <Avatar size="sm" aria-hidden>
        {user.avatar ? <AvatarImage src={user.avatar} alt="" /> : null}
        <AvatarFallback>
          {user.initials ?? user.name.trim().charAt(0)}
        </AvatarFallback>
      </Avatar>
      <MenuText title={user.name} description={user.email} />
    </>
  );
}

type SidebarUserMenuProps = SidebarMenuRootProps & {
  /** The signed-in user. */
  user: SidebarUser;
  /** The menu's items, `DropdownMenuItem`s such as Profile and Log out. Without them the user shows as plain text. */
  children?: React.ReactNode;
  /** Classes for the trigger. */
  className?: string;
};

function SidebarUserMenu({
  user,
  children,
  className,
  ...props
}: SidebarUserMenuProps) {
  const placement = useMenuPlacement("top");
  if (!children) {
    return (
      <div
        data-slot="sidebar-user"
        className={cn(
          "flex h-10 min-w-0 items-center gap-2.5 overflow-hidden px-1.5 text-body text-sidebar-foreground group-data-[collapsible=icon]/sidebar:px-1",
          "[&>span:last-child]:transition-[opacity] group-data-[collapsible=icon]/sidebar:[&>span:last-child]:opacity-0 motion-safe:group-data-[state=expanded]/sidebar:[&>span:last-child]:delay-(--transition-duration-fast)",
          "group-data-snapping/sidebar-wrapper:[&>span:last-child]:transition-none group-data-snapping/sidebar-wrapper:[&>span:last-child]:delay-0",
          className,
        )}
      >
        <UserDetails user={user} />
      </div>
    );
  }
  return (
    <DropdownMenu {...props}>
      <DropdownMenuTrigger
        render={
          <SidebarMenuButton
            data-slot="sidebar-user-menu"
            tooltip={user.name}
            className={cn(menuTriggerClass, className)}
          />
        }
        aria-label={`${user.name}, user menu`}
      >
        <UserDetails user={user} />
        <ChevronsUpDown
          aria-hidden
          className={cn("ms-auto", hiddenInIconMode)}
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        {...placement}
        className="min-w-(--anchor-width) sm:min-w-56"
      >
        <DropdownMenuGroup>
          <DropdownMenuLabel className="flex flex-col gap-0.5">
            <span
              title={user.name}
              className="truncate text-body font-medium text-foreground"
            >
              {user.name}
            </span>
            {user.email ? (
              <span title={user.email} className="truncate font-normal">
                {user.email}
              </span>
            ) : null}
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarResizeHandle,
  SidebarSeparator,
  SidebarSubmenu,
  SidebarSubmenuButton,
  SidebarSubmenuContent,
  SidebarSubmenuItem,
  SidebarSubmenuTrigger,
  SidebarTrigger,
  SidebarUserMenu,
  SidebarWorkspaceSwitcher,
  useSidebar,
  type SidebarCollapsible,
  type SidebarMenuButtonProps,
  type SidebarProps,
  type SidebarProviderProps,
  type SidebarSubmenuButtonProps,
  type SidebarSubmenuContentProps,
  type SidebarSubmenuProps,
  type SidebarSubmenuTriggerProps,
  type SidebarTriggerProps,
  type SidebarUser,
  type SidebarUserMenuProps,
  type SidebarWorkspace,
  type SidebarWorkspaceSwitcherProps,
};
