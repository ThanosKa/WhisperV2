// One entry per Kosmos component the migration uses, with what each app does with it.
// A column left out is a component that app does not use. Copy comes from the real apps
// (WhisperV2 renderer, the dashboard prototype, WhisperAPP en.json) or the scene's fake call.
import {
  Activity,
  ArrowUp,
  BookOpen,
  Check,
  ChevronDown,
  Clock,
  Copy,
  Ellipsis,
  ExternalLink,
  FileText,
  Languages,
  LoaderCircle,
  MessageSquare,
  Mic,
  Monitor,
  Pencil,
  Plus,
  ScrollText,
  Search,
  SearchX,
  Settings,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserRound,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { AppSidebar, type AppSidebarNavItem } from "@proto/components/app-sidebar";
import { CommandMenu, type CommandMenuGroup } from "@proto/components/command-menu";
import { SettingsCard, useSettingsForm } from "@proto/components/settings";
import { analysisPresets, askModels, listenModels, transcript } from "@proto/fake/content";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@proto/ui/accordion";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "@proto/ui/alert";
import { Avatar, AvatarFallback } from "@proto/ui/avatar";
import { Badge } from "@proto/ui/badge";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@proto/ui/breadcrumb";
import { Button } from "@proto/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@proto/ui/card";
import { Checkbox } from "@proto/ui/checkbox";
import { CopyField } from "@proto/ui/copy-field";
import {
  createDataTableColumnHelper,
  DataTable,
  DataTableColumnHeader,
  DataTableContent,
  DataTableFooter,
  DataTableToolbar,
  useDataTable,
} from "@proto/ui/data-table";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@proto/ui/dialog";
import {
  Drawer,
  DrawerBody,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@proto/ui/drawer";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@proto/ui/dropdown-menu";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyState, EmptyTitle } from "@proto/ui/empty";
import { Field, FieldDescription, FieldError, FieldLabel } from "@proto/ui/field";
import { Input } from "@proto/ui/input";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@proto/ui/input-group";
import { Kbd, KbdGroup } from "@proto/ui/kbd";
import { Meter, MeterBar, MeterLabel, MeterValue } from "@proto/ui/meter";
import { Panel, PanelAction, PanelContent, PanelDescription, PanelHeader, PanelTitle } from "@proto/ui/panel";
import { Popover, PopoverContent, PopoverDescription, PopoverHeader, PopoverTitle, PopoverTrigger } from "@proto/ui/popover";
import { RadioCard, RadioCardDescription, RadioCardTitle, RadioGroup, RadioGroupItem } from "@proto/ui/radio-group";
import { ScrollArea } from "@proto/ui/scroll-area";
import { SegmentedControl, SegmentedControlItem } from "@proto/ui/segmented-control";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@proto/ui/select";
import { Separator } from "@proto/ui/separator";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@proto/ui/sidebar";
import { Skeleton } from "@proto/ui/skeleton";
import { StatCard, StatCardContent, StatCardDescription, StatCardHeader, StatCardIcon, StatCardLabel, StatCardValue } from "@proto/ui/stat-card";
import { StatusDot } from "@proto/ui/status";
import { Switch } from "@proto/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@proto/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@proto/ui/tabs";
import { Textarea } from "@proto/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@proto/ui/tooltip";
import { TransparencySlider } from "@proto/windows/transparency";
import {
  DashboardAnswer,
  DashboardAskThread,
  DashboardReasoning,
  DashboardToolCall,
  DesktopAnswer,
  DesktopAskThread,
  DesktopComposer,
  DesktopAiPicker,
  DesktopModelSelect,
  DesktopReasoning,
  DesktopShimmer,
  DesktopToolCall,
  NotUsedPlan,
} from "./ask";
import { GlassWindow, useNotify } from "./column";
import { headerSections } from "./desktop-header";
import { listenSections } from "./desktop-listen";
import { windowSections } from "./desktop-windows";
import { iconSections } from "./icons-section";
import { CheckSquareIcon, CloseIcon, CopyIcon, EyeIcon, SettingsDotsIcon, SoundBarsIcon, StealthIcon } from "./whisper-icons";

export type Section = {
  id: string;
  title: string;
  note?: string;
  /** Gives the dashboard column twice the width, for blocks laid out like a page. */
  wide?: boolean;
  /** Starts a group of sections, with a heading in the page and the index. */
  group?: string;
  /** One line under the group heading. */
  groupNote?: string;
  /** For the agent components: whether it fits Whisper's Ask, and one line why. */
  verdict?: { fits: boolean; why: string };
  /** The desktop render draws its own glass windows. */
  desktopBare?: boolean;
  desktop?: () => ReactNode;
  dashboard?: () => ReactNode;
  site?: () => ReactNode;
};

// ---------- shared copy ----------

const sessions = [
  { id: "s1", title: "Northwind pricing call", kind: "meeting", started: "Today, 14:32", minutes: 38 },
  { id: "s2", title: "Weekly product review", kind: "meeting", started: "Today, 10:00", minutes: 52 },
  { id: "s3", title: "What is the volume discount past 50 seats?", kind: "question", started: "Yesterday, 16:10", minutes: 1 },
  { id: "s4", title: "Interview: Sam Carter, frontend", kind: "meeting", started: "Yesterday, 11:30", minutes: 45 },
  { id: "s5", title: "Client kickoff: Fjord Logistics", kind: "meeting", started: "Mon, 09:15", minutes: 61 },
  { id: "s6", title: "Is analytics included in the team tier?", kind: "question", started: "Mon, 08:52", minutes: 1 },
  { id: "s7", title: "Thermodynamics lecture 9", kind: "meeting", started: "Fri, 13:00", minutes: 84 },
] as const;
type Session = (typeof sessions)[number];

const qaPairs = [
  {
    id: "q1",
    question: "What is the volume discount past 50 seats?",
    answer:
      "Past 50 seats the volume price applies, about 18% lower per seat than the team tier. Mention it now: they expect 60 agents by summer.",
  },
  {
    id: "q2",
    question: "Is analytics included in the team tier?",
    answer: "Yes. Analytics is included from the team tier, and call transcripts are kept for 12 months.",
  },
];

const presets = [
  { id: "sales", title: "Sales", summary: "Real-time sales support: objections, customer needs and next steps to advance the deal." },
  { id: "meetings", title: "Meetings", summary: "Capture notes, action items and key decisions, then follow up." },
  { id: "recruiting", title: "Recruiting", summary: "Evaluate candidates, suggest interview questions and judge fit." },
  { id: "customer-support", title: "Customer Support", summary: "Diagnose the problem, suggest solutions and walk through troubleshooting." },
  { id: "school", title: "School", summary: "Step-by-step answers and short explanations of lecture material." },
];

const creditsUsed = 40;

// ---------- helpers ----------

function Row({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={`flex flex-wrap items-center gap-2 ${className ?? ""}`}>{children}</div>;
}

function Caption({ children }: { children: ReactNode }) {
  return <p className="text-caption text-muted-foreground">{children}</p>;
}

/** A button that shows a spinner for a moment, as the site's Processing… buttons do. */
function BusyButton({
  label,
  busyLabel,
  onDone,
  variant = "primary",
  size,
}: {
  label: string;
  busyLabel: string;
  onDone: () => void;
  variant?: "primary" | "secondary";
  size?: "sm" | "md" | "lg";
}) {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant={variant}
      size={size}
      disabled={busy}
      focusableWhenDisabled
      onClick={() => {
        setBusy(true);
        window.setTimeout(() => {
          setBusy(false);
          onDone();
        }, 1200);
      }}
    >
      {busy ? <LoaderCircle aria-hidden className="animate-spin" /> : null}
      {busy ? busyLabel : label}
    </Button>
  );
}

// ---------- 1 Button ----------

function DesktopButtons() {
  const notify = useNotify();
  const [listen, setListen] = useState<"idle" | "listening" | "paused">("idle");
  const [useScreen, setUseScreen] = useState(false);
  return (
    <>
      <GlassWindow pill label="Header">
        <Row className="flex-nowrap gap-1">
          {listen === "idle" ? (
            <Button variant="primary" size="sm" className="rounded-full" onClick={() => setListen("listening")}>
              <SoundBarsIcon aria-hidden />
              Listen
            </Button>
          ) : (
            <>
              <Button
                variant="secondary"
                size="sm"
                className="rounded-full"
                onClick={() => setListen(listen === "paused" ? "listening" : "paused")}
              >
                {listen === "paused" ? "Resume" : "Pause"}
              </Button>
              <Button variant="primary" size="sm" className="rounded-full" onClick={() => setListen("idle")}>
                Done
              </Button>
            </>
          )}
          <Button variant="ghost" size="sm" className="rounded-full">
            Ask <Kbd>⌘</Kbd>
            <Kbd>↵</Kbd>
          </Button>
          <Button variant="ghost" size="sm" className="rounded-full">
            Show / Hide <Kbd>⌘</Kbd>
            <Kbd>\</Kbd>
          </Button>
        </Row>
      </GlassWindow>
      <GlassWindow label="Buttons">
        <div className="flex flex-col gap-3">
          <Row>
            <Button variant="primary" size="sm" className="rounded-full" onClick={() => notify.message("Opening Upgrade to Pro")}>
              Upgrade to Pro
            </Button>
            <Button variant="ghost" size="sm">
              <Plus aria-hidden />
              New chat
            </Button>
          </Row>
          <Row>
            <Button
              variant={useScreen ? "primary" : "secondary"}
              size="md"
              aria-pressed={useScreen}
              onClick={() => setUseScreen(!useScreen)}
            >
              <Monitor aria-hidden />
              Use Screen
            </Button>
            <Button variant="primary" size="md" disabled>
              <ArrowUp aria-hidden />
              Submit
            </Button>
          </Row>
          <Row>
            <Button variant="secondary" size="sm">
              Personalize / Meeting Notes
            </Button>
            <Button variant="destructive" size="sm" onClick={() => notify.message("Quit Whisper", "Prototype only: nothing quit.")}>
              Quit Whisper
            </Button>
          </Row>
          <Caption>Primary, secondary, ghost, destructive, pressed (Use Screen) and disabled (Submit with no question).</Caption>
        </div>
      </GlassWindow>
    </>
  );
}

function DashboardButtons() {
  const notify = useNotify();
  return (
    <div className="flex flex-col gap-3">
      <Row>
        <Button variant="primary">Save</Button>
        <Button variant="secondary">Cancel</Button>
        <Button variant="ghost">
          <Copy aria-hidden data-icon="inline-start" />
          Copy answer
        </Button>
      </Row>
      <Row>
        <Button variant="destructive">
          <Trash2 aria-hidden data-icon="inline-start" />
          Delete
        </Button>
        <Button variant="link"
          nativeButton={false} render={<a href="#privacy" onClick={(event) => event.preventDefault()} />}>
          Privacy Policy
        </Button>
      </Row>
      <Row>
        <Button variant="primary" size="sm">Small</Button>
        <Button variant="primary" size="md">Medium</Button>
        <Button variant="primary" size="lg">Large</Button>
      </Row>
      <Row>
        <Button variant="primary" disabled focusableWhenDisabled>
          <ScrollText aria-hidden data-icon="inline-start" />
          View transcript
        </Button>
        <BusyButton variant="secondary" label="Save" busyLabel="Saving…" onDone={() => notify.success("Display name saved")} />
      </Row>
    </div>
  );
}

function SiteButtons() {
  const notify = useNotify();
  return (
    <div className="flex flex-col gap-3">
      <Row>
        <BusyButton label="Upgrade to Pro" busyLabel="Processing…" onDone={() => notify.message("Opening checkout")} />
        <Button variant="secondary">Manage billing</Button>
      </Row>
      <Row>
        <BusyButton variant="secondary" label="Buy Credits" busyLabel="Processing…" onDone={() => notify.message("Opening checkout")} />
        <Button variant="ghost">Sign out</Button>
      </Row>
      <Row>
        <Button variant="primary" disabled>
          Upgrade to Pro
        </Button>
        <Button variant="link"
          nativeButton={false} render={<a href="#billing" onClick={(event) => event.preventDefault()} />}>
          Manage billing
        </Button>
      </Row>
    </div>
  );
}

// ---------- 2 Icon button + tooltip ----------

function TipButton({ label, children, onClick, disabled }: { label: string; children: ReactNode; onClick?: () => void; disabled?: boolean }) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={<Button variant="ghost" size="icon-sm" aria-label={label} onClick={onClick} disabled={disabled} focusableWhenDisabled />}
      >
        {children}
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

function DesktopIconButtons() {
  const notify = useNotify();
  return (
    <div className="flex flex-col gap-3">
      <Row className="gap-1">
        <TipButton label="Copy answer" onClick={() => notify.message("Answer copied")}>
          <CopyIcon aria-hidden />
        </TipButton>
        <TipButton label="Close" onClick={() => notify.message("Ask closed")}>
          <CloseIcon aria-hidden />
        </TipButton>
        <TipButton label="Settings">
          <SettingsDotsIcon aria-hidden />
        </TipButton>
        <TipButton label="Copy answer" disabled>
          <CopyIcon aria-hidden />
        </TipButton>
      </Row>
      <Caption>Hover or focus for the tooltip. The last one is disabled: no answer yet.</Caption>
    </div>
  );
}

function DashboardIconButtons() {
  const notify = useNotify();
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex flex-col gap-3">
      <Row className="gap-1">
        <TipButton
          label={copied ? "Copied" : "Copy answer"}
          onClick={() => {
            setCopied(true);
            notify.message("Answer copied");
            window.setTimeout(() => setCopied(false), 1500);
          }}
        >
          {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
        </TipButton>
        <TipButton label="Actions for Northwind pricing call">
          <Ellipsis aria-hidden />
        </TipButton>
        <Tooltip>
          <TooltipTrigger render={<Button variant="primary" size="sm" disabled focusableWhenDisabled />}>
            <ScrollText aria-hidden data-icon="inline-start" />
            View transcript
          </TooltipTrigger>
          <TooltipContent>Nothing was said yet.</TooltipContent>
        </Tooltip>
      </Row>
      <Caption>A disabled button keeps its tooltip, which says why.</Caption>
    </div>
  );
}

// ---------- 3 Kbd ----------

const desktopShortcuts = [
  ["Show / Hide", ["⌘", "\\"]],
  ["Ask Anything", ["⌘", "↵"]],
  ["Scroll answer", ["⌘", "↑ / ↓"]],
  ["Move window", ["⌘", "← / →"]],
] as const;

function DesktopKbd() {
  return (
    <dl className="flex flex-col gap-2 text-small">
      {desktopShortcuts.map(([label, keys]) => (
        <div key={label} className="flex items-center justify-between">
          <dt className="text-muted-foreground">{label}</dt>
          <dd>
            <KbdGroup>
              {keys.map((key) => (
                <Kbd key={key}>{key}</Kbd>
              ))}
            </KbdGroup>
          </dd>
        </div>
      ))}
    </dl>
  );
}

function DashboardKbd() {
  return (
    <div className="flex flex-col gap-3">
      <Row>
        <span className="text-small text-muted-foreground">Search</span>
        <KbdGroup>
          <Kbd>⌘</Kbd>
          <Kbd>K</Kbd>
        </KbdGroup>
      </Row>
      <Row>
        <span className="text-small text-muted-foreground">Close a dialog</span>
        <Kbd>Esc</Kbd>
      </Row>
    </div>
  );
}

// ---------- 4 Badge ----------

function DesktopBadges() {
  return (
    <div className="flex flex-col gap-3">
      <Badge variant="secondary" className="max-w-[260px]" title="What should I say next?">
        <span className="truncate">What should I say next?</span>
      </Badge>
      <Row>
        <Badge variant="success">Listening</Badge>
        <Badge variant="warning">Paused</Badge>
        <Badge variant="blue">Pro</Badge>
      </Row>
    </div>
  );
}

function DashboardBadges() {
  return (
    <div className="flex flex-col gap-3">
      <Row>
        <Badge variant="blue">Meeting</Badge>
        <Badge variant="violet">Question</Badge>
        <Badge variant="blue">Pro</Badge>
      </Row>
      <Row>
        <Badge variant="green">Active</Badge>
        <Badge variant="gray">Customized</Badge>
        <Badge variant="success">Summary ready</Badge>
      </Row>
    </div>
  );
}

function SiteBadges() {
  return (
    <Row>
      <Badge variant="amber">Pro</Badge>
      <Badge variant="warning">Cancels on 31 Dec 2026</Badge>
      <Badge variant="secondary">Free</Badge>
    </Row>
  );
}

// ---------- 5 Input ----------

function DesktopInput() {
  const notify = useNotify();
  const [draft, setDraft] = useState("");
  const [model, setModel] = useState("sonnet");
  return (
    <div className="flex flex-col gap-3">
      <InputGroup className="h-9">
        <InputGroupInput
          aria-label="Ask anything"
          placeholder="Ask anything"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && draft.trim()) {
              notify.message("Question sent", draft.trim());
              setDraft("");
            }
          }}
        />
        <InputGroupAddon align="inline-end">
          <Select items={askModels} value={model} onValueChange={(value) => value && setModel(value)}>
            <SelectTrigger aria-label="AI model" className="h-6.5 bg-transparent ps-2 pe-1.5 text-small shadow-none">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {askModels.map((m) => (
                <SelectItem key={m.value} value={m.value}>
                  {m.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </InputGroupAddon>
      </InputGroup>
      <Caption>Type and press Enter. The model picker sits in the field.</Caption>
    </div>
  );
}

function DashboardInput() {
  return (
    <div className="flex flex-col gap-3">
      <InputGroup>
        <InputGroupAddon align="inline-start">
          <Search aria-hidden />
        </InputGroupAddon>
        <InputGroupInput aria-label="Search meetings" type="search" placeholder="Search titles…" />
      </InputGroup>
      <Input aria-label="Display name" defaultValue="Maya Lindqvist" />
      <Input aria-label="Primary email" value="maya.lindqvist@northwind.example" disabled />
    </div>
  );
}

// ---------- 6 Textarea ----------

const INSTRUCTIONS_LIMIT = 2000;

function DashboardTextarea() {
  const [text, setText] = useState("Keep answers under three sentences.");
  const over = text.length > INSTRUCTIONS_LIMIT;
  return (
    <Field invalid={over}>
      <FieldLabel>Instructions for Sales</FieldLabel>
      <Textarea
        rows={4}
        placeholder="Add your custom instructions here..."
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      <FieldDescription>Customize your instructions. Whisper adds them after the role.</FieldDescription>
      <Meter value={Math.min(text.length, INSTRUCTIONS_LIMIT)} max={INSTRUCTIONS_LIMIT} tone="auto" className="mt-2">
        <MeterLabel>Length</MeterLabel>
        <MeterValue>{() => `${text.length}/${INSTRUCTIONS_LIMIT}`}</MeterValue>
        <MeterBar />
      </Meter>
    </Field>
  );
}

// ---------- 8 Select ----------

function DesktopSelect() {
  const [listenModel, setListenModel] = useState("haiku");
  const [preset, setPreset] = useState("sales");
  const presetItems = analysisPresets.map((p) => ({ value: p.id, label: p.label }));
  return (
    <div className="flex flex-col gap-3">
      <label className="flex flex-col gap-1.5">
        <span className="px-0.5 text-caption font-medium text-muted-foreground">Listen model</span>
        <Select items={listenModels} value={listenModel} onValueChange={(value) => value && setListenModel(value)}>
          <SelectTrigger className="h-7.5 w-full text-small">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {listenModels.map((m) => (
              <SelectItem key={m.value} value={m.value}>
                {m.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="px-0.5 text-caption font-medium text-muted-foreground">Insights preset</span>
        <Select items={presetItems} value={preset} onValueChange={(value) => value && setPreset(value)}>
          <SelectTrigger className="h-7.5 w-full text-small">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {presetItems.map((p) => (
              <SelectItem key={p.value} value={p.value}>
                {p.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </label>
    </div>
  );
}

const speakers = [
  { value: "all", label: "All speakers" },
  { value: "Maya Chen", label: "Maya Chen" },
  { value: "Daniel Ortiz", label: "Daniel Ortiz" },
  { value: "You", label: "You" },
];

function DashboardSelect() {
  const [speaker, setSpeaker] = useState("all");
  return (
    <div className="flex flex-col gap-3">
      <Select items={speakers} value={speaker} onValueChange={(value) => setSpeaker(value ?? "all")}>
        <SelectTrigger aria-label="Speaker" className="h-7.5 min-w-40">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {speakers.map((s) => (
            <SelectItem key={s.value} value={s.value}>
              {s.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select items={speakers} defaultValue="all" disabled>
        <SelectTrigger aria-label="Speaker (no transcript yet)" className="h-7.5 min-w-40">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {speakers.map((s) => (
            <SelectItem key={s.value} value={s.value}>
              {s.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

// ---------- 10 Dropdown menu ----------

function DashboardDropdown() {
  const notify = useNotify();
  return (
    <Row>
      <span className="text-small">Northwind pricing call</span>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={<Button variant="item" size="icon-sm" aria-label="Actions for Northwind pricing call" className="text-muted-foreground" />}
        >
          <Ellipsis aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={() => notify.message("Opening Northwind pricing call")}>
            <ExternalLink />
            Open
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => notify.message("Renamed")}>
            <Pencil />
            Rename
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onClick={() => notify.message("Session deleted")}>
            <Trash2 />
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </Row>
  );
}

function SiteDropdown() {
  const [language, setLanguage] = useState("en");
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" size="sm" />}>
        <Languages aria-hidden data-icon="inline-start" />
        {language === "en" ? "English" : "Ελληνικά"}
        <ChevronDown aria-hidden data-icon="inline-end" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuRadioGroup value={language} onValueChange={setLanguage}>
          <DropdownMenuRadioItem value="en" closeOnClick>English</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="el" closeOnClick>Ελληνικά</DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// ---------- 11 Popover ----------

function CreditsMeter({ used, caption = true }: { used: number; caption?: boolean }) {
  return (
    <Meter value={used} tone="auto" className="gap-y-1.5">
      <MeterLabel className="text-caption font-medium text-muted-foreground">Credits</MeterLabel>
      <MeterValue className="text-small font-medium text-foreground">{(_, value) => `${value}% used this month`}</MeterValue>
      <MeterBar />
      {caption ? <span className="col-span-full text-caption text-muted-foreground">Renews 1 Jan</span> : null}
    </Meter>
  );
}

function DesktopPopover() {
  const notify = useNotify();
  return (
    <Popover>
      <PopoverTrigger render={<Button variant="secondary" size="sm" className="rounded-full" />}>
        {creditsUsed}% used
      </PopoverTrigger>
      <PopoverContent className="w-64">
        <PopoverHeader>
          <PopoverTitle>Pro plan</PopoverTitle>
          <PopoverDescription>Credits this month.</PopoverDescription>
        </PopoverHeader>
        <div className="mt-3 flex flex-col gap-3">
          <CreditsMeter used={creditsUsed} />
          <Button variant="primary" size="sm" onClick={() => notify.message("Opening Buy Credits")}>
            Buy Credits
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

function DashboardPopover() {
  const [kinds, setKinds] = useState({ meeting: true, question: true });
  const count = Object.values(kinds).filter(Boolean).length;
  return (
    <Popover>
      <PopoverTrigger render={<Button variant="secondary" />}>
        Kind
        {count < 2 ? <Badge variant="gray">{count}</Badge> : null}
        <ChevronDown aria-hidden data-icon="inline-end" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-56">
        <PopoverHeader>
          <PopoverTitle>Filter activity</PopoverTitle>
        </PopoverHeader>
        <div className="mt-2 flex flex-col gap-2">
          {(["meeting", "question"] as const).map((kind) => (
            <label key={kind} className="flex items-center gap-2 text-small">
              <Checkbox checked={kinds[kind]} onCheckedChange={(checked) => setKinds({ ...kinds, [kind]: checked })} />
              {kind === "meeting" ? "Meetings" : "Questions"}
            </label>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

// ---------- 12 Switch ----------

function DesktopSwitch() {
  const [stealth, setStealth] = useState(true);
  return (
    <div className="flex w-60 flex-col gap-3">
      <label className="flex items-center gap-2 px-0.5">
        <StealthIcon aria-hidden className="size-3.5 text-muted-foreground" />
        <span className="flex-1 text-small font-medium">Stealth Mode</span>
        <Switch checked={stealth} onCheckedChange={setStealth} />
      </label>
      <Caption>{stealth ? "Hidden from screen shares and recordings." : "Visible in screen shares."}</Caption>
    </div>
  );
}

function DashboardSwitch() {
  const [reports, setReports] = useState(true);
  return (
    <div className="flex flex-col gap-4">
      <label className="flex items-start gap-3">
        <span className="flex flex-1 flex-col gap-0.5">
          <span className="text-body font-medium">Error reports</span>
          <span className="text-small text-muted-foreground">What Whisper sends to help fix problems.</span>
        </span>
        <Switch checked={reports} onCheckedChange={setReports} />
      </label>
      <label className="flex items-start gap-3 opacity-100">
        <span className="flex flex-1 flex-col gap-0.5">
          <span className="text-body font-medium">Usage analytics</span>
          <span className="text-small text-muted-foreground">Off in this build.</span>
        </span>
        <Switch disabled />
      </label>
    </div>
  );
}

// ---------- 13 Checkbox ----------

function DashboardCheckbox() {
  const [picked, setPicked] = useState<string[]>(["s1"]);
  const rows = sessions.slice(0, 3);
  const all = picked.length === rows.length;
  return (
    <div className="flex flex-col gap-2 text-small">
      <label className="flex items-center gap-2 font-medium">
        <Checkbox
          checked={all}
          indeterminate={picked.length > 0 && !all}
          onCheckedChange={(checked) => setPicked(checked ? rows.map((r) => r.id) : [])}
        />
        Select all
      </label>
      <Separator />
      {rows.map((row) => (
        <label key={row.id} className="flex items-center gap-2">
          <Checkbox
            checked={picked.includes(row.id)}
            onCheckedChange={(checked) =>
              setPicked(checked ? [...picked, row.id] : picked.filter((id) => id !== row.id))
            }
          />
          <span className="truncate">{row.title}</span>
        </label>
      ))}
      <label className="flex items-center gap-2 text-muted-foreground">
        <Checkbox disabled />
        Thermodynamics lecture 9 (still recording)
      </label>
    </div>
  );
}

// ---------- 14 Radio ----------

function DesktopRadio() {
  const [model, setModel] = useState("sonnet");
  return (
    <RadioGroup aria-label="AI model" value={model} onValueChange={(value) => setModel(String(value))} className="gap-2">
      {askModels.map((m) => (
        <label key={m.value} className="flex items-center gap-2 text-small">
          <RadioGroupItem value={m.value} />
          {m.label}
        </label>
      ))}
    </RadioGroup>
  );
}

function DashboardRadio() {
  const [preset, setPreset] = useState("sales");
  return (
    <RadioGroup aria-label="Presets" value={preset} onValueChange={(value) => setPreset(String(value))} className="grid-cols-1 gap-2">
      {presets.slice(0, 3).map((p) => (
        <RadioCard key={p.id} value={p.id}>
          <RadioCardTitle>{p.title}</RadioCardTitle>
          <RadioCardDescription className="line-clamp-2">{p.summary}</RadioCardDescription>
        </RadioCard>
      ))}
    </RadioGroup>
  );
}

// ---------- 15 Segmented control ----------

function DesktopSegmented() {
  const [view, setView] = useState("transcript");
  return (
    <div className="flex flex-col gap-3">
      <SegmentedControl aria-label="Listen view" value={view} onValueChange={(value) => setView(String(value))} size="sm">
        <SegmentedControlItem value="transcript">
          <EyeIcon aria-hidden />
          Transcript
        </SegmentedControlItem>
        <SegmentedControlItem value="insights">
          <CheckSquareIcon aria-hidden />
          Insights
        </SegmentedControlItem>
      </SegmentedControl>
      <Caption>{view === "transcript" ? "Live transcript of the call." : "Sales Insights, updated as the call goes on."}</Caption>
    </div>
  );
}

function DashboardSegmented() {
  const [kind, setKind] = useState("meeting");
  return (
    <SegmentedControl aria-label="Activity type" value={kind} onValueChange={(value) => setKind(String(value))}>
      <SegmentedControlItem value="meeting">
        Meetings
        <span className="text-caption font-normal text-muted-foreground tabular-nums">5</span>
      </SegmentedControlItem>
      <SegmentedControlItem value="question">
        Questions
        <span className="text-caption font-normal text-muted-foreground tabular-nums">2</span>
      </SegmentedControlItem>
    </SegmentedControl>
  );
}

// ---------- 16 Tabs ----------

function DashboardTabs() {
  return (
    <Tabs defaultValue="profile">
      <TabsList aria-label="Settings">
        <TabsTrigger value="profile">Personal Profile</TabsTrigger>
        <TabsTrigger value="privacy">Data &amp; Privacy</TabsTrigger>
      </TabsList>
      <TabsContent value="profile" className="pt-3 text-small text-muted-foreground">
        Display name, email, Account ID and your plan.
      </TabsContent>
      <TabsContent value="privacy" className="pt-3 text-small text-muted-foreground">
        Diagnostics, the Privacy Policy and deleting your data.
      </TabsContent>
    </Tabs>
  );
}

function SiteTabs() {
  return (
    <Tabs defaultValue="account">
      <TabsList aria-label="Account Settings">
        <TabsTrigger value="account">Account</TabsTrigger>
        <TabsTrigger value="billing">Billing</TabsTrigger>
      </TabsList>
      <TabsContent value="account" className="pt-3 text-small text-muted-foreground">
        Manage your account and billing.
      </TabsContent>
      <TabsContent value="billing" className="pt-3 text-small text-muted-foreground">
        Update your payment method, download invoices, or change your plan.
      </TabsContent>
    </Tabs>
  );
}

// ---------- 17 Transparency slider ----------

function ReadabilitySample({ opacity }: { opacity?: number }) {
  return (
    <GlassWindow
      label={opacity === undefined ? "Live glass" : `Glass at ${opacity}%`}
      style={opacity === undefined ? undefined : ({ "--glass-opacity": `${opacity}%` } as React.CSSProperties)}
      className="flex flex-col gap-1.5"
    >
      <span className="text-caption font-medium text-muted-foreground">
        {opacity === undefined ? "Live: follows the slider" : opacity === 0 ? "0%: clear glass" : "100%: solid"}
      </span>
      <span className="text-small font-medium">Ask about the volume tier before she does.</span>
      <span className="text-caption text-muted-foreground">Maya Chen · Northwind</span>
      <Button variant="primary" size="sm" className="self-start">
        Copy answer
      </Button>
    </GlassWindow>
  );
}

function DesktopTransparency() {
  return (
    <>
      <GlassWindow label="Transparency">
        <TransparencySlider />
      </GlassWindow>
      <ReadabilitySample />
      <div className="grid grid-cols-2 gap-3">
        <ReadabilitySample opacity={0} />
        <ReadabilitySample opacity={100} />
      </div>
    </>
  );
}

// ---------- 18 Avatar ----------

function DashboardAvatar() {
  return (
    <Row className="gap-3">
      <Avatar size="lg" className="size-14 text-title">
        <AvatarFallback>ML</AvatarFallback>
      </Avatar>
      <Avatar size="md">
        <AvatarFallback>ML</AvatarFallback>
      </Avatar>
      <Avatar size="sm">
        <AvatarFallback>ML</AvatarFallback>
      </Avatar>
      <span className="flex flex-col">
        <span className="font-medium">Maya Lindqvist</span>
        <span className="text-small text-muted-foreground">maya.lindqvist@northwind.example</span>
      </span>
    </Row>
  );
}

// ---------- 19 Card ----------

function DesktopCard() {
  const notify = useNotify();
  return (
    <Card className="gap-3 py-4">
      <CardHeader className="px-4">
        <CardTitle>Permissions</CardTitle>
        <CardDescription>Whisper needs both to listen and see your screen.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-2 px-4 text-small">
        <StatusDot status="done">Microphone · Granted</StatusDot>
        <StatusDot status="waiting">Screen Recording · Not yet</StatusDot>
      </CardContent>
      <CardFooter className="px-4">
        <Button variant="primary" size="sm" onClick={() => notify.message("Opening System Settings")}>
          Request…
        </Button>
      </CardFooter>
    </Card>
  );
}

function DashboardCard() {
  return (
    <Card className="gap-0 py-0">
      <CardHeader className="flex items-center gap-3 px-5 py-4">
        <Avatar size="lg">
          <AvatarFallback>ML</AvatarFallback>
        </Avatar>
        <div className="flex min-w-0 flex-col">
          <CardTitle>Maya Lindqvist</CardTitle>
          <CardDescription className="truncate">maya.lindqvist@northwind.example</CardDescription>
        </div>
        <CardAction>
          <Badge variant="blue">Pro</Badge>
        </CardAction>
      </CardHeader>
      <CardContent className="border-t border-border px-5 py-4 text-small text-muted-foreground">
        Your meetings and questions from the Whisper desktop app.
      </CardContent>
    </Card>
  );
}

function SiteCard() {
  return (
    <Card className="gap-3 py-5">
      <CardHeader className="px-5">
        <CardTitle>Plan</CardTitle>
        <CardDescription>Update your payment method, download invoices, or change your plan.</CardDescription>
        <CardAction>
          <Badge variant="amber">Pro</Badge>
        </CardAction>
      </CardHeader>
      <CardFooter className="px-5">
        <Button variant="secondary">Manage billing</Button>
      </CardFooter>
    </Card>
  );
}

// ---------- 20 Settings card ----------

function DashboardSettingsCard() {
  const notify = useNotify();
  const form = useSettingsForm({
    initial: { displayName: "Maya Lindqvist" },
    onSave: async ({ displayName }) => {
      await new Promise<void>((resolve) => setTimeout(resolve, 600));
      if (!displayName.trim()) throw new Error("Enter a display name, then save again.");
      notify.success("Display name saved");
    },
  });
  return (
    <SettingsCard
      title="Display name"
      description="How your name appears in Whisper."
      dirty={form.dirty}
      state={form.state}
      error={form.error}
      saveLabel="Save"
      onSave={() => void form.save()}
      onReset={form.reset}
    >
      <Field>
        <FieldLabel>Display Name</FieldLabel>
        <Input
          autoComplete="name"
          value={form.values.displayName}
          onValueChange={(value) => form.setValue({ key: "displayName", value })}
        />
      </Field>
    </SettingsCard>
  );
}

// ---------- 21 Panel ----------

function DesktopPanel() {
  const preset = analysisPresets[0];
  return (
    <Panel>
      <PanelHeader>
        <PanelTitle>{preset?.title}</PanelTitle>
        <PanelDescription>Updated 14:31</PanelDescription>
      </PanelHeader>
      <PanelContent className="px-4 py-3">
        <ul className="flex list-disc flex-col gap-1 ps-4 text-small">
          {preset?.summary.slice(0, 3).map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </PanelContent>
    </Panel>
  );
}

function DashboardPanel() {
  return (
    <Panel>
      <PanelHeader>
        <PanelTitle>Your Past Activity</PanelTitle>
        <PanelDescription>Open a session to read its summary, transcript and answers.</PanelDescription>
        <PanelAction>
          <Button variant="secondary" size="sm">
            View all
          </Button>
        </PanelAction>
      </PanelHeader>
      <PanelContent className="px-5 py-3 text-small">
        {sessions.slice(0, 3).map((s) => (
          <div key={s.id} className="flex items-center justify-between py-1.5">
            <span className="truncate">{s.title}</span>
            <span className="text-muted-foreground">{s.started}</span>
          </div>
        ))}
      </PanelContent>
    </Panel>
  );
}

// ---------- 22 Stat card ----------

function DashboardStats() {
  return (
    <div className="grid grid-cols-2 gap-3">
      <StatCard>
        <StatCardHeader>
          <StatCardIcon>
            <Clock />
          </StatCardIcon>
          <StatCardLabel>Total time in meetings</StatCardLabel>
        </StatCardHeader>
        <StatCardContent>
          <StatCardValue>6h 20m</StatCardValue>
          <StatCardDescription>Across 5 meetings</StatCardDescription>
        </StatCardContent>
      </StatCard>
      <StatCard>
        <StatCardHeader>
          <StatCardIcon>
            <Sparkles />
          </StatCardIcon>
          <StatCardLabel>Whisper Uses</StatCardLabel>
        </StatCardHeader>
        <StatCardContent>
          <StatCardValue>7</StatCardValue>
          <StatCardDescription>Meetings and questions</StatCardDescription>
        </StatCardContent>
      </StatCard>
    </div>
  );
}

// ---------- 23 Credits meter ----------

function CreditsUsage() {
  const [used, setUsed] = useState(creditsUsed);
  return (
    <div className="flex flex-col gap-3">
      <CreditsMeter used={used} />
      <SegmentedControl aria-label="Sample usage" value={String(used)} onValueChange={(value) => setUsed(Number(value))} size="sm">
        {[40, 85, 100].map((v) => (
          <SegmentedControlItem key={v} value={String(v)}>
            {v}%
          </SegmentedControlItem>
        ))}
      </SegmentedControl>
      <Caption>Percent of the plan only, never a raw number. The bar turns amber and then red as it fills.</Caption>
    </div>
  );
}

function SiteCredits() {
  const notify = useNotify();
  return (
    <div className="flex flex-col gap-3">
      <CreditsMeter used={creditsUsed} />
      <BusyButton variant="primary" label="Buy Credits" busyLabel="Processing…" onDone={() => notify.message("Opening checkout")} />
    </div>
  );
}

// ---------- 24 Status dot ----------

function DesktopStatus() {
  return (
    <div className="flex flex-col gap-2 text-small">
      <StatusDot status="running">Listening</StatusDot>
      <StatusDot status="waiting">Paused</StatusDot>
      <StatusDot status="done">Microphone · Access granted</StatusDot>
      <StatusDot status="error">Live insights could not update</StatusDot>
    </div>
  );
}

function DashboardStatus() {
  return (
    <div className="flex flex-col gap-2 text-small">
      <StatusDot status="running">Listening. New lines appear as they are said.</StatusDot>
      <StatusDot status="done">Summary ready</StatusDot>
      <StatusDot status="pending">Summary pending</StatusDot>
      <StatusDot status="error">Summary failed</StatusDot>
    </div>
  );
}

// ---------- 25 Separator ----------

function SeparatorSample({ items }: { items: string[] }) {
  return (
    <div className="flex flex-col gap-2 text-small">
      {items.map((item, i) => (
        <div key={item} className="flex flex-col gap-2">
          {i > 0 ? <Separator /> : null}
          <span>{item}</span>
        </div>
      ))}
      <div className="flex h-5 items-center gap-2 text-muted-foreground">
        <span>Version 2.4.1</span>
        <Separator orientation="vertical" />
        <span>Logout</span>
      </div>
    </div>
  );
}

// ---------- 26 Scroll area ----------

function DesktopScroll() {
  return (
    <ScrollArea className="h-48" viewportClassName="pe-3">
      <div className="flex flex-col gap-2 text-small">
        {transcript.map((line, i) => (
          <p key={i} className={line.speaker === "me" ? "self-end rounded-lg bg-primary/25 px-2 py-1" : "rounded-lg bg-muted/70 px-2 py-1"}>
            {line.text}
          </p>
        ))}
      </div>
    </ScrollArea>
  );
}

function DashboardScroll() {
  return (
    <ScrollArea className="h-48 rounded-lg shadow-inset" viewportClassName="p-3">
      <ol className="flex flex-col gap-2 text-small">
        {transcript.map((line, i) => (
          <li key={i}>
            <b className="font-medium">{line.speaker === "me" ? "You" : "Maya Chen"}</b>{" "}
            <span className="text-muted-foreground">{line.text}</span>
          </li>
        ))}
      </ol>
    </ScrollArea>
  );
}

// ---------- 27 Accordion ----------

function DashboardAccordion() {
  const notify = useNotify();
  return (
    <Accordion multiple defaultValue={["q1"]}>
      {qaPairs.map((pair) => (
        <AccordionItem key={pair.id} value={pair.id}>
          <AccordionTrigger>{pair.question}</AccordionTrigger>
          <AccordionContent className="flex flex-col items-start gap-2">
            <p className="text-foreground">{pair.answer}</p>
            <Button variant="ghost" size="sm" className="-ms-2" onClick={() => notify.message("Answer copied")}>
              <Copy aria-hidden data-icon="inline-start" />
              Copy answer
            </Button>
          </AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  );
}

// ---------- 28 Dialog ----------

function DashboardDialogs() {
  const notify = useNotify();
  const [renameOpen, setRenameOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [title, setTitle] = useState("Northwind pricing call");
  const [draft, setDraft] = useState(title);
  return (
    <Row>
      <Dialog
        open={renameOpen}
        onOpenChange={(open) => {
          setRenameOpen(open);
          if (open) setDraft(title);
        }}
      >
        <DialogTrigger render={<Button variant="secondary" />}>
          <Pencil aria-hidden data-icon="inline-start" />
          Rename
        </DialogTrigger>
        <DialogContent>
          <form
            className="contents"
            onSubmit={(event) => {
              event.preventDefault();
              if (!draft.trim()) return;
              setTitle(draft.trim());
              setRenameOpen(false);
              notify.message("Renamed");
            }}
          >
            <DialogHeader>
              <DialogTitle>Rename activity</DialogTitle>
              <DialogDescription>Only you see this title.</DialogDescription>
            </DialogHeader>
            <div className="px-6">
              <Field>
                <FieldLabel>Title</FieldLabel>
                <Input value={draft} onValueChange={setDraft} />
              </Field>
            </div>
            <DialogFooter>
              <DialogClose render={<Button variant="secondary" />}>Cancel</DialogClose>
              <Button type="submit" variant="primary" disabled={!draft.trim() || draft.trim() === title}>
                Save
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogTrigger render={<Button variant="destructive" />}>
          <Trash2 aria-hidden data-icon="inline-start" />
          Delete
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete this activity?</DialogTitle>
            <DialogDescription>
              “{title}” and its transcript, summary and answers are deleted. This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="secondary" />}>Cancel</DialogClose>
            <Button
              variant="destructive"
              onClick={() => {
                setDeleteOpen(false);
                notify.message("Session deleted");
              }}
            >
              <Trash2 aria-hidden data-icon="inline-start" />
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <span className="w-full truncate text-small text-muted-foreground">Title: {title}</span>
    </Row>
  );
}

// ---------- 29 Alert ----------

function DesktopAlert() {
  const notify = useNotify();
  return (
    <div className="flex flex-col gap-2">
      <Alert variant="destructive">
        <AlertDescription>Whisper could not reach the server. Send your question again.</AlertDescription>
      </Alert>
      <Alert variant="warning">
        <AlertDescription>You're out of Credits.</AlertDescription>
        <AlertAction>
          <Button variant="secondary" size="sm" onClick={() => notify.message("Opening Buy Credits")}>
            Buy Credits
          </Button>
        </AlertAction>
      </Alert>
      <Alert variant="info" appearance="subtle">
        <AlertDescription>Live insights could not update. Whisper tries again as the call goes on.</AlertDescription>
      </Alert>
    </div>
  );
}

function DashboardAlert() {
  return (
    <div className="flex flex-col gap-2">
      <Alert variant="info">
        <AlertTitle>Summary pending</AlertTitle>
        <AlertDescription>Whisper writes the summary when the call ends.</AlertDescription>
      </Alert>
      <Alert variant="destructive" appearance="subtle">
        <AlertTitle>Could not save</AlertTitle>
        <AlertDescription>Enter a display name, then save again.</AlertDescription>
      </Alert>
    </div>
  );
}

function SiteAlert() {
  const notify = useNotify();
  return (
    <div className="flex flex-col gap-2">
      <Alert variant="info">
        <AlertDescription>Checkout canceled. You were not charged.</AlertDescription>
      </Alert>
      <Alert variant="success">
        <AlertDescription>Your Credits have been added.</AlertDescription>
      </Alert>
      <Alert variant="destructive">
        <AlertTitle>Your last payment failed</AlertTitle>
        <AlertDescription>Update your payment method to keep your plan active.</AlertDescription>
        <AlertAction>
          <Button variant="secondary" size="sm" onClick={() => notify.message("Opening billing")}>
            Manage billing
          </Button>
        </AlertAction>
      </Alert>
    </div>
  );
}

// ---------- 30 Drawer ----------

function DashboardDrawer() {
  return (
    <Drawer>
      <DrawerTrigger render={<Button variant="primary" />}>
        <ScrollText aria-hidden data-icon="inline-start" />
        View transcript
      </DrawerTrigger>
      <DrawerContent className="sm:data-[swipe-direction=right]:max-w-[32rem]">
        <DrawerHeader>
          <DrawerTitle>Transcript</DrawerTitle>
          <DrawerDescription>Northwind pricing call · {transcript.length} lines</DrawerDescription>
        </DrawerHeader>
        <DrawerBody className="pt-4">
          <ol className="flex flex-col gap-3 text-small">
            {transcript.map((line, i) => (
              <li key={i} className="flex flex-col gap-0.5">
                <b className="font-medium">{line.speaker === "me" ? "You" : "Maya Chen"}</b>
                <span className="text-muted-foreground">{line.text}</span>
              </li>
            ))}
          </ol>
        </DrawerBody>
      </DrawerContent>
    </Drawer>
  );
}

// ---------- 31 Toast ----------

function DesktopToast() {
  const notify = useNotify();
  return (
    <Row>
      <Button variant="secondary" size="sm" onClick={() => notify.message("Answer copied")}>
        Answer copied
      </Button>
      <Button variant="secondary" size="sm" onClick={() => notify.message("Transcript copied")}>
        Transcript copied
      </Button>
      <Button variant="secondary" size="sm" onClick={() => notify.error("Whisper could not reach the server.", "Send your question again.")}>
        Error
      </Button>
    </Row>
  );
}

function DashboardToast() {
  const notify = useNotify();
  return (
    <Row>
      <Button variant="secondary" onClick={() => notify.message("Renamed")}>
        Renamed
      </Button>
      <Button variant="secondary" onClick={() => notify.success("Display name saved")}>
        Saved
      </Button>
      <Button variant="secondary" onClick={() => notify.message("Signed out", "Prototype only: nothing was signed out.")}>
        Signed out
      </Button>
      <Button variant="secondary" onClick={() => notify.error("Could not delete", "Check your connection, then try again.")}>
        Error
      </Button>
    </Row>
  );
}

// ---------- 32 Empty ----------

function DashboardEmpty() {
  const [query, setQuery] = useState("pricing review");
  return (
    <div className="flex flex-col gap-4">
      <EmptyState
        compact
        headingLevel={3}
        variant="first-use"
        title="No meetings yet"
        description="Start Listen in the desktop app and your meetings show up here."
      />
      <Separator />
      {query ? (
        <EmptyState compact headingLevel={3} variant="no-results" noun="meetings" query={query} onClear={() => setQuery("")} clearLabel="Clear search" />
      ) : (
        <Button variant="secondary" size="sm" className="self-center" onClick={() => setQuery("pricing review")}>
          Search “pricing review” again
        </Button>
      )}
      <Separator />
      <Empty className="p-2">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <SearchX />
          </EmptyMedia>
          <EmptyTitle render={<h3 />}>Session not found</EmptyTitle>
          <EmptyDescription>We couldn’t locate that session, it may have been removed.</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button variant="secondary" size="sm">
            Back to My Activity
          </Button>
        </EmptyContent>
      </Empty>
    </div>
  );
}

// ---------- 33 Skeleton ----------

function SkeletonRows() {
  return (
    <div className="flex flex-col gap-3" aria-busy="true" aria-label="Loading">
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex items-center gap-3">
          <Skeleton className="size-8 rounded-full" />
          <div className="flex flex-1 flex-col gap-1.5">
            <Skeleton className="h-3.5 w-3/5" />
            <Skeleton className="h-3 w-2/5" />
          </div>
        </div>
      ))}
    </div>
  );
}

// ---------- 36 Sidebar ----------

function DashboardSidebar() {
  const notify = useNotify();
  const [active, setActive] = useState("activity");
  const navMain: AppSidebarNavItem[] = [
    { id: "activity", label: "My Activity", href: "#activity", icon: Activity },
    { id: "personalize", label: "Personalize", href: "#personalize", icon: BookOpen },
    {
      id: "settings",
      label: "Settings",
      icon: Settings,
      items: [
        { id: "settings-profile", label: "Personal Profile", href: "#profile" },
        { id: "settings-privacy", label: "Data & Privacy", href: "#privacy" },
      ],
    },
  ];
  const navViews: AppSidebarNavItem[] = sessions.slice(0, 3).map((s) => ({
    id: `session:${s.id}`,
    label: s.title,
    href: `#${s.id}`,
    icon: s.kind === "meeting" ? Mic : MessageSquare,
  }));
  return (
    <SidebarProvider className="h-[460px] min-h-0 overflow-hidden rounded-lg shadow-card" storageKey={false}>
      <AppSidebar
        navLabel="Whisper"
        navMain={navMain}
        navViews={navViews}
        navFooter={[]}
        activeItem={active}
        onNavigate={(id, event) => {
          event.preventDefault();
          setActive(id);
        }}
        onSearch={() => notify.message("Search opens the command menu (section 38)")}
        searchShortcut
        workspaces={[{ id: "whisper", name: "Whisper", description: "Pro plan" }]}
        user={{ name: "Maya Lindqvist", email: "maya.lindqvist@northwind.example", initials: "ML" }}
        onAction={(action) =>
          notify.message(action === "log-out" ? "Signed out" : `Opening ${action}`, action === "log-out" ? "Prototype only: nothing was signed out." : undefined)
        }
      />
      <SidebarInset className="min-h-0">
        <header className="flex h-12 shrink-0 items-center gap-2 border-b border-border ps-3">
          <SidebarTrigger />
          <span className="text-body font-medium">
            {[...navMain, ...navMain.flatMap((n) => n.items ?? []), ...navViews].find((n) => n.id === active)?.label}
          </span>
        </header>
        <div className="p-4 text-small text-muted-foreground">Pick an item. Collapse the sidebar with the button above.</div>
      </SidebarInset>
    </SidebarProvider>
  );
}

// ---------- 37 Breadcrumb ----------

function DashboardBreadcrumb() {
  const notify = useNotify();
  return (
    <Breadcrumb>
      <BreadcrumbList>
        <BreadcrumbItem>
          <BreadcrumbLink
            href="#activity"
            onClick={(event) => {
              event.preventDefault();
              notify.message("Opening My Activity");
            }}
          >
            My Activity
          </BreadcrumbLink>
        </BreadcrumbItem>
        <BreadcrumbSeparator />
        <BreadcrumbItem>
          <BreadcrumbPage>Northwind pricing call</BreadcrumbPage>
        </BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>
  );
}

// ---------- 38 Command menu ----------

function DashboardCommand() {
  const notify = useNotify();
  const [open, setOpen] = useState(false);
  const groups: CommandMenuGroup[] = [
    {
      value: "Sessions",
      items: sessions.map((s) => ({
        value: `session:${s.id}`,
        label: s.title,
        hint: `${s.kind === "meeting" ? "Meeting" : "Question"} · ${s.started}`,
        icon: s.kind === "meeting" ? Mic : MessageSquare,
      })),
    },
    {
      value: "Pages",
      items: [
        { value: "activity", label: "My Activity", icon: Activity },
        { value: "personalize", label: "Personalize", icon: BookOpen },
        { value: "settings-profile", label: "Personal Profile", icon: UserRound },
        { value: "settings-privacy", label: "Data & Privacy", icon: ShieldCheck },
        { value: "privacy-policy", label: "Privacy Policy", icon: FileText },
      ],
    },
  ];
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)} className="w-full justify-start text-muted-foreground">
        <Search aria-hidden data-icon="inline-start" />
        Search
        <KbdGroup className="ms-auto">
          <Kbd>⌘</Kbd>
          <Kbd>K</Kbd>
        </KbdGroup>
      </Button>
      <CommandMenu
        groups={groups}
        pages={{}}
        open={open}
        onOpenChange={setOpen}
        trigger={null}
        onRun={(value) => {
          setOpen(false);
          const label = groups.flatMap((g) => g.items).find((item) => item.value === value)?.label;
          notify.message(`Opening ${label ?? value}`);
        }}
      />
    </>
  );
}

// ---------- 39 Data table ----------

const column = createDataTableColumnHelper<Session>();
const tableColumns = column.columns([
  column.accessor("title", {
    header: ({ column: c }) => <DataTableColumnHeader column={c} />,
    cell: ({ row }) => (
      <span className="flex min-w-0 items-center gap-2">
        <Badge variant={row.original.kind === "meeting" ? "blue" : "violet"}>
          {row.original.kind === "meeting" ? "Meeting" : "Question"}
        </Badge>
        <span className="truncate font-medium">{row.original.title}</span>
      </span>
    ),
    sortFn: (a, b, id) => a.getValue<string>(id).localeCompare(b.getValue<string>(id)),
    enableHiding: false,
    meta: { label: "Title", sortLabels: ["A to Z", "Z to A"], className: "ps-4" },
  }),
  column.accessor("started", {
    header: ({ column: c }) => <DataTableColumnHeader column={c} />,
    cell: ({ row }) => row.original.started,
    enableSorting: false,
    enableHiding: false,
    meta: { label: "Started", cellClassName: "text-muted-foreground" },
  }),
  column.accessor("minutes", {
    header: ({ column: c }) => <DataTableColumnHeader column={c} />,
    cell: ({ row }) => `${row.original.minutes} min`,
    sortFn: "basic",
    enableHiding: false,
    meta: { label: "Duration", align: "end", sortLabels: ["Shortest first", "Longest first"] },
  }),
  column.display({
    id: "actions",
    enableSorting: false,
    enableHiding: false,
    header: () => <span className="sr-only">Actions</span>,
    cell: ({ row }) => <RowMenu session={row.original} />,
    meta: { className: "pe-4 text-end", headerClassName: "w-12", skeleton: null },
  }),
]);

function RowMenu({ session }: { session: Session }) {
  const notify = useNotify();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="item" size="icon-sm" aria-label={`Actions for ${session.title}`} className="text-muted-foreground" />}
      >
        <Ellipsis aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={() => notify.message(`Opening ${session.title}`)}>
          <ExternalLink />
          Open
        </DropdownMenuItem>
        <DropdownMenuItem variant="destructive" onClick={() => notify.message("Session deleted")}>
          <Trash2 />
          Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function DashboardTable() {
  const notify = useNotify();
  const [query, setQuery] = useState("");
  const table = useDataTable({
    data: sessions as unknown as Session[],
    columns: tableColumns,
    getRowId: (row) => row.id,
    getColumnCanGlobalFilter: (candidate) => candidate.id === "title",
    initialState: { pagination: { pageIndex: 0, pageSize: 4 } },
    state: { globalFilter: query },
    onGlobalFilterChange: (updater) => setQuery(String(typeof updater === "function" ? updater(query) : updater) ?? ""),
  });
  return (
    <DataTable>
      <DataTableToolbar>
        <InputGroup className="w-56">
          <InputGroupAddon align="inline-start">
            <Search aria-hidden />
          </InputGroupAddon>
          <InputGroupInput
            aria-label="Search activity"
            type="search"
            placeholder="Search titles…"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              table.setPageIndex(0);
            }}
          />
        </InputGroup>
      </DataTableToolbar>
      <DataTableContent
        table={table}
        aria-label="Your Past Activity"
        onRowClick={(row) => notify.message(`Opening ${row.original.title}`)}
        empty={<EmptyState className="py-8" headingLevel={3} variant="no-results" noun="sessions" query={query} onClear={() => setQuery("")} clearLabel="Clear search" />}
      />
      <DataTableFooter table={table} noun="session" />
    </DataTable>
  );
}

const creditHistory = [
  { date: "11 Dec", activity: "Ask", model: "Sonnet 5.5", share: "0.4%" },
  { date: "11 Dec", activity: "Listen transcription", model: "Realtime (fast)", share: "1.2%" },
  { date: "10 Dec", activity: "Listen analysis", model: "Haiku 5.5", share: "0.6%" },
  { date: "10 Dec", activity: "Summary", model: "Sonnet 5.5", share: "0.3%" },
];

function SiteTable() {
  return (
    <div className="flex flex-col gap-2">
      <span className="text-body font-medium">History</span>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Date</TableHead>
            <TableHead>Activity</TableHead>
            <TableHead>Model</TableHead>
            <TableHead className="text-end">Of plan</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {creditHistory.map((row, i) => (
            <TableRow key={i}>
              <TableCell className="text-muted-foreground">{row.date}</TableCell>
              <TableCell>{row.activity}</TableCell>
              <TableCell className="text-muted-foreground">{row.model}</TableCell>
              <TableCell className="text-end tabular-nums">{row.share}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <Caption>The site's credits history today shows raw Credits per row; here it shows the share of the plan.</Caption>
    </div>
  );
}

// ---------- 40 Copy field ----------

function DashboardCopyField() {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-small font-medium text-muted-foreground">Account ID</span>
      <CopyField value="acct_7f3k2m9q4x" label="account ID" aria-label="Account ID" className="font-mono" />
    </div>
  );
}

// ---------- 41 Field ----------

function DashboardField() {
  const [name, setName] = useState("");
  const [touched, setTouched] = useState(false);
  const invalid = touched && !name.trim();
  return (
    <Field invalid={invalid}>
      <FieldLabel>Display Name</FieldLabel>
      <Input value={name} placeholder="Maya Lindqvist" onValueChange={setName} onBlur={() => setTouched(true)} />
      <FieldDescription>How your name appears in Whisper.</FieldDescription>
      <FieldError>Enter a display name, then save again.</FieldError>
    </Field>
  );
}

// ---------- the list ----------

export const sections: Section[] = [
  { id: "button", title: "Button", desktopBare: true, desktop: () => <DesktopButtons />, dashboard: () => <DashboardButtons />, site: () => <SiteButtons /> },
  { id: "icon-button", title: "Icon button + tooltip", desktop: () => <DesktopIconButtons />, dashboard: () => <DashboardIconButtons /> },
  { id: "kbd", title: "Kbd", desktop: () => <DesktopKbd />, dashboard: () => <DashboardKbd /> },
  { id: "badge", title: "Badge", desktop: () => <DesktopBadges />, dashboard: () => <DashboardBadges />, site: () => <SiteBadges /> },
  { id: "input", title: "Input and input group", desktop: () => <DesktopInput />, dashboard: () => <DashboardInput /> },
  { id: "textarea", title: "Textarea", dashboard: () => <DashboardTextarea /> },
  { id: "select", title: "Select", desktop: () => <DesktopSelect />, dashboard: () => <DashboardSelect /> },
  { id: "dropdown-menu", title: "Dropdown menu", dashboard: () => <DashboardDropdown />, site: () => <SiteDropdown /> },
  { id: "popover", title: "Popover", desktop: () => <DesktopPopover />, dashboard: () => <DashboardPopover /> },
  { id: "switch", title: "Switch", desktop: () => <DesktopSwitch />, dashboard: () => <DashboardSwitch /> },
  { id: "checkbox", title: "Checkbox", dashboard: () => <DashboardCheckbox /> },
  { id: "radio", title: "Radio group and radio cards", desktop: () => <DesktopRadio />, dashboard: () => <DashboardRadio /> },
  { id: "segmented-control", title: "Segmented control", desktop: () => <DesktopSegmented />, dashboard: () => <DashboardSegmented /> },
  { id: "tabs", title: "Tabs", dashboard: () => <DashboardTabs />, site: () => <SiteTabs /> },
  {
    id: "transparency",
    title: "Slider: Διαφάνεια / Transparency",
    note: "Drag it: every glass window on this page follows. 0 to 100, step 5, today 55. The two small windows are fixed at 0% and 100%.",
    desktopBare: true,
    desktop: () => <DesktopTransparency />,
  },
  { id: "avatar", title: "Avatar", dashboard: () => <DashboardAvatar /> },
  { id: "card", title: "Card", desktop: () => <DesktopCard />, dashboard: () => <DashboardCard />, site: () => <SiteCard /> },
  { id: "settings-card", title: "Settings card", note: "Edit the name to see Save and Reset; clear it and save for the error.", dashboard: () => <DashboardSettingsCard /> },
  { id: "panel", title: "Panel", desktop: () => <DesktopPanel />, dashboard: () => <DashboardPanel /> },
  { id: "stat-card", title: "Stat card", dashboard: () => <DashboardStats /> },
  {
    id: "credits-meter",
    title: "Meter: Credits used",
    note: "Kosmos Meter, not UsageMeter: UsageMeter prints raw token counts.",
    desktop: () => <CreditsUsage />,
    dashboard: () => <CreditsUsage />,
    site: () => <SiteCredits />,
  },
  { id: "status-dot", title: "Status dot", desktop: () => <DesktopStatus />, dashboard: () => <DashboardStatus /> },
  {
    id: "separator",
    title: "Separator",
    desktop: () => <SeparatorSample items={["Move", "View Onboarding", "Open Whisper Storage"]} />,
    dashboard: () => <SeparatorSample items={["Personal Profile", "Data & Privacy"]} />,
    site: () => <SeparatorSample items={["Plan", "Credits", "Usage"]} />,
  },
  { id: "scroll-area", title: "Scroll area", desktop: () => <DesktopScroll />, dashboard: () => <DashboardScroll /> },
  { id: "accordion", title: "Accordion", dashboard: () => <DashboardAccordion /> },
  { id: "dialog", title: "Dialog", dashboard: () => <DashboardDialogs /> },
  { id: "alert", title: "Alert", desktop: () => <DesktopAlert />, dashboard: () => <DashboardAlert />, site: () => <SiteAlert /> },
  { id: "drawer", title: "Drawer", dashboard: () => <DashboardDrawer /> },
  { id: "toast", title: "Toast", note: "Each column has its own toaster: desktop at the top, dashboard bottom right.", desktop: () => <DesktopToast />, dashboard: () => <DashboardToast /> },
  { id: "empty", title: "Empty state", dashboard: () => <DashboardEmpty /> },
  { id: "skeleton", title: "Skeleton", dashboard: () => <SkeletonRows />, site: () => <SkeletonRows /> },
  { id: "sidebar", title: "Sidebar", wide: true, dashboard: () => <DashboardSidebar /> },
  { id: "breadcrumb", title: "Breadcrumb", dashboard: () => <DashboardBreadcrumb /> },
  { id: "command-menu", title: "Command menu", note: "Click Search or press ⌘K.", dashboard: () => <DashboardCommand /> },
  { id: "data-table", title: "Data table and table", wide: true, dashboard: () => <DashboardTable />, site: () => <SiteTable /> },
  { id: "copy-field", title: "Copy field", dashboard: () => <DashboardCopyField /> },
  { id: "field", title: "Field", note: "Focus and leave the field empty for the error.", dashboard: () => <DashboardField /> },
  {
    id: "ask-thread",
    group: "Agent UI for Ask",
    groupNote: "Kosmos agent components, judged against what Ask does today. Each says whether it fits.",
    title: "Ask, assembled",
    note: "One turn as Ask runs it: question, Thinking…, web search, answer. Replay or ask again from the bar.",
    desktop: () => <DesktopAskThread />,
    dashboard: () => <DashboardAskThread />,
  },
  {
    id: "assistant-message",
    title: "Assistant message",
    verdict: { fits: true, why: "Ask's question and answer bubbles, with copy, retry and the citations Ask already gets." },
    desktop: () => <DesktopAnswer />,
    dashboard: () => <DashboardAnswer />,
  },
  {
    id: "prompt-composer",
    title: "Prompt composer",
    verdict: { fits: true, why: "Ask's input with Send and Stop, the model and effort menu, and the memory ring with its tooltip and \"Start new chat\" past 80%." },
    desktop: () => <DesktopComposer />,
  },
  {
    id: "model-select",
    title: "Model select",
    verdict: { fits: true, why: "The model and effort choice for Ask and Listen (Fable 5.2, Opus 5.5, Sonnet 5.5, Haiku 5.5), locked once a chat starts. Kosmos change: five efforts; the menu keeps short labels." },
    desktop: () => <DesktopModelSelect />,
  },
  {
    id: "ai-picker",
    title: "AI picker",
    note: "Mirrors src/renderer/shared/ai-picker.tsx: the chip opens an inline panel with the models' texts, Upgrade on locked models, the five efforts and the Max warning.",
    verdict: { fits: true, why: "Built from Kosmos parts (model chip, radio cards, effort control). Settings uses it with one column for the Listen model." },
    desktop: () => <DesktopAiPicker />,
  },
  {
    id: "reasoning",
    title: "Reasoning",
    verdict: { fits: true, why: "Maps to the thinking activity. /api/agent sends no thinking text, so the row would show alone until it does." },
    desktop: () => <DesktopReasoning />,
    dashboard: () => <DashboardReasoning />,
  },
  {
    id: "tool-call",
    title: "Tool call",
    verdict: { fits: true, why: "Maps to web_search, web_fetch and conversation search, with the citations as output. Raw JSON panels stay unused." },
    desktop: () => <DesktopToolCall />,
    dashboard: () => <DashboardToolCall />,
  },
  {
    id: "shimmer",
    title: "Shimmer",
    verdict: { fits: true, why: "Ask's Thinking… and Searching the web… labels already pulse; this is the same job." },
    desktop: () => <DesktopShimmer />,
  },
  {
    id: "plan-checklist",
    title: "Plan checklist",
    verdict: { fits: false, why: "Ask runs no multi-step plans: it answers one question, with at most a search on the way." },
    desktop: () => <NotUsedPlan />,
  },
  ...iconSections,
  ...headerSections,
  ...listenSections,
  ...windowSections,
];
