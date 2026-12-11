const fs = require("node:fs");
const path = require("node:path");
const { notarize } = require("@electron/notarize");
require("dotenv").config();

const BUNDLE_ID = "com.whisper.app";
const CREDENTIALS = [
  "APPLE_ID",
  "APPLE_APP_SPECIFIC_PASSWORD",
  "APPLE_TEAM_ID",
];
const SETTLE_MS = 5000;

const isFinalUniversalBuild = (outDir) =>
  outDir.includes("universal") && !outDir.includes("temp");

module.exports = async function notarizeApp(context) {
  if (context.electronPlatformName !== "darwin") return;

  const outDir = context.appOutDir;
  const appName = context.packager.appInfo.productFilename;
  if (!isFinalUniversalBuild(outDir)) {
    console.log(
      `Skipping notarization: ${outDir} is not the final universal build`,
    );
    return;
  }

  const missing = CREDENTIALS.filter((name) => !process.env[name]);
  if (missing.length > 0) {
    console.log(`Skipping notarization: ${missing.join(", ")} not set`);
    return;
  }

  const appPath = path.join(outDir, `${appName}.app`);
  if (!fs.existsSync(appPath)) {
    console.log(`Waiting ${SETTLE_MS} ms for ${appPath}`);
    await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));
  }
  if (!fs.existsSync(appPath)) throw new Error(`App not found at ${appPath}`);

  console.log(`Notarizing ${appPath}`);
  await notarize({
    appBundleId: BUNDLE_ID,
    appPath,
    appleId: process.env.APPLE_ID,
    appleIdPassword: process.env.APPLE_APP_SPECIFIC_PASSWORD,
    teamId: process.env.APPLE_TEAM_ID,
  });
  console.log(`Notarized ${appName}`);
};
