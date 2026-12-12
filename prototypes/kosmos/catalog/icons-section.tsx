// Every icon the desktop app (src/renderer) and the dashboard (whisper_web) draw, with where each
// is used. The desktop imports no icon library: each icon is an inline SVG, most of them a copied
// lucide or feather path, some drawn for Whisper. The dashboard uses lucide-react 0.294 plus one
// SVG of its own (BrandMark). Icons that both apps use are marked; where the same kind of action
// has a different icon in each app, the tile says so.
import {
  Activity,
  BookOpen,
  Calendar,
  ChevronRight,
  ChevronsUpDown,
  ChevronUp,
  CircleAlert,
  CircleCheck,
  CircleHelp,
  ExternalLink,
  Info,
  LoaderCircle,
  LogOut,
  PanelLeft,
  ShieldCheck,
  SlidersHorizontal,
  Timer,
  TriangleAlert,
  User,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { Badge } from "@proto/ui/badge";
import { SegmentedControl, SegmentedControlItem } from "@proto/ui/segmented-control";
import type { Section } from "./sections";
import {
  BackslashIcon,
  BrainIcon,
  BrandMark,
  CheckIcon,
  CheckSquareIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  CloseIcon,
  CopyIcon,
  EyeIcon,
  GlobeIcon,
  GrantedIcon,
  LockIcon,
  LogoMedallion,
  MicrophoneIcon,
  MoveIcon,
  OnboardingCloseIcon,
  PauseIcon,
  PlayIcon,
  ResetLoginIcon,
  ScreenIcon,
  SettingsDotsIcon,
  SoundBarsIcon,
  SparklesIcon,
  StealthIcon,
  StopSquareIcon,
  WebCheck,
  WebChevronDown,
  WebCopy,
  WebLoader,
  WebMessageSquare,
  WebMic,
  WebRefreshCw,
  WebSearch,
  WebSettings,
  WebSparkles,
  WebX,
} from "./whisper-icons";

type Kind = "custom" | "lucide" | "feather" | "heroicons";
/** `same`: both apps draw this icon alike. `differs`: the same kind of action has another icon in the other app. */
type Pair = { kind: "same" | "differs"; other: string };
type IconEntry = { name: string; icon: ReactNode; where: string; file: string; kind: Kind; pair?: Pair; note?: string };

const desktopIcons: IconEntry[] = [
  { name: "Sparkles", icon: <SparklesIcon />, where: "Ask header, \"AI Response\"", file: "ask/ask-icons.tsx", kind: "lucide", pair: { kind: "differs", other: "Sparkles (four rays)" } },
  { name: "Brain", icon: <BrainIcon />, where: "Ask header, \"Thinking…\"", file: "ask/ask-icons.tsx", kind: "lucide" },
  { name: "Globe", icon: <GlobeIcon />, where: "Ask web search and Sources", file: "ask/ask-thread.tsx", kind: "lucide" },
  { name: "Copy", icon: <CopyIcon />, where: "Copy the conversation, Listen Copy, Copy message", file: "ask/ask-icons.tsx", kind: "feather", pair: { kind: "differs", other: "Copy (lucide)" } },
  { name: "Check", icon: <CheckIcon />, where: "Copied state, everywhere", file: "ask/ask-icons.tsx", kind: "lucide", pair: { kind: "same", other: "Check" } },
  { name: "Close", icon: <CloseIcon />, where: "Ask Close", file: "ask/ask-icons.tsx", kind: "lucide", pair: { kind: "same", other: "X" } },
  { name: "Lock", icon: <LockIcon />, where: "AI picker: locked model and chip", file: "shared/ai-picker.tsx", kind: "lucide" },
  { name: "Chevron down", icon: <ChevronDownIcon />, where: "AI picker chip, Listen window toggle", file: "shared/ai-picker.tsx", kind: "lucide", pair: { kind: "same", other: "ChevronDown" } },
  { name: "Chevron up", icon: <ChevronUpIcon />, where: "Header, \"Hide listen window\"", file: "header/control-bar.tsx", kind: "lucide" },
  { name: "Sound bars", icon: <SoundBarsIcon animated />, where: "Header Listen button, moving while it listens", file: "header/control-bar.tsx", kind: "custom" },
  { name: "Stop", icon: <StopSquareIcon />, where: "Header, Stop", file: "header/control-bar.tsx", kind: "custom" },
  { name: "Pause", icon: <PauseIcon />, where: "Header, in session", file: "header/control-bar.tsx", kind: "lucide" },
  { name: "Play", icon: <PlayIcon />, where: "Header, paused", file: "header/control-bar.tsx", kind: "lucide" },
  { name: "Settings (dots)", icon: <SettingsDotsIcon />, where: "Header, Settings", file: "header/control-bar.tsx", kind: "custom", pair: { kind: "differs", other: "Settings (gear)" } },
  { name: "Backslash", icon: <BackslashIcon />, where: "Header key cap, ⌘ \\", file: "header/control-bar.tsx", kind: "custom" },
  { name: "Move", icon: <MoveIcon />, where: "Header, \"Move the header\"", file: "header/control-bar.tsx", kind: "lucide" },
  { name: "Reset login", icon: <ResetLoginIcon />, where: "Sign-in bar, \"Reset login\"", file: "header/sign-in-bar.tsx", kind: "lucide", pair: { kind: "differs", other: "RefreshCw, \"Check again\"" } },
  { name: "Logo", icon: <LogoMedallion className="size-8 text-small" />, where: "First run, the \"W\" medallion", file: "header/onboarding.tsx", kind: "custom", pair: { kind: "differs", other: "BrandMark" } },
  { name: "Microphone", icon: <MicrophoneIcon />, where: "First run, Microphone row", file: "header/onboarding.tsx", kind: "lucide", pair: { kind: "same", other: "Mic" } },
  { name: "Screen", icon: <ScreenIcon />, where: "First run, Screen Recording row", file: "header/onboarding.tsx", kind: "lucide" },
  { name: "Granted", icon: <GrantedIcon className="text-success" />, where: "First run, a granted permission", file: "header/onboarding.tsx", kind: "heroicons" },
  { name: "Close application", icon: <OnboardingCloseIcon />, where: "First run, the × that quits", file: "header/onboarding.tsx", kind: "custom" },
  { name: "Eye", icon: <EyeIcon />, where: "Listen, \"Show Transcript\"", file: "listen/listen.tsx", kind: "feather" },
  { name: "Check square", icon: <CheckSquareIcon />, where: "Listen, \"Show Insights\"", file: "listen/listen.tsx", kind: "feather" },
  { name: "Stealth", icon: <StealthIcon />, where: "Settings, content protection row", file: "settings/settings.tsx", kind: "custom" },
];

// lucide-react 0.294 in whisper_web. The shared and differing ones use 0.294's exact paths; the
// others are drawn with the catalog's lucide 1.x, whose glyphs can differ a little.
const dashboardIcons: IconEntry[] = [
  { name: "BrandMark", icon: <BrandMark />, where: "Sidebar logo, app icon", file: "components/layout/brand-mark.tsx", kind: "custom", pair: { kind: "differs", other: "\"W\" medallion" } },
  { name: "Sparkles", icon: <WebSparkles />, where: "\"Whisper\" label, \"AI Response\"", file: "message-bubble, qa-list", kind: "lucide", pair: { kind: "differs", other: "Sparkles (newer lucide)" } },
  { name: "Copy", icon: <WebCopy />, where: "\"Copy message\"", file: "activity copy-button", kind: "lucide", pair: { kind: "differs", other: "Copy (feather)" } },
  { name: "Check", icon: <WebCheck />, where: "Copied, select", file: "copy-button, select", kind: "lucide", pair: { kind: "same", other: "Check" } },
  { name: "X", icon: <WebX />, where: "Dialog, drawer, toast, search", file: "ui/dialog, drawer, sonner", kind: "lucide", pair: { kind: "same", other: "Close" } },
  { name: "Mic", icon: <WebMic />, where: "Session kind \"Meeting\"", file: "session-display.ts", kind: "lucide", pair: { kind: "same", other: "Microphone" } },
  { name: "Settings", icon: <WebSettings />, where: "\"Settings menu\"", file: "sidebar", kind: "lucide", pair: { kind: "differs", other: "Settings (dots)" } },
  { name: "RefreshCw", icon: <WebRefreshCw />, where: "Login, \"Check again\"", file: "login", kind: "lucide", pair: { kind: "differs", other: "Reset login (refresh-ccw)" } },
  { name: "ChevronDown", icon: <WebChevronDown />, where: "Sidebar nav, Show Presets, select", file: "sidebar, personalize, select", kind: "lucide", pair: { kind: "same", other: "Chevron down" } },
  { name: "Loader2", icon: <WebLoader />, where: "Session list loading", file: "session list", kind: "lucide", note: "The desktop spins a CSS ring instead." },
  { name: "MessageSquare", icon: <WebMessageSquare />, where: "Session kind \"Question\", search results", file: "session-display.ts", kind: "lucide" },
  { name: "Search", icon: <WebSearch />, where: "Sidebar \"Search\", search popup", file: "sidebar, search", kind: "lucide" },
  { name: "Activity", icon: <Activity />, where: "Sidebar \"My Activity\"", file: "sidebar", kind: "lucide" },
  { name: "BookOpen", icon: <BookOpen />, where: "Sidebar \"Personalize\"", file: "sidebar", kind: "lucide" },
  { name: "PanelLeft", icon: <PanelLeft />, where: "Sidebar toggle", file: "ui/sidebar", kind: "lucide" },
  { name: "User", icon: <User />, where: "Settings tab \"Personal Profile\"", file: "settings", kind: "lucide" },
  { name: "ShieldCheck", icon: <ShieldCheck />, where: "Settings tab \"Data & Privacy\"", file: "settings", kind: "lucide" },
  { name: "SlidersHorizontal", icon: <SlidersHorizontal />, where: "Speaker filter", file: "activity", kind: "lucide" },
  { name: "Calendar", icon: <Calendar />, where: "Session header, date", file: "session header", kind: "lucide" },
  { name: "Timer", icon: <Timer />, where: "Session header, length", file: "session header", kind: "lucide" },
  { name: "HelpCircle", icon: <CircleHelp />, where: "Search results", file: "search", kind: "lucide" },
  { name: "ChevronRight", icon: <ChevronRight />, where: "Timeline card", file: "activity", kind: "lucide" },
  { name: "LogOut (flipped)", icon: <LogOut className="-scale-x-100" />, where: "Menu \"Login\"", file: "sidebar", kind: "lucide" },
  { name: "ExternalLink", icon: <ExternalLink />, where: "Privacy policy link", file: "settings", kind: "lucide" },
  { name: "Toast icons", icon: <span className="flex gap-1"><CircleCheck /><Info /><TriangleAlert /><CircleAlert /><LoaderCircle /></span>, where: "Success, info, warning, error, loading toasts", file: "ui/sonner", kind: "lucide" },
  { name: "Select icons", icon: <span className="flex gap-1"><ChevronsUpDown /><ChevronUp /></span>, where: "Select trigger and scroll", file: "ui/select", kind: "lucide" },
];

const kindLabel: Record<Kind, string> = {
  custom: "Custom",
  lucide: "lucide path",
  feather: "feather path",
  heroicons: "heroicons path",
};

type Filter = "all" | "both" | "differs" | "custom";

function IconGrid({ icons, app }: { icons: IconEntry[]; app: "desktop" | "dashboard" }) {
  const [filter, setFilter] = useState<Filter>("all");
  const shown = icons.filter(
    (i) => filter === "all" || (filter === "both" && i.pair?.kind === "same") || (filter === "differs" && i.pair?.kind === "differs") || (filter === "custom" && i.kind === "custom"),
  );
  const custom = icons.filter((i) => i.kind === "custom").length;
  return (
    <div className="flex flex-col gap-3">
      <p className="text-caption text-muted-foreground">
        {app === "desktop"
          ? `${icons.length} icons, all inline SVG (no icon library). ${custom} drawn for Whisper, the rest copied lucide, feather or heroicons paths.`
          : `${icons.length} entries: lucide-react 0.294, plus ${custom} SVG of its own.`}
      </p>
      <SegmentedControl aria-label={`Filter ${app} icons`} value={filter} onValueChange={(value) => setFilter(value as Filter)} size="sm">
        <SegmentedControlItem value="all">All</SegmentedControlItem>
        <SegmentedControlItem value="both">Both apps</SegmentedControlItem>
        <SegmentedControlItem value="differs">Differs</SegmentedControlItem>
        <SegmentedControlItem value="custom">Custom</SegmentedControlItem>
      </SegmentedControl>
      <ul aria-label={`${app} icons`} className="grid grid-cols-1 gap-1.5">
        {shown.map((i) => (
          <li key={i.name} className="flex min-w-0 items-start gap-3 rounded-lg bg-secondary px-2.5 py-2 shadow-control">
            <span className="flex h-8 min-w-8 shrink-0 items-center justify-center text-foreground [&_svg]:size-4">{i.icon}</span>
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="flex flex-wrap items-center gap-1.5">
                <span className="text-small font-medium">{i.name}</span>
                <Badge variant={i.kind === "custom" ? "violet" : "gray"}>{kindLabel[i.kind]}</Badge>
                {i.pair ? (
                  <Badge variant={i.pair.kind === "same" ? "green" : "amber"}>
                    {i.pair.kind === "same" ? "Both apps" : `Differs: ${app === "desktop" ? "dashboard" : "desktop"} uses ${i.pair.other}`}
                  </Badge>
                ) : null}
              </span>
              <span className="text-caption text-muted-foreground">{i.where}</span>
              <span className="font-mono text-[11px] text-muted-foreground">{i.file}</span>
              {i.note ? <span className="text-caption text-muted-foreground">{i.note}</span> : null}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export const iconSections: Section[] = [
  {
    id: "icons",
    title: "Icons",
    group: "Whisper's icons",
    groupNote: "The icons Whisper draws today, in both apps. Kosmos parts take these in place of lucide wherever the app has its own.",
    note: "Mirrors every inline SVG in src/renderer (desktop) and every lucide-react import plus brand-mark.tsx in whisper_web (dashboard).",
    desktop: () => <IconGrid icons={desktopIcons} app="desktop" />,
    dashboard: () => <IconGrid icons={dashboardIcons} app="dashboard" />,
  },
];
