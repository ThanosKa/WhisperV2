"use client";

import * as React from "react";
import {
  DEFAULT_ROLE_PRESET_ID,
  rolePresets,
  profile,
  sessions as seedSessions,
  type Session,
} from "./data";

export type SettingsTab = "profile" | "privacy";

export type Route =
  | { screen: "activity" }
  | { screen: "session"; id: string }
  | { screen: "personalize" }
  | { screen: "settings"; tab: SettingsTab };

export type WhisperState = {
  sessions: Session[];
  /** The custom instructions saved per role preset, added after the preset's own prompt. */
  instructions: Record<string, string>;
  /** The role preset Whisper listens with. */
  activePresetId: string;
  /** Send error reports to Whisper (Settings, Data & Privacy). */
  errorReports: boolean;
  displayName: string;
};

type Action =
  | { type: "rename"; id: string; title: string }
  | { type: "delete"; id: string }
  | { type: "save-instructions"; presetId: string; text: string }
  | { type: "reset-instructions"; presetId: string }
  | { type: "activate-preset"; presetId: string }
  | { type: "error-reports"; on: boolean }
  | { type: "display-name"; name: string };

function reducer(state: WhisperState, action: Action): WhisperState {
  switch (action.type) {
    case "rename":
      return {
        ...state,
        sessions: state.sessions.map((s) =>
          s.id === action.id ? { ...s, title: action.title } : s,
        ),
      };
    case "delete":
      return {
        ...state,
        sessions: state.sessions.filter((s) => s.id !== action.id),
      };
    case "save-instructions":
      return {
        ...state,
        instructions: { ...state.instructions, [action.presetId]: action.text },
      };
    case "reset-instructions": {
      const { [action.presetId]: _removed, ...rest } = state.instructions;
      return { ...state, instructions: rest };
    }
    case "activate-preset":
      return { ...state, activePresetId: action.presetId };
    case "error-reports":
      return { ...state, errorReports: action.on };
    case "display-name":
      return { ...state, displayName: action.name };
  }
}

const initialState: WhisperState = {
  sessions: seedSessions,
  instructions: {
    sales: "Keep answers under three sentences. Always name the next step.",
  },
  activePresetId: DEFAULT_ROLE_PRESET_ID,
  errorReports: true,
  displayName: profile.displayName,
};

type WhisperContextValue = {
  state: WhisperState;
  route: Route;
  navigate: (route: Route) => void;
  renameSession: (id: string, title: string) => void;
  deleteSession: (id: string) => void;
  saveInstructions: (presetId: string, text: string) => void;
  resetInstructions: (presetId: string) => void;
  activatePreset: (presetId: string) => void;
  setErrorReports: (on: boolean) => void;
  setDisplayName: (name: string) => void;
};

const WhisperContext = React.createContext<WhisperContextValue | null>(null);

export function useWhisper() {
  const value = React.useContext(WhisperContext);
  if (!value) throw new Error("useWhisper needs a WhisperProvider");
  return value;
}

export function useWhisperState() {
  return React.useReducer(reducer, initialState);
}

export function WhisperProvider({
  store,
  route,
  navigate,
  children,
}: {
  store: ReturnType<typeof useWhisperState>;
  route: Route;
  navigate: (route: Route) => void;
  children: React.ReactNode;
}) {
  const [state, dispatch] = store;
  const value: WhisperContextValue = {
    state,
    route,
    navigate,
    renameSession: (id, title) => dispatch({ type: "rename", id, title }),
    deleteSession: (id) => dispatch({ type: "delete", id }),
    saveInstructions: (presetId, text) =>
      dispatch({ type: "save-instructions", presetId, text }),
    resetInstructions: (presetId) =>
      dispatch({ type: "reset-instructions", presetId }),
    activatePreset: (presetId) =>
      dispatch({ type: "activate-preset", presetId }),
    setErrorReports: (on) => dispatch({ type: "error-reports", on }),
    setDisplayName: (name) => dispatch({ type: "display-name", name }),
  };
  return <WhisperContext value={value}>{children}</WhisperContext>;
}

export const presetTitle = (id: string) =>
  rolePresets.find((p) => p.id === id)?.title ?? id;

export function routeToSearch(route: Route, params: URLSearchParams) {
  params.set("screen", route.screen);
  params.delete("id");
  params.delete("tab");
  if (route.screen === "session") params.set("id", route.id);
  if (route.screen === "settings") params.set("tab", route.tab);
}

export function routeFromSearch(params: URLSearchParams): Route {
  switch (params.get("screen")) {
    case "session": {
      const id = params.get("id");
      return id ? { screen: "session", id } : { screen: "activity" };
    }
    case "personalize":
      return { screen: "personalize" };
    case "settings":
      return {
        screen: "settings",
        tab: params.get("tab") === "privacy" ? "privacy" : "profile",
      };
    default:
      return { screen: "activity" };
  }
}
