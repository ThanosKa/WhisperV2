// A fake Electron main process behind a fake `window.api`. It keeps every bit of state, like the
// real main does, and the windows only draw what it says and call its methods. Channel names
// follow src/shared/ipc-channels.ts; the shape is simplified (one `proto:state` event).
import { useSyncExternalStore } from "react";
import {
  analysisPresets,
  answerFor,
  initialQuestion,
  type Line,
  startLines,
  transcript,
} from "@proto/fake/content";

export type ListenStatus = "beforeSession" | "inSession" | "paused" | "afterSession";
export type AskStatus = "idle" | "thinking" | "streaming" | "done";

export type MainState = {
  listenStatus: ListenStatus;
  elapsed: number;
  lines: Line[];
  partial: Line | null;
  analysisPreset: string;
  listenVisible: boolean;
  listenView: "transcript" | "insights";
  askVisible: boolean;
  ask: { status: AskStatus; question: string; answer: string; shown: number };
  useScreen: boolean;
  askModel: string;
  settingsVisible: boolean;
  settingsPinned: boolean;
  stealth: boolean;
  listenModel: string;
  windowsVisible: boolean;
  toast: string | null;
};

const initialAnswer = answerFor(initialQuestion);

let state: MainState = {
  listenStatus: "inSession",
  elapsed: 12 * 60 + 41,
  lines: transcript.slice(0, startLines),
  partial: null,
  analysisPreset: "sales",
  listenVisible: true,
  listenView: "transcript",
  askVisible: true,
  ask: { status: "done", question: initialQuestion, answer: initialAnswer, shown: initialAnswer.length },
  useScreen: false,
  askModel: "sonnet",
  settingsVisible: false,
  settingsPinned: false,
  stealth: true,
  listenModel: "soniox-realtime",
  windowsVisible: true,
  toast: null,
};

const listeners = new Set<() => void>();
function set(patch: Partial<MainState>) {
  state = { ...state, ...patch };
  for (const listener of listeners) listener();
}

// `?still` freezes the clock and the transcript, for screenshots that match across presets.
const still = new URLSearchParams(location.search).has("still");

// Live transcription: each next line arrives word by word, then becomes final.
let lineIndex = startLines;
let wordIndex = 0;
setInterval(() => {
  if (still || state.listenStatus !== "inSession") return;
  const line = transcript[lineIndex % transcript.length];
  const words = line.text.split(" ");
  wordIndex = Math.min(words.length, wordIndex + 2);
  if (wordIndex < words.length) {
    set({ partial: { speaker: line.speaker, text: words.slice(0, wordIndex).join(" ") } });
    return;
  }
  set({ partial: null, lines: [...state.lines, line] });
  lineIndex += 1;
  wordIndex = 0;
}, 260);

setInterval(() => {
  if (!still && state.listenStatus === "inSession") set({ elapsed: state.elapsed + 1 });
}, 1000);

let streamTimer = 0;
function streamAnswer(question: string) {
  window.clearInterval(streamTimer);
  const answer = answerFor(question);
  set({ askVisible: true, ask: { status: "thinking", question, answer, shown: 0 } });
  window.setTimeout(() => {
    set({ ask: { ...state.ask, status: "streaming" } });
    streamTimer = window.setInterval(() => {
      const shown = Math.min(answer.length, state.ask.shown + 9);
      set({ ask: { ...state.ask, shown, status: shown === answer.length ? "done" : "streaming" } });
      if (shown === answer.length) window.clearInterval(streamTimer);
    }, 24);
  }, 1100);
}

let toastTimer = 0;
function toast(text: string) {
  window.clearTimeout(toastTimer);
  set({ toast: text });
  toastTimer = window.setTimeout(() => set({ toast: null }), 1600);
}

let hideTimer = 0;

const nextStatus: Record<ListenStatus, ListenStatus> = {
  beforeSession: "inSession",
  inSession: "paused",
  paused: "inSession",
  afterSession: "beforeSession",
};

const api = {
  events: {
    on(channel: "proto:state", listener: () => void) {
      if (channel !== "proto:state") return () => {};
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  },
  proto: { snapshot: () => state },
  listen: {
    changeSession(action: "toggle" | "done") {
      if (action === "done") {
        set({ listenStatus: "afterSession", partial: null, listenView: "insights", listenVisible: true });
        return;
      }
      const status = nextStatus[state.listenStatus];
      if (state.listenStatus === "afterSession") {
        lineIndex = 0;
        set({ listenStatus: status, lines: [], partial: null, elapsed: 0, listenView: "transcript" });
        return;
      }
      if (state.listenStatus === "beforeSession")
        set({ listenStatus: status, listenVisible: true, listenView: "transcript" });
      else set({ listenStatus: status, partial: null });
    },
    setWindowVisibility(visible: boolean) {
      set({ listenVisible: visible });
    },
    setView(view: MainState["listenView"]) {
      set({ listenView: view });
    },
    setAnalysisPreset(id: string) {
      if (analysisPresets.some((preset) => preset.id === id)) set({ analysisPreset: id });
    },
    sendQuestionFromSummary(text: string) {
      streamAnswer(text.replace(/^\S+\s/u, ""));
    },
    copy(what: "transcript" | "insights") {
      toast(what === "transcript" ? "Transcript copied" : "Insights copied");
    },
  },
  ask: {
    sendQuestion(text: string) {
      if (text.trim()) streamAnswer(text.trim());
    },
    toggle() {
      set({ askVisible: !state.askVisible });
    },
    close() {
      set({ askVisible: false });
    },
    newChat() {
      window.clearInterval(streamTimer);
      set({ ask: { status: "idle", question: "", answer: "", shown: 0 } });
    },
    interruptStream() {
      window.clearInterval(streamTimer);
      set({ ask: { ...state.ask, status: "done", answer: state.ask.answer.slice(0, state.ask.shown) } });
    },
    setUseScreenCapture(on: boolean) {
      set({ useScreen: on });
    },
    setModel(model: string) {
      set({ askModel: model });
    },
    copy() {
      toast("Answer copied");
    },
  },
  // Like main's settings window: it opens on hover over the dots, and closes a moment after the
  // pointer leaves both the dots and the window, unless a click pinned it open.
  settings: {
    show() {
      window.clearTimeout(hideTimer);
      set({ settingsVisible: true });
    },
    hide() {
      window.clearTimeout(hideTimer);
      hideTimer = window.setTimeout(() => {
        if (!state.settingsPinned) set({ settingsVisible: false });
      }, 300);
    },
    togglePinned() {
      window.clearTimeout(hideTimer);
      const pinned = !state.settingsPinned;
      set({ settingsPinned: pinned, settingsVisible: pinned });
    },
    toggleContentProtection() {
      set({ stealth: !state.stealth });
    },
    setListenModel(model: string) {
      set({ listenModel: model });
    },
    action(label: string) {
      toast(label);
    },
  },
  shortcuts: {
    toggleAllWindowsVisibility() {
      set({ windowsVisible: !state.windowsVisible });
    },
  },
};

export type FakeApi = typeof api;

declare global {
  interface Window {
    api: FakeApi;
  }
}

export function installFakeApi() {
  window.api = api;
}

const subscribe = (listener: () => void) => window.api.events.on("proto:state", listener);
const snapshot = () => window.api.proto.snapshot();

export function useMain(): MainState {
  return useSyncExternalStore(subscribe, snapshot);
}

export function formatElapsed(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}
