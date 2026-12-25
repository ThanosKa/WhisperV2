const { edit } = require("../lib/edit");

module.exports = function deleteDeadMainCode() {
  edit({
    id: "D-IPC-12",
    file: "src/preload/preload.ts",
    changes: [
      [`    isWindows: process.platform === "win32",\n`, ""],
      [`    platform: process.platform,\n`, ""],
    ],
  });

  edit({
    id: "D-IPC-17",
    file: "src/main/listen/listen-service.ts",
    changes: [
      [`  let isRecoveryDismissed = false;\n`, ""],
      [
        `    strandedSession = null;
    isRecoveryDismissed = false;

    await connectSttWithRetry({`,
        `    strandedSession = null;

    await connectSttWithRetry({`,
      ],
      [
        `    strandedSession = null;
    isRecoveryDismissed = false;

    void (async () => {`,
        `    strandedSession = null;

    void (async () => {`,
      ],
      [
        `      if (strandedSession && !isRecoveryDismissed) {
        log.info(
          { sessionId: strandedSession.session.id },
          "Recovery: notifying header",`,
        `      if (strandedSession) {
        log.info(
          { sessionId: strandedSession.session.id },
          "Recovery: notifying header",`,
      ],
      [
        `      action: RecoveryAction | "dismiss";`,
        `      action: RecoveryAction;`,
      ],
      [
        `          case "dismiss":
            isRecoveryDismissed = true;
            strandedSession = null;
            return { success: true };
`,
        "",
      ],
      [
        `            if (strandedSession && !isRecoveryDismissed) {
              log.info(
                { strandedSessionId: strandedSession.session.id },`,
        `            if (strandedSession) {
              log.info(
                { strandedSessionId: strandedSession.session.id },`,
      ],
    ],
  });
  edit({
    id: "D-IPC-17",
    file: "tests/integration/listen/crash-recovery.test.ts",
    changes: [
      [
        `describe("dismiss", () => {
  test("frees Listen for a new session, and the session is offered again at the next start", async () => {
    const sessionId = leaveSessionOpen();
    await w.listenService.bootstrapRecovery();

    const result = await w.listenService.handleRecoveryAction({
      action: "dismiss",
      sessionId,
    });

    expect(result).toEqual({ success: true });
    expect(w.listenService.getStrandedSessionInfo()).toBeNull();
    expect(w.repositories.session.getById(sessionId)?.ended_at).toBeNull();
    await w.listenService.handleListenRequest("Listen");
    expect(lastResult()).toEqual({ success: true, nextStatus: "inSession" });

    await restartApp();
    await w.listenService.bootstrapRecovery();
    expect(w.listenService.getStrandedSessionInfo()).toMatchObject({
      id: sessionId,
    });
  });
});

`,
        "",
      ],
      [
        `  const result = await w.listenService.handleRecoveryAction({
    action: "dismiss",
    sessionId: "other-session",
  });`,
        `  const result = await w.listenService.handleRecoveryAction({
    action: "finalize",
    sessionId: "other-session",
  });`,
      ],
    ],
  });

  edit({
    id: "D-MAIN-06",
    file: "src/main/listen/listen-service.ts",
    changes: [
      [
        `      await sttService.closeSessions();
      sttService.stopMacOSAudioCapture();
    } catch (err) {`,
        `      await sttService.closeSessions();
    } catch (err) {`,
      ],
      [
        `    await sttService.closeSessions();
    sttService.stopMacOSAudioCapture();

    if (currentSessionId) {`,
        `    await sttService.closeSessions();

    if (currentSessionId) {`,
      ],
      [
        `        await sttService.closeSessions();
        sttService.stopMacOSAudioCapture();
      } catch (err) {`,
        `        await sttService.closeSessions();
      } catch (err) {`,
      ],
    ],
  });

  edit({
    id: "D-MAIN-01",
    file: "src/main/config/env.ts",
    changes: [[`  OPENAI_TRANSCRIBE_LANG: z.string().optional(),\n`, ""]],
  });
  edit({
    id: "D-MAIN-01",
    file: "src/main/index.ts",
    changes: [[`        languageOverride: env.OPENAI_TRANSCRIBE_LANG,\n`, ""]],
  });
  edit({
    id: "D-MAIN-01",
    file: ".env.example",
    changes: [
      [
        `# Optional: transcription language override (defaults to en)
OPENAI_TRANSCRIBE_LANG=en

`,
        "",
      ],
    ],
  });
  edit({
    id: "D-MAIN-01",
    file: "tests/unit/config/env.test.ts",
    changes: [
      [`        OPENAI_TRANSCRIBE_LANG: "el",\n        PATH`, `        PATH`],
      [`      OPENAI_TRANSCRIBE_LANG: "el",\n`, ""],
      [
        `        SONIOX_WS_URL: "",
        OPENAI_TRANSCRIBE_LANG: "",
`,
        `        SONIOX_WS_URL: "",
`,
      ],
    ],
  });
  edit({
    id: "D-MAIN-02",
    file: "src/main/listen/stt/stt-service.ts",
    changes: [
      [`  languageOverride: string | undefined;\n`, ""],
      [`  maxUtteranceChars,\n  languageOverride,\n`, `  maxUtteranceChars,\n`],
      [
        `const effectiveLanguage = languageOverride || language || "en";`,
        `const effectiveLanguage = language || "en";`,
      ],
    ],
  });
  edit({
    id: "D-MAIN-02",
    file: "tests/support/listen-setup.ts",
    changes: [[`        languageOverride: undefined,\n`, ""]],
  });
  edit({
    id: "D-MAIN-02",
    file: "tests/unit/listen/stt-service.test.ts",
    changes: [[`    languageOverride: undefined,\n`, ""]],
  });

  edit({
    id: "D-MAIN-04",
    file: "src/main/config/config.ts",
    changes: [
      [`  utteranceSilenceMs: z.number(),\n`, ""],
      [`  utteranceSilenceMs: 800,\n`, ""],
    ],
  });
  edit({
    id: "D-MAIN-04",
    file: "tests/unit/config/config.test.ts",
    changes: [[`  utteranceSilenceMs: 800,\n`, ""]],
  });
  edit({
    id: "D-MAIN-05",
    file: "src/main/config/config.ts",
    changes: [
      [
        `
  set<K extends keyof Settings>({
    key,
    value,
  }: {
    key: K;
    value: Settings[K];
  }): void {
    this.config[key] = value;
  }
`,
        "",
      ],
    ],
  });

  edit({
    id: "D-MAIN-10",
    file: "src/main/listen/summary/summary-service.ts",
    changes: [
      [`  rawLLMOutput?: unknown;\n`, ""],
      [`    rawLLMOutput: null,\n`, ""],
      [`  structuredData.rawLLMOutput = jsonData;\n`, ""],
      [
        `type AnalysisRound = {
  timestamp: number;
  data: AnalysisResult;
  conversationLength: number;
};`,
        `type AnalysisRound = {
  data: AnalysisResult;
};`,
      ],
      [
        `      analysisHistory.push({
        timestamp: Date.now(),
        data: structuredData,
        conversationLength: conversationTexts.length,
      });`,
        `      analysisHistory.push({ data: structuredData });`,
      ],
    ],
  });

  edit({
    id: "D-MAIN-14",
    file: "src/main/listen/stt/soniox-stream.ts",
    changes: [
      [
        `      errorType: string | undefined;
      message: string | undefined;
    }`,
        `      errorType: string | undefined;
    }`,
      ],
      [
        `function endingOfError({
  errorCode,
  errorType,
  errorMessage,
}: {
  errorCode: number;
  errorType: string | undefined;
  errorMessage: string | undefined;
}): StreamEnding {
  if (errorType === LEASE_EXPIRED_ERROR) return { kind: "leaseExpired" };
  return { kind: "refused", errorCode, errorType, message: errorMessage };
}`,
        `function endingOfError({
  errorCode,
  errorType,
}: {
  errorCode: number;
  errorType: string | undefined;
}): StreamEnding {
  if (errorType === LEASE_EXPIRED_ERROR) return { kind: "leaseExpired" };
  return { kind: "refused", errorCode, errorType };
}`,
      ],
      [
        `        const errorEnding = endingOfError({
          errorCode: message.error_code,
          errorType: message.error_type,
          errorMessage: message.error_message,
        });`,
        `        const errorEnding = endingOfError({
          errorCode: message.error_code,
          errorType: message.error_type,
        });`,
      ],
    ],
  });

  edit({
    id: "D-MAIN-15",
    file: "src/main/listen/stt/lease-client.ts",
    changes: [
      [
        `const QuotaStatusSchema = z.object({
  audioSecondsUsed: z.number(),
  audioSecondsRemaining: z.number(),
  audioSecondsLimit: z.number(),
  resetAt: z.string(),
});`,
        `const QuotaStatusSchema = z.object({
  audioSecondsRemaining: z.number(),
});`,
      ],
      [`  expiresAt: z.string(),\n  keys:`, `  keys:`],
    ],
  });

  edit({
    id: "D-MAIN-16",
    file: "src/shared/ipc-types.ts",
    changes: [[`  "manualScreenshot",\n`, ""]],
  });
  edit({
    id: "D-MAIN-16",
    file: "src/main/shortcuts/shortcuts-service.ts",
    changes: [
      [`  manualScreenshot: \`\${MODIFIER}+Shift+S\`,\n`, ""],
      [
        `    manualScreenshot: () => {
      void windows.executeJavaScript({
        window: "header",
        code: "window.captureManualScreenshot && window.captureManualScreenshot();",
      });
    },
`,
        "",
      ],
      [`    | "send"\n    | "executeJavaScript"\n`, `    | "send"\n`],
    ],
  });
  edit({
    id: "D-MAIN-16",
    file: "src/main/settings/settings-service.ts",
    changes: [[`  manualScreenshot: "Cmd+Shift+S",\n`, ""]],
  });
  edit({
    id: "D-MAIN-16",
    file: "tests/unit/shortcuts/shortcuts-service.test.ts",
    changes: [
      [`  "CommandOrControl+Shift+S",\n`, ""],
      [`      manualScreenshot: "CommandOrControl+Shift+S",\n`, ""],
      [
        `  test("Cmd+Enter opens Ask, and the screenshot key asks the header for a capture", () => {
    launch().registerShortcuts();

    keyboard.press("CommandOrControl+Enter");
    keyboard.press("CommandOrControl+Shift+S");

    expect(askToggles).toEqual([true]);
    expect(windows.requests).toContainEqual({
      method: "executeJavaScript",
      window: "header",
      code: "window.captureManualScreenshot && window.captureManualScreenshot();",
    });
  });`,
        `  test("Cmd+Enter opens Ask", () => {
    launch().registerShortcuts();

    keyboard.press("CommandOrControl+Enter");

    expect(askToggles).toEqual([true]);
  });`,
      ],
    ],
  });

  edit({
    id: "D-MAIN-17",
    file: "src/shared/ipc-types.ts",
    changes: [
      [
        `export type AskState = {\n  isVisible: boolean;\n`,
        `export type AskState = {\n`,
      ],
    ],
  });
  edit({
    id: "D-MAIN-17",
    file: "src/main/ask/ask-service.ts",
    changes: [
      [`  isVisible: false,\n  isLoading: false,`, `  isLoading: false,`],
      [`      state.isVisible = false;\n`, ""],
      [`      state.isVisible = true;\n`, ""],
    ],
  });
  edit({
    id: "D-MAIN-17",
    file: "tests/unit/ask/ask-service.test.ts",
    changes: [
      [
        `    expect(ask.lastState()).toEqual({\n      isVisible: false,\n`,
        `    expect(ask.lastState()).toEqual({\n`,
      ],
      [
        `    expect(ask.lastState()).toMatchObject({\n      isVisible: true,\n      showTextInput: true,\n    });`,
        `    expect(ask.lastState()).toMatchObject({ showTextInput: true });`,
      ],
    ],
  });
  edit({
    id: "D-MAIN-17",
    file: "tests/unit/renderer/ask-state.test.ts",
    changes: [
      [`    isVisible: true,\n    isLoading: false,`, `    isLoading: false,`],
    ],
  });

  edit({
    id: "D-MAIN-18",
    file: "src/main/ask/screen-capture.ts",
    changes: [
      [
        `  | {
      success: true;
      base64: string;
      width: number | null | undefined;
      height: number | null | undefined;
    }
  | { success: false; error: string };`,
        `  { success: true; base64: string } | { success: false; error: string };`,
      ],
      [
        `        const base64 = resizedBuffer.toString("base64");
        const metadata = await sharp(resizedBuffer).metadata();
        return {
          success: true,
          base64,
          width: metadata.width,
          height: metadata.height,
        };`,
        `        return { success: true, base64: resizedBuffer.toString("base64") };`,
      ],
      [
        `    return {
      success: true,
      base64: imageBuffer.toString("base64"),
      width: null,
      height: null,
    };`,
        `    return { success: true, base64: imageBuffer.toString("base64") };`,
      ],
      [
        `    const size = source.thumbnail.getSize();

    return {
      success: true,
      base64: buffer.toString("base64"),
      width: size.width,
      height: size.height,
    };`,
        `
    return { success: true, base64: buffer.toString("base64") };`,
      ],
    ],
  });
  edit({
    id: "D-MAIN-18",
    file: "tests/unit/ask/ask-setup.ts",
    changes: [
      [
        `result: { success: true, base64: SCREENSHOT, width: 640, height: 384 },`,
        `result: { success: true, base64: SCREENSHOT },`,
      ],
    ],
  });

  edit({
    id: "D-MAIN-23",
    file: "src/main/ask/ask-routing.ts",
    changes: [
      [
        `  try {
    const raw = (prompt || "")
      .replace(/[\\p{Emoji}\\p{Extended_Pictographic}]/gu, "")
      .trim();
    if (!raw) return "";
    const sentence = raw.split(/(?<=[.!?])\\s+/)[0] || raw;
    const words = sentence.split(/\\s+/).slice(0, 12).join(" ");
    const cleaned = words
      .replace(/[\\r\\n]+/g, " ")
      .replace(/\\s{2,}/g, " ")
      .trim();
    return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
  } catch {
    return "";
  }
}`,
        `  const raw = (prompt || "")
    .replace(/[\\p{Emoji}\\p{Extended_Pictographic}]/gu, "")
    .trim();
  if (!raw) return "";
  const sentence = raw.split(/(?<=[.!?])\\s+/)[0] || raw;
  const words = sentence.split(/\\s+/).slice(0, 12).join(" ");
  const cleaned = words
    .replace(/[\\r\\n]+/g, " ")
    .replace(/\\s{2,}/g, " ")
    .trim();
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}`,
      ],
    ],
  });

  edit({
    id: "D-MAIN-25",
    file: "src/main/ask/ask-service.ts",
    changes: [
      [
        `      const limitHeader =
        headers.get("x-ratelimit-limit") || headers.get("X-RateLimit-Limit");
      const usedHeader =
        headers.get("x-ratelimit-used") || headers.get("X-RateLimit-Used");
      const remainingHeader =
        headers.get("x-ratelimit-remaining") ||
        headers.get("X-RateLimit-Remaining");`,
        `      const limitHeader = headers.get("x-ratelimit-limit");
      const usedHeader = headers.get("x-ratelimit-used");
      const remainingHeader = headers.get("x-ratelimit-remaining");`,
      ],
    ],
  });

  edit({
    id: "D-MAIN-27",
    file: "src/main/window/window-manager.ts",
    changes: [
      [`  moveToDisplay: moveHeaderToDisplay,\n`, ""],
      [
        `  return windowPool;\n}\n\nfunction setupIpcHandlers`,
        `}\n\nfunction setupIpcHandlers`,
      ],
      [
        `  if (
    typeof targetVisibility === "boolean" &&
    header.isVisible() === targetVisibility
  ) {
    return;
  }`,
        `  if (header.isVisible() === targetVisibility) return;`,
      ],
      [
        `  header.on("focus", () => {
    log.info("Header gained focus");
  });

  header.on("blur", () => {
    log.info("Header lost focus");
  });

`,
        "",
      ],
      [
        `  screen.on("display-added", (_event, newDisplay) => {
    log.info({ displayId: newDisplay.id }, "New display added");
  });

`,
        "",
      ],
    ],
  });
  edit({
    id: "D-MAIN-27",
    file: "tests/support/windows-recorder.ts",
    changes: [
      [
        `    moveToDisplay: ({ displayId }) =>
      void requests.push({ method: "moveToDisplay", displayId }),\n`,
        "",
      ],
    ],
  });
  edit({
    id: "D-MAIN-15",
    file: "tests/unit/whisper-app/whisper-app-contracts.test.ts",
    changes: [
      [
        `          expiresAt: expect.any(String),
          keys: FAKE_LEASE_KEYS,
          quotaStatus: {
            audioSecondsUsed: 0,
            audioSecondsRemaining: 180,
            audioSecondsLimit: 180,
            resetAt: expect.any(String),
          },`,
        `          keys: FAKE_LEASE_KEYS,
          quotaStatus: { audioSecondsRemaining: 180 },`,
      ],
    ],
  });
};
