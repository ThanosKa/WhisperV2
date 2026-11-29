#!/usr/bin/env node

const fs = require("node:fs");
const path = require("node:path");
const yaml = require("js-yaml");

const ROOT_DIR = path.join(__dirname, "..");
const BUILD_CONFIG = path.join(ROOT_DIR, "electron-builder.yml");

const DARWIN_MAJOR_BY_MACOS_MAJOR = new Map([
  [11, 20],
  [12, 21],
  [13, 22],
  [14, 23],
  [15, 24],
  [26, 25],
]);

const isRecord = (value) =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function readYaml({ file }) {
  const parsed = yaml.load(fs.readFileSync(file, "utf8"));
  if (!isRecord(parsed)) {
    throw new Error(`${file} is not a YAML mapping`);
  }
  return parsed;
}

function readMacosFloor({ buildConfig }) {
  const mac = buildConfig.mac;
  const floor = isRecord(mac) ? mac.minimumSystemVersion : undefined;
  if (typeof floor !== "string") {
    throw new Error(`${BUILD_CONFIG} has no mac.minimumSystemVersion`);
  }
  return floor;
}

function darwinVersionFor({ macosVersion }) {
  const match = /^(\d+)(?:\.0)?(?:\.0)?$/.exec(macosVersion);
  const darwinMajor = match
    ? DARWIN_MAJOR_BY_MACOS_MAJOR.get(Number(match[1]))
    : undefined;
  if (darwinMajor === undefined) {
    throw new Error(
      `No known Darwin version for macOS ${macosVersion}; use a major version from 11 on, like '13.0'`,
    );
  }
  return `${darwinMajor}.0.0`;
}

function outputDir({ buildConfig }) {
  const directories = buildConfig.directories;
  const output = isRecord(directories) ? directories.output : undefined;
  return path.join(ROOT_DIR, typeof output === "string" ? output : "dist");
}

function main() {
  const buildConfig = readYaml({ file: BUILD_CONFIG });
  const feedFile = process.argv[2]
    ? path.resolve(process.argv[2])
    : path.join(outputDir({ buildConfig }), "latest-mac.yml");
  const feed = readYaml({ file: feedFile });
  if (typeof feed.version !== "string" || !Array.isArray(feed.files)) {
    throw new Error(
      `${feedFile} is not an electron-builder update feed (no version or files)`,
    );
  }

  const macosFloor = readMacosFloor({ buildConfig });
  const minimumSystemVersion = darwinVersionFor({ macosVersion: macosFloor });
  const updated = { ...feed, minimumSystemVersion };
  fs.writeFileSync(
    feedFile,
    yaml.dump(updated, { lineWidth: -1, noRefs: true }),
  );
  console.log(
    `[mac-feed] ${feedFile}: minimumSystemVersion ${minimumSystemVersion} (macOS ${macosFloor}), version ${feed.version}`,
  );
}

main();
