const { edit } = require("../lib/edit");

module.exports = function deleteDeadPackageScripts() {
  edit({
    id: "D-REN-36",
    file: "package.json",
    changes: [
      [
        `    "setup": "pnpm install && pnpm run build:all && pnpm start",\n`,
        "",
      ],
    ],
  });
  edit({
    id: "D-REN-37",
    file: "package.json",
    changes: [
      [
        `    "build:win": "pnpm run build:all && electron-builder --win --x64 --publish never",\n`,
        "",
      ],
    ],
  });
  edit({
    id: "D-REN-10",
    file: "docs/agents/release.md",
    changes: [
      [
        "`afterSign: notarize.js` (`build/after-sign.js` re-exports it) notarizes",
        "`afterSign: notarize.js` notarizes",
      ],
    ],
  });
};
