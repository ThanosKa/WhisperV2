#!/usr/bin/env node
const { edit, finish } = require("./lib/edit");

edit({
  id: "D-ASK-01",
  file: "src/shared/ipc.ts",
  changes: [
    [
      `  "ask-response-stream-error": {
    args: z.tuple([z.object({ error: z.string() })]),
  },
`,
      "",
    ],
  ],
});
finish();
