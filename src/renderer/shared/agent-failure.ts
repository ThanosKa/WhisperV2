import type { AgentFailureCode } from "@/shared/agent-contract";
import type { TranscriptionStop } from "@/shared/ipc-channels";
import type { AiUse } from "./ai-picker-state";

export type FailureAction =
  | "buy_credits"
  | "upgrade"
  | "new_chat"
  | "sign_in"
  | "retry";

export type FailureNotice = { text: string; action: FailureAction | null };

export const FAILURE_ACTION_LABELS = {
  buy_credits: "Buy Credits",
  upgrade: "Upgrade",
  new_chat: "New chat",
  sign_in: "Sign in",
  retry: "Retry",
} as const satisfies Record<FailureAction, string>;

const SEND_AGAIN: FailureNotice = {
  text: "Whisper could not get an answer. Send your question again.",
  action: "retry",
};

const ASK_NOTICES = {
  out_of_credits: { text: "You're out of Credits.", action: "buy_credits" },
  model_not_allowed: {
    text: "This model needs a paid plan.",
    action: "upgrade",
  },
  refusal: {
    text: "The model declined to answer. Try asking another way.",
    action: null,
  },
  loop_cap: {
    text: "This took too many steps. Try a narrower question.",
    action: null,
  },
  context_full: {
    text: "This chat is too long. Start a new chat to keep going.",
    action: "new_chat",
  },
  upstream: {
    text: "The AI service had a problem. Send your question again.",
    action: "retry",
  },
  network: {
    text: "Whisper could not reach the server. Send your question again.",
    action: "retry",
  },
  signed_out: { text: "Sign in to use Whisper.", action: "sign_in" },
  rejected: SEND_AGAIN,
  bad_response: SEND_AGAIN,
  cut_off: {
    text: "The answer reached its length limit and stopped early. Ask Whisper to continue.",
    action: null,
  },
} as const satisfies Record<AgentFailureCode, FailureNotice>;

export const askFailureNotice = (code: AgentFailureCode): FailureNotice =>
  ASK_NOTICES[code];

const MODELS_NOT_LOADED = "Whisper could not load the AI models.";

const LISTEN_MODELS_FAILURES = {
  out_of_credits: ASK_NOTICES.out_of_credits.text,
  model_not_allowed: ASK_NOTICES.model_not_allowed.text,
  signed_out: ASK_NOTICES.signed_out.text,
  network: "Whisper could not reach the server.",
  refusal: MODELS_NOT_LOADED,
  loop_cap: MODELS_NOT_LOADED,
  context_full: MODELS_NOT_LOADED,
  upstream: MODELS_NOT_LOADED,
  rejected: MODELS_NOT_LOADED,
  bad_response: MODELS_NOT_LOADED,
  cut_off: MODELS_NOT_LOADED,
} as const satisfies Record<AgentFailureCode, string>;

export const modelsFailureText = ({
  use,
  code,
}: {
  use: AiUse;
  code: AgentFailureCode;
}): string =>
  use === "ask" ? ASK_NOTICES[code].text : LISTEN_MODELS_FAILURES[code];

const INSIGHTS_RETRY: FailureNotice = {
  text: "Live insights could not update. Whisper tries again as the call goes on.",
  action: null,
};

const LISTEN_NOTICES = {
  out_of_credits: ASK_NOTICES.out_of_credits,
  model_not_allowed: ASK_NOTICES.model_not_allowed,
  signed_out: ASK_NOTICES.signed_out,
  context_full: {
    text: "This call is too long for live insights. Your transcript is still saved.",
    action: null,
  },
  refusal: INSIGHTS_RETRY,
  loop_cap: INSIGHTS_RETRY,
  upstream: INSIGHTS_RETRY,
  network: INSIGHTS_RETRY,
  rejected: INSIGHTS_RETRY,
  bad_response: INSIGHTS_RETRY,
  cut_off: INSIGHTS_RETRY,
} as const satisfies Record<AgentFailureCode, FailureNotice>;

export const listenFailureNotice = (code: AgentFailureCode): FailureNotice =>
  LISTEN_NOTICES[code];

const TRANSCRIPTION_STOPPED = {
  out_of_credits: {
    text: "Transcription stopped: out of Credits",
    action: "buy_credits",
  },
  daily_limit: {
    text: "Transcription stopped: you reached today's transcription limit. It resets tomorrow.",
    action: null,
  },
} as const satisfies Record<TranscriptionStop, FailureNotice>;

export const transcriptionStoppedNotice = (
  reason: TranscriptionStop,
): FailureNotice => TRANSCRIPTION_STOPPED[reason];
