const childProcess = require("child_process");
const { app, systemPreferences } = require("electron");

const readEnv = (name) => {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} must be set by the e2e fixture`);
  }
  return value;
};

const userDataDir = readEnv("WHISPER_E2E_USER_DATA");
app.setPath("userData", userDataDir);

const fs = require("fs");
const path = require("path");
const mainErrorsFile = path.join(userDataDir, "e2e-main-errors.log");
process.on("uncaughtException", (error) => {
  fs.appendFileSync(
    mainErrorsFile,
    `${error && error.stack ? error.stack : String(error)}\n---\n`,
  );
});

// macOS permission check: answer for the microphone and the screen without asking the OS.
// Granted, unless a test sets WHISPER_E2E_MEDIA_ACCESS=not-determined to see the permission setup.
const mediaAccess =
  process.env.WHISPER_E2E_MEDIA_ACCESS === "not-determined"
    ? "not-determined"
    : "granted";
const realGetMediaAccessStatus =
  systemPreferences.getMediaAccessStatus.bind(systemPreferences);
systemPreferences.getMediaAccessStatus = (mediaType) =>
  mediaType === "microphone" || mediaType === "screen"
    ? mediaAccess
    : realGetMediaAccessStatus(mediaType);

app.commandLine.appendSwitch("use-fake-device-for-media-stream");
app.commandLine.appendSwitch("use-fake-ui-for-media-stream");

const fakeScreenJpeg = readEnv("WHISPER_E2E_FAKE_SCREEN");
const realExecFile = childProcess.execFile;
childProcess.execFile = function execFile(file, args, ...rest) {
  if (file === "screencapture" && Array.isArray(args)) {
    const target = args[args.length - 1];
    return realExecFile.call(
      this,
      "/bin/cp",
      [fakeScreenJpeg, target],
      ...rest,
    );
  }
  return realExecFile.call(this, file, args, ...rest);
};

const SILENT_UNTIL_PARENT_EXITS =
  "while kill -0 $PPID 2>/dev/null; do sleep 1; done";
const realSpawn = childProcess.spawn;
childProcess.spawn = function spawn(command, args, ...rest) {
  if (
    command === "pkill" &&
    Array.isArray(args) &&
    args.includes("SystemAudioDump")
  ) {
    return realSpawn.call(this, "/usr/bin/true", [], ...rest);
  }
  if (typeof command === "string" && command.endsWith("/SystemAudioDump")) {
    return realSpawn.call(
      this,
      "/bin/sh",
      ["-c", SILENT_UNTIL_PARENT_EXITS],
      ...rest,
    );
  }
  return realSpawn.call(this, command, args, ...rest);
};

if (app.isPackaged) {
  const { autoUpdater } = require("electron-updater");
  autoUpdater.checkForUpdates = async () => null;
  autoUpdater.checkForUpdatesAndNotify = async () => null;
}

void app.whenReady().then(() => {
  const { screen } = require("electron");
  screen.getAllDisplays = () => [screen.getPrimaryDisplay()];
});
