#!/usr/bin/env node
const { report } = require("./lib/edit");

for (const group of [
  "./delete-dead-main-ipc/ipc-channels",
  "./delete-dead-main-ipc/ipc-channels-callers",
  "./delete-dead-main-ipc/main-dead-code",
]) {
  require(group)();
}
report();
