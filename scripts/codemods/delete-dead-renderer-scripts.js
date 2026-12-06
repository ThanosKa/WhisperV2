#!/usr/bin/env node
const { finish } = require("./lib/edit");

for (const group of [
  "./delete-dead-renderer-scripts/files",
  "./delete-dead-renderer-scripts/package-scripts",
  "./delete-dead-renderer-scripts/renderer-code",
  "./delete-dead-renderer-scripts/test-code",
  "./delete-dead-renderer-scripts/css",
  "./delete-dead-renderer-scripts/comments",
]) {
  require(group)();
}
finish();
