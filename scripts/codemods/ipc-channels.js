const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..", "..");

const channels = [
  ["settings:open-db-path", "settings:open-data-folder"],
  ["settings:getCurrentShortcuts", "settings:get-current-shortcuts"],
  [
    "shortcut:toggleAllWindowsVisibility",
    "shortcuts:toggle-all-windows-visibility",
  ],
  ["quit-application", "app:quit-application"],
  ["app:check-for-updates", "settings:check-for-updates"],
  ["app:install-update", "settings:install-update"],
  ["check-system-permissions", "permissions:check"],
  ["request-microphone-permission", "permissions:request-microphone"],
  ["open-system-preferences", "permissions:open-system-preferences"],
  ["get-current-user", "auth:get-current-user"],
  ["start-webapp-auth", "auth:start-webapp-auth"],
  ["sign-out", "settings:sign-out"],
  ["listen:out-of-credits", "listen:transcription-stopped"],
  ["ask:sendQuestionFromAsk", "ask:send-question"],
  ["ask:sendQuestionFromSummary", "listen:send-question-from-summary"],
  ["ask:toggleAskButton", "ask:toggle"],
  ["ask:setUseScreenCapture", "ask:set-use-screen-capture"],
  ["ask:closeAskWindow", "ask:close"],
  ["ask:interruptStream", "ask:interrupt-stream"],
  ["listen:sendMicAudio", "audio:send-mic-audio"],
  ["listen:sendSystemAudio", "audio:send-system-audio"],
  ["listen:startMacosSystemAudio", "audio:start-macos-system-audio"],
  ["listen:stopMacosSystemAudio", "audio:stop-macos-system-audio"],
  ["listen:isSessionActive", "audio:is-session-active"],
  ["listen:changeSession", "listen:change-session"],
  ["listen:listAnalysisPresets", "listen:list-analysis-presets"],
  ["listen:getAnalysisPreset", "listen:get-analysis-preset"],
  ["listen:setAnalysisPreset", "listen:set-analysis-preset"],
  ["listen:handleRecoveryAction", "recovery:handle-action"],
  ["listen:getStrandedSession", "listen:get-stranded-session"],
  ["toggle-content-protection", "settings:toggle-content-protection"],
  ["get-content-protection-status", "settings:get-content-protection-status"],
  ["resize-header-window", "header:resize"],
  ["get-header-position", "header:get-position"],
  ["move-header-to", "header:move-to"],
  ["move-window-step", "settings:move-window-step"],
  ["window:set-visibility", "listen:set-window-visibility"],
  ["window:is-visible", "listen:is-window-visible"],
  ["get-displays", "settings:get-displays"],
  ["move-to-display", "settings:move-to-display"],
  ["header:force-show-permission", "settings:show-permission-onboarding"],
  ["recovery-toast:show", "recovery:show-toast"],
  ["open-personalize-page", "settings:open-personalize-page"],
  ["open-external", "app:open-external"],
  ["show-settings-window", "settings:show"],
  ["hide-settings-window", "settings:hide"],
  ["show-screenshot-window", "screenshot:show"],
  ["hide-screenshot-window", "screenshot:hide"],
  ["cancel-hide-screenshot-window", "screenshot:cancel-hide"],
  ["window:showPlanWindow", "plan:set-visible"],
  ["hide-plan-window", "plan:hide"],
  ["cancel-hide-plan-window", "plan:cancel-hide"],
  ["header-state-changed", "header:notify-state"],
  ["auth-started", "auth:notify-started"],
  ["user-state-changed", "auth:user-state-changed"],
  ["auth-failed", "auth:failed"],
  ["listen:changeSessionResult", "listen:change-session-result"],
  ["listen-window-visibility", "listen:window-visibility"],
  ["stt:quotaExceeded", "stt:quota-exceeded"],
  ["session-state-changed", "listen:session-state-changed"],
  ["stt-update", "listen:stt-update"],
  ["summary-update", "listen:insights"],
  ["force-height-recalc", "listen:force-height-recalc"],
  ["change-listen-capture-state", "listen:change-capture-state"],
  ["system-audio-data", "audio:system-audio-data"],
  ["presets-updated", "listen:presets-updated"],
  ["ask:stateUpdate", "ask:state-update"],
  ["ask-response-stream-error", "ask:response-stream-error"],
];

const methods = [
  ["common.getCurrentUser", "auth.getCurrentUser"],
  ["common.startWebappAuth", "auth.startWebappAuth"],
  ["common.quitApplication", "app.quitApplication"],
  ["common.openExternal", "app.openExternal"],
  ["settings.openDbPath", "settings.openDataFolder"],
];

const escape = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const quoted = (name) =>
  name.includes(":")
    ? `(?<![\\w:.-])${escape(name)}(?![\\w:-])`
    : `(?<=["'\`/])${escape(name)}(?=["'\`/])`;

const channelRules = channels.map(([from, to]) => ({
  from: new RegExp(quoted(from), "g"),
  inDocs: new RegExp(`\`${escape(from)}\``, "g"),
  to,
  docsTo: `\`${to}\``,
}));

const methodRules = methods.map(([from, to]) => {
  const [group, method] = from.split(".");
  const [newGroup, newMethod] = to.split(".");
  return {
    from: new RegExp(`\\bapi\\.${group}(\\s*)\\.${method}\\b`, "g"),
    to: `api.${newGroup}$1.${newMethod}`,
    inDocs: new RegExp(`\\b${escape(from)}\\b`, "g"),
    docsTo: to,
  };
});

const searched = [
  ...channels.map(([from]) => from),
  ...methods.map(([from]) => from.split(".")[1]),
];

function candidateFiles() {
  try {
    return execFileSync(
      "git",
      [
        "grep",
        "-l",
        "--untracked",
        "-F",
        ...searched.flatMap((needle) => ["-e", needle]),
        "--",
        "src",
        "tests",
        "*.md",
        ":!src/main/webStack",
        ":!whisper_web",
        ":!scripts",
        ":!.scratch",
        ":!docs/adr",
      ],
      { cwd: root, encoding: "utf8" },
    )
      .trim()
      .split("\n")
      .filter(Boolean);
  } catch (err) {
    if (err.status === 1) return [];
    throw err;
  }
}

const registeredList =
  /(channelsRegisteredWith\("(?:handle|on)"\)\)\.toEqual\(\[)([^\]]*)(\])/g;

function sortRegisteredLists(text) {
  return text.replace(registeredList, (match, open, body, close) => {
    const items = body
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
    if (!items.every((item) => /^"[^"]+"$/.test(item))) return match;
    const sorted = items.toSorted();
    if (sorted.every((item, index) => item === items[index])) return match;
    return `${open}${sorted.join(", ")}${close}`;
  });
}

function rewrite({ file, text }) {
  const docs = file.endsWith(".md");
  const rules = [...channelRules, ...methodRules];
  const renamed = rules.reduce(
    (acc, rule) =>
      docs
        ? acc.replace(rule.inDocs, rule.docsTo)
        : acc.replace(rule.from, rule.to),
    text,
  );
  return renamed === text ? text : sortRegisteredLists(renamed);
}

const changed = [];
for (const file of candidateFiles()) {
  const full = path.join(root, file);
  const text = fs.readFileSync(full, "utf8");
  const next = rewrite({ file, text });
  if (next === text) continue;
  fs.writeFileSync(full, next);
  changed.push(file);
}

if (changed.length === 0) {
  process.stdout.write("ipc-channels: already applied, nothing changed\n");
} else {
  const formatted = changed.filter((file) => !file.endsWith(".snap"));
  if (formatted.length > 0)
    execFileSync(path.join(root, "node_modules", ".bin", "oxfmt"), formatted, {
      cwd: root,
      stdio: "inherit",
    });
  process.stdout.write(
    `ipc-channels: rewrote ${changed.length} files\n${changed.join("\n")}\n`,
  );
}
