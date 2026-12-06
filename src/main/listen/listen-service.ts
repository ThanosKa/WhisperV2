import { z } from "zod";
import type {
  AudioStreams,
  AudioStreamsEvents,
  StartResult,
  TranscriptEvent,
} from "./stt/audio-streams";
import type {
  AnalysisContext,
  SummaryService,
} from "./summary/summary-service";
import { userIdOf, type ReadCurrentUser } from "@/main/db/current-user";
import type { Repositories } from "@/main/db/create-repositories";
import type { SessionRow } from "@/main/db/repositories/session";
import {
  speakerOf,
  type Speaker,
  type TranscriptRow,
} from "./stt/stt-repository";
import type { Insight } from "./summary/insights-repository";
import type { LlmClient } from "@/main/llm/llm-client";
import type { SettingsService } from "@/main/settings/settings-service";
import type { Windows } from "@/main/window/window-manager";
import { logger } from "@/main/logger/logger";
import type { SessionId } from "@/shared/session-id";
import {
  ListenButtonTextSchema,
  type EventArgs,
  type EventChannel,
  type RecoveryAction,
} from "@/shared/ipc";
import type { ListenResult, StrandedSessionInfo } from "@/shared/ipc-types";
import { errorMessage } from "@/main/logger/errors";

const log = logger.child({ module: "ListenService" });

const STT_MAX_RETRY = 10;
const STT_RETRY_DELAY_MS = 300;

const ComprehensiveSummarySchema = z.object({
  title: z.string().nullish(),
  summary: z.string().nullish(),
  key_topics: z.unknown().optional(),
  action_items: z.unknown().optional(),
});

type ComprehensiveSummary = z.infer<typeof ComprehensiveSummarySchema>;

type AudioContent = { data: string; mimeType?: string | undefined };

const startRefusal = (result: Exclude<StartResult, { kind: "started" }>) => {
  switch (result.kind) {
    case "quotaExceeded":
      return `STT audio quota exceeded until ${result.resetAt}`;
    case "leaseLimit":
      return "STT lease refused: too many open leases";
    case "signedOut":
      return "STT lease refused: missing or expired session";
    case "failed":
      return `STT lease failed: ${result.reason}`;
  }
};

export type StrandedSession = {
  session: SessionRow;
  transcripts: TranscriptRow[];
  insights: Insight[];
};

export type ListenServiceDependencies = {
  createAudioStreams: (events: AudioStreamsEvents) => AudioStreams;
  summaryService: SummaryService;
  repositories: {
    session: Pick<
      Repositories["session"],
      | "findLatestUnfinishedListen"
      | "getOrCreateActive"
      | "touch"
      | "end"
      | "updateTitle"
    >;
    stt: Pick<
      Repositories["stt"],
      "getAllTranscriptsBySessionId" | "addTranscript"
    >;
    summary: Pick<
      Repositories["summary"],
      "getAllInsightsBySessionId" | "saveSummary"
    >;
  };
  settings: Pick<SettingsService, "getSettings">;
  llm: Pick<LlmClient, "chat">;
  windows: Pick<Windows, "send" | "setVisibility" | "isOpen">;
  currentUser: ReadCurrentUser;
};

export type ListenService = ReturnType<typeof createListenService>;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function createListenService({
  createAudioStreams,
  summaryService,
  repositories,
  settings,
  llm,
  windows,
  currentUser,
}: ListenServiceDependencies) {
  let currentSessionId: SessionId | null = null;
  let isInitializingSession = false;
  let strandedSession: StrandedSession | null = null;

  const sendToListen = <C extends EventChannel>({
    channel,
    args,
  }: {
    channel: C;
    args: EventArgs[C];
  }): void => {
    windows.send({ window: "listen", channel, args });
  };

  async function findStrandedSession(): Promise<StrandedSession | null> {
    try {
      const uid = userIdOf(currentUser());
      if (!uid) {
        log.info("Recovery: no user, skipping check");
        return null;
      }

      const session = repositories.session.findLatestUnfinishedListen({
        userId: uid,
      });
      if (!session) {
        log.info({ uid }, "Recovery: no unfinished sessions");
        return null;
      }

      const transcripts = repositories.stt.getAllTranscriptsBySessionId(
        session.id,
      );
      if (transcripts.length === 0) {
        log.info(
          { uid, sessionId: session.id },
          "Recovery: session found but no transcripts",
        );
        return null;
      }

      const insights = repositories.summary.getAllInsightsBySessionId(
        session.id,
      );

      log.info(
        {
          uid,
          sessionId: session.id,
          transcripts: transcripts.length,
          insightRounds: insights.length,
        },
        "Recovery: found stranded session",
      );
      return { session, transcripts, insights };
    } catch (err) {
      log.error({ err }, "Recovery: failed to look for a stranded session");
      return null;
    }
  }

  function notifyHeaderOfStrandedSession(session: SessionRow): void {
    windows.send({
      window: "header",
      channel: "listen:stranded-session-detected",
      args: [
        {
          id: session.id,
          title: session.title || "Untitled Session",
          started_at: session.started_at,
        },
      ],
    });
  }

  async function handleTranscriptionComplete({
    speaker,
    text,
  }: {
    speaker: Speaker;
    text: string;
  }): Promise<void> {
    const trimmedText = text.trim();
    const sessionId = currentSessionId;
    if (trimmedText.length < 3) {
      log.info(
        { sessionId, speaker, chars: trimmedText.length },
        "Skipping very short transcription",
      );
      return;
    }

    log.info(
      { sessionId, speaker, chars: trimmedText.length },
      "Forwarding meaningful utterance",
    );
    saveConversationTurn({ speaker, transcription: trimmedText });
    void summaryService.addConversationTurn({ speaker, text: trimmedText });
  }

  async function handleSttQuotaExceeded(resetAt: string): Promise<void> {
    log.info({ sessionId: currentSessionId, resetAt }, "STT quota exceeded");

    sendToListen({
      channel: "change-listen-capture-state",
      args: [{ status: "stop" }],
    });

    try {
      await audioStreams.stop();
    } catch (err) {
      log.error(
        { err, sessionId: currentSessionId },
        "Failed to stop audio on quota exceeded",
      );
    }

    windows.send({
      window: "header",
      channel: "stt:quotaExceeded",
      args: [{ resetAt }],
    });
    windows.send({
      window: "header",
      channel: "listen:changeSessionResult",
      args: [
        {
          success: false,
          nextStatus: "beforeSession",
          error: "STT_AUDIO_QUOTA_EXCEEDED",
        },
      ],
    });

    windows.send({
      window: "listen",
      channel: "stt:quotaExceeded",
      args: [{ resetAt }],
    });
    windows.send({
      window: "listen",
      channel: "session-state-changed",
      args: [{ isActive: false, mode: "quotaExceeded" }],
    });
  }

  function saveConversationTurn({
    speaker,
    transcription,
  }: {
    speaker: Speaker;
    transcription: string;
  }): void {
    if (!currentSessionId) {
      log.error({ speaker }, "Cannot save turn: no active session id");
      return;
    }
    if (transcription.trim() === "") return;

    try {
      repositories.session.touch(currentSessionId);
      repositories.stt.addTranscript({
        sessionId: currentSessionId,
        speaker,
        text: transcription.trim(),
      });
      log.info({ sessionId: currentSessionId, speaker }, "Saved transcript");
    } catch (error) {
      log.error(
        { err: error, sessionId: currentSessionId },
        "Failed to save transcript",
      );
    }
  }

  async function initializeNewSession(): Promise<boolean> {
    try {
      currentSessionId = repositories.session.getOrCreateActive({
        userId: userIdOf(currentUser()),
        requestedType: "listen",
      });
      log.info({ sessionId: currentSessionId }, "Listen session ensured");

      summaryService.setSessionId({ sessionId: currentSessionId });
      summaryService.resetConversationHistory();

      try {
        const currentSettings = await settings.getSettings();
        await summaryService.setAnalysisPreset({
          presetId: currentSettings.analysisPresetId || "meetings",
        });
      } catch (e) {
        log.warn(
          { err: e, sessionId: currentSessionId },
          "Failed to apply saved analysis preset",
        );
      }

      log.info(
        { sessionId: currentSessionId },
        "New conversation session started",
      );
      return true;
    } catch (error) {
      log.error({ err: error }, "Failed to initialize new session in DB");
      currentSessionId = null;
      return false;
    }
  }

  async function connectSttWithRetry({
    failure,
  }: {
    failure: string;
  }): Promise<void> {
    for (let attempt = 1; attempt <= STT_MAX_RETRY; attempt++) {
      const result = await audioStreams.start();
      if (result.kind === "started") return;
      log.warn(
        {
          refusal: startRefusal(result),
          attempt,
          sessionId: currentSessionId,
        },
        "STT connection attempt failed",
      );
      if (result.kind === "quotaExceeded") {
        await handleSttQuotaExceeded(result.resetAt);
        break;
      }
      if (attempt < STT_MAX_RETRY) {
        await sleep(STT_RETRY_DELAY_MS);
      }
    }
    throw new Error(failure);
  }

  async function initializeSession(): Promise<boolean> {
    if (isInitializingSession) {
      log.info("Session initialization already in progress");
      return false;
    }

    isInitializingSession = true;
    try {
      const sessionInitialized = await initializeNewSession();
      if (!sessionInitialized) {
        throw new Error("Failed to initialize database session");
      }

      await connectSttWithRetry({
        failure: "STT init failed after retries",
      });
      log.info({ sessionId: currentSessionId }, "Listen service initialized");

      sendToListen({
        channel: "change-listen-capture-state",
        args: [{ status: "start" }],
      });
      return true;
    } catch (error) {
      log.error(
        { err: error, sessionId: currentSessionId },
        "Failed to initialize listen service",
      );
      return false;
    } finally {
      isInitializingSession = false;
    }
  }

  async function closeSession(): Promise<void> {
    sendToListen({
      channel: "change-listen-capture-state",
      args: [{ status: "stop" }],
    });
    await audioStreams.stop();

    if (currentSessionId) {
      const endedSessionId = currentSessionId;
      repositories.session.end(endedSessionId);
      log.info({ sessionId: endedSessionId }, "Session ended");

      void generateAndSaveComprehensiveSummary(endedSessionId);
    }

    currentSessionId = null;
    log.info("Listen service session closed");
  }

  function pauseSession(): void {
    sendToListen({
      channel: "change-listen-capture-state",
      args: [{ status: "stop" }],
    });
    try {
      audioStreams.stopSystemAudio();
    } catch (error) {
      log.error(
        { err: error, sessionId: currentSessionId },
        "Failed to pause listen session",
      );
      return;
    }
    log.info({ sessionId: currentSessionId }, "Session paused (not ended)");
  }

  function resumeSession(): void {
    sendToListen({
      channel: "change-listen-capture-state",
      args: [{ status: "start" }],
    });
  }

  async function generateAndSaveComprehensiveSummary(
    sessionId: SessionId,
  ): Promise<void> {
    try {
      log.info(
        { sessionId },
        "Looking for transcripts for comprehensive summary",
      );
      const allTranscripts =
        repositories.stt.getAllTranscriptsBySessionId(sessionId);
      log.info(
        { sessionId, transcripts: allTranscripts.length },
        "Found transcripts for comprehensive summary",
      );

      if (allTranscripts.length === 0) {
        log.info(
          { sessionId },
          "No transcripts found for comprehensive summary",
        );
        return;
      }

      const fullTranscript = allTranscripts
        .map((t) => `${t.speaker || "Unknown"}: ${t.text || ""}`.trim())
        .join("\n");
      if (!fullTranscript.trim()) {
        log.info({ sessionId }, "Empty transcript for comprehensive summary");
        return;
      }

      log.info({ sessionId }, "Generating comprehensive summary");
      const completion = await llm.chat({
        profile: "comprehensive_summary",
        userContent: "",
        context: { transcript: fullTranscript },
      });
      const responseText = completion.content.trim();

      let summaryData: ComprehensiveSummary;
      try {
        const jsonString =
          responseText.match(/```(?:json)?\s*(\{[\s\S]*?\})\s*```/i)?.[1] ??
          responseText;
        summaryData = ComprehensiveSummarySchema.parse(JSON.parse(jsonString));
      } catch (parseError) {
        log.warn(
          { err: parseError, sessionId },
          "Failed to parse comprehensive summary JSON",
        );
        summaryData = {
          title: `Meeting Summary - ${new Date().toLocaleDateString()}`,
          summary: `Meeting transcript analysis completed. ${allTranscripts.length} conversation turns recorded.`,
          key_topics: ["Meeting recorded"],
          action_items: [],
        };
      }

      await repositories.summary.saveSummary({
        sessionId,
        tldr: summaryData.summary,
        text: responseText,
        bullet_json: JSON.stringify(summaryData.key_topics || []),
        action_json: JSON.stringify(summaryData.action_items || []),
        model: "comprehensive_summary",
      });
      log.info(
        { sessionId, profile: "comprehensive_summary" },
        "Comprehensive summary saved",
      );

      if (summaryData.title && summaryData.title !== "Meeting Summary") {
        try {
          repositories.session.updateTitle({
            id: sessionId,
            title: summaryData.title,
          });
          log.info(
            {
              sessionId,
              title: summaryData.title,
              profile: "comprehensive_summary",
            },
            "Session title updated",
          );
        } catch (titleError) {
          log.warn(
            { err: titleError, sessionId },
            "Could not update session title",
          );
        }
      }
    } catch (err) {
      log.warn(
        { err, sessionId },
        "Failed to generate and save comprehensive summary",
      );
    }
  }

  async function resumeStrandedSession(
    stranded: StrandedSession,
  ): Promise<{ success: true }> {
    const { session, transcripts, insights } = stranded;

    currentSessionId = session.id;
    summaryService.setSessionId({ sessionId: session.id });

    summaryService.hydrateConversation({ transcripts });

    const latestInsight = insights.at(-1);
    if (latestInsight) {
      log.info(
        {
          sessionId: session.id,
          summaryPoints: latestInsight.payload.summary.length,
          actions: latestInsight.payload.actions.length,
        },
        "Recovery: hydrating insights",
      );
      summaryService.hydrateInsights({ payload: latestInsight.payload });
    } else {
      log.info({ sessionId: session.id }, "Recovery: no insights to hydrate");
    }

    if (transcripts.length > 0 && windows.isOpen({ window: "listen" })) {
      log.info(
        { sessionId: session.id, transcripts: transcripts.length },
        "Recovery: sending transcripts to UI",
      );
      transcripts.forEach((t) => {
        sendToListen({
          channel: "stt-update",
          args: [
            {
              speaker: t.speaker,
              text: t.text,
              isFinal: true,
              isPartial: false,
            },
          ],
        });
      });
      setTimeout(
        () => sendToListen({ channel: "force-height-recalc", args: [] }),
        200,
      );
    }

    if (transcripts.length > 0) {
      const history = transcripts.map((t) => ({
        speaker: t.speaker,
        text: t.text,
      }));
      sendToListen({
        channel: "listen:sync-conversation-history",
        args: [history],
      });
    }

    log.info(
      {
        sessionId: session.id,
        transcripts: transcripts.length,
        insightRounds: insights.length,
      },
      "Resumed stranded session",
    );

    strandedSession = null;

    await connectSttWithRetry({
      failure: "STT resume failed after retries",
    });

    const hasListenWindow = windows.isOpen({ window: "listen" });
    if (insights.length > 0 && hasListenWindow) {
      log.info(
        { sessionId: session.id, insightRounds: insights.length },
        "Recovery: sending insight rounds to UI",
      );
      [...insights].reverse().forEach((insight) => {
        sendToListen({
          channel: "summary-update",
          args: [
            {
              ...insight.payload,
              presetId: summaryService.getCurrentContext().selectedPresetId,
            },
          ],
        });
      });
    } else {
      log.info(
        {
          sessionId: session.id,
          insightRounds: insights.length,
          hasWindow: hasListenWindow,
        },
        "Recovery: not sending insights",
      );
    }

    sendToListen({
      channel: "change-listen-capture-state",
      args: [{ status: "start" }],
    });
    sendToListen({
      channel: "session-state-changed",
      args: [{ isActive: true, mode: "resume" }],
    });
    windows.setVisibility({ window: "listen", visible: true });
    windows.send({
      window: "header",
      channel: "listen:changeSessionResult",
      args: [{ success: true, nextStatus: "inSession" }],
    });

    return { success: true };
  }

  function finalizeStrandedSession(stranded: StrandedSession): ListenResult {
    const sessionId = stranded.session.id;
    log.info({ sessionId }, "Finalizing stranded session in the background");

    strandedSession = null;

    void (async () => {
      await generateAndSaveComprehensiveSummary(sessionId);
      try {
        repositories.session.end(sessionId);
        log.info({ sessionId }, "Finalized stranded session");
      } catch (err) {
        log.error(
          { err, sessionId },
          "Failed to mark stranded session as ended",
        );
      }
    })();

    return { success: true };
  }

  function outcomeOf<Args extends unknown[]>({
    run,
    successMessage,
    failureMessage,
  }: {
    run: (...args: Args) => Promise<ListenResult | void>;
    successMessage: string | null;
    failureMessage: string;
  }): (...args: Args) => Promise<ListenResult> {
    return async (...args: Args) => {
      try {
        const result = await run(...args);
        if (successMessage)
          log.info({ sessionId: currentSessionId }, successMessage);
        return result ? result : { success: true };
      } catch (e) {
        log.error({ err: e, sessionId: currentSessionId }, failureMessage);
        return { success: false, error: errorMessage(e) };
      }
    };
  }

  function handleTranscript(event: TranscriptEvent): void {
    const speaker = speakerOf[event.stream];
    switch (event.kind) {
      case "partial":
        sendToListen({
          channel: "stt-update",
          args: [
            {
              speaker,
              text: event.text,
              isPartial: true,
              isFinal: false,
              timestamp: Date.now(),
            },
          ],
        });
        return;
      case "final":
        void handleTranscriptionComplete({ speaker, text: event.text });
        if (!event.shown) return;
        sendToListen({
          channel: "stt-update",
          args: [
            {
              speaker,
              text: event.text,
              isPartial: false,
              isFinal: true,
              timestamp: Date.now(),
            },
          ],
        });
        return;
    }
  }

  const audioStreams = createAudioStreams({
    onTranscript: handleTranscript,
    onSystemAudio: (data) =>
      sendToListen({ channel: "system-audio-data", args: [{ data }] }),
    onQuotaExceeded: (resetAt) => {
      void handleSttQuotaExceeded(resetAt);
    },
  });
  log.info("Service created");

  return {
    async bootstrapRecovery(): Promise<void> {
      log.info("Recovery: bootstrap starting");
      strandedSession = await findStrandedSession();
      if (strandedSession) {
        log.info(
          { sessionId: strandedSession.session.id },
          "Recovery: notifying header",
        );
        notifyHeaderOfStrandedSession(strandedSession.session);
      }
    },

    getStrandedSessionInfo(): StrandedSessionInfo | null {
      if (!strandedSession) return null;
      const { id, title, started_at } = strandedSession.session;
      return { id, title: title || "Untitled Session", started_at };
    },

    async handleRecoveryAction({
      action,
      sessionId,
    }: {
      action: RecoveryAction;
      sessionId: string;
    }): Promise<ListenResult> {
      const stranded = strandedSession;
      if (!stranded || stranded.session.id !== sessionId) {
        log.warn(
          { expectedSessionId: stranded?.session.id, sessionId, action },
          "Recovery action session mismatch",
        );
        return { success: false, error: "Session mismatch" };
      }

      try {
        switch (action) {
          case "resume":
            return await resumeStrandedSession(stranded);
          case "finalize":
            return finalizeStrandedSession(stranded);
        }
      } catch (err) {
        log.error({ err, sessionId, action }, "Recovery action failed");
        return { success: false, error: errorMessage(err) };
      }
    },

    async handleListenRequest(listenButtonText: string): Promise<void> {
      const sendResultToHeader = (
        result: EventArgs["listen:changeSessionResult"][0],
      ) => {
        windows.send({
          window: "header",
          channel: "listen:changeSessionResult",
          args: [result],
        });
      };
      const sendSessionState = (
        state: EventArgs["session-state-changed"][0],
      ) => {
        windows.send({
          window: "listen",
          channel: "session-state-changed",
          args: [state],
        });
      };

      try {
        const button = ListenButtonTextSchema.safeParse(listenButtonText);
        if (!button.success)
          throw new Error(
            `[ListenService] unknown listenButtonText: ${listenButtonText}`,
          );
        switch (button.data) {
          case "Listen": {
            log.info(
              { sessionId: currentSessionId },
              'changeSession to "Listen"',
            );

            if (strandedSession) {
              log.info(
                { strandedSessionId: strandedSession.session.id },
                "Blocking Listen: stranded session must be resolved",
              );
              notifyHeaderOfStrandedSession(strandedSession.session);
              sendResultToHeader({
                success: false,
                nextStatus: "beforeSession",
              });
              return;
            }

            if (audioStreams.isListening()) {
              windows.setVisibility({ window: "listen", visible: true });
              setTimeout(() => {
                try {
                  sendToListen({
                    channel: "listen:sync-conversation-history",
                    args: [summaryService.getConversationHistory()],
                  });
                } catch (e) {
                  log.warn(
                    { err: e, sessionId: currentSessionId },
                    "Failed to sync conversation history",
                  );
                }
              }, 100);
              sendSessionState({ isActive: true, mode: "start" });
            } else if (await initializeSession()) {
              windows.setVisibility({ window: "listen", visible: true });
              sendSessionState({ isActive: true, mode: "start" });
            } else {
              sendResultToHeader({
                success: false,
                nextStatus: "beforeSession",
              });
              return;
            }
            sendResultToHeader({ success: true, nextStatus: "inSession" });
            return;
          }

          case "Stop":
            log.info(
              { sessionId: currentSessionId },
              'changeSession to "Stop"',
            );
            pauseSession();
            sendSessionState({ isActive: false, mode: "pause" });
            sendResultToHeader({ success: true, nextStatus: "paused" });
            return;

          case "Resume":
            log.info(
              { sessionId: currentSessionId },
              'changeSession to "Resume"',
            );
            resumeSession();
            sendSessionState({ isActive: true, mode: "resume" });
            sendResultToHeader({ success: true, nextStatus: "inSession" });
            return;

          case "Done":
            log.info(
              { sessionId: currentSessionId },
              'changeSession to "Done"',
            );
            try {
              await closeSession();
            } catch (error) {
              log.error(
                { err: error, sessionId: currentSessionId },
                "Failed to close listen session",
              );
            }
            windows.setVisibility({ window: "listen", visible: false });
            sendSessionState({ isActive: false, mode: "end" });
            summaryService.resetConversationHistory();
            sendResultToHeader({ success: true, nextStatus: "beforeSession" });
            return;
        }
      } catch (error) {
        log.error(
          { err: error, sessionId: currentSessionId, listenButtonText },
          "Listen request failed",
        );
        sendResultToHeader({ success: false });
        throw error;
      }
    },

    handleSendMicAudioContent: outcomeOf({
      run: async ({ data }: AudioContent) =>
        audioStreams.sendAudio({ stream: "me", data }),
      successMessage: null,
      failureMessage: "Error sending user audio",
    }),

    async handleSendSystemAudioContent({
      data,
    }: AudioContent): Promise<{ success: true }> {
      audioStreams.sendAudio({ stream: "them", data });
      sendToListen({ channel: "system-audio-data", args: [{ data }] });
      return { success: true };
    },

    handleStartMacosAudio: outcomeOf({
      run: async () => {
        if (process.platform !== "darwin") {
          return {
            success: false,
            error: "macOS audio capture only available on macOS",
          };
        }
        await audioStreams.startSystemAudio();
        return { success: true, error: null };
      },
      successMessage: "macOS audio capture started",
      failureMessage: "Error starting macOS audio capture",
    }),

    handleStopMacosAudio: outcomeOf({
      run: async () => audioStreams.stopSystemAudio(),
      successMessage: "macOS audio capture stopped",
      failureMessage: "Error stopping macOS audio capture",
    }),

    isSessionActive(): boolean {
      return audioStreams.isListening();
    },

    setAnalysisPreset({ presetId }: { presetId: string | null }) {
      return summaryService.setAnalysisPreset({ presetId });
    },

    async stopAudioCapture(): Promise<void> {
      try {
        sendToListen({
          channel: "change-listen-capture-state",
          args: [{ status: "stop" }],
        });
        await audioStreams.stop();
      } catch (err) {
        log.error(
          { err, sessionId: currentSessionId },
          "Failed to stop audio capture",
        );
      }
    },

    getCurrentSessionData() {
      return {
        sessionId: currentSessionId,
        conversationHistory: summaryService.getConversationHistory(),
        totalTexts: summaryService.getConversationHistory().length,
        analysisData: summaryService.getCurrentAnalysisData(),
      };
    },

    getConversationHistory(): string[] {
      return summaryService.getConversationHistory();
    },

    getAnalysisContext(): AnalysisContext {
      return summaryService.getCurrentContext();
    },
  };
}
