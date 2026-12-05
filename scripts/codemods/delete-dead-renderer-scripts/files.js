const { deleteFile } = require("../lib/edit");

const FILES = [
  ["D-REN-01", "src/renderer/assets/Listen.svg"],
  ["D-REN-02", "src/renderer/assets/Vector.svg"],
  ["D-REN-03", "src/renderer/assets/command.svg"],
  ["D-REN-04", "src/renderer/assets/enter.svg"],
  ["D-REN-05", "src/renderer/assets/setting.svg"],
  ["D-REN-06", "src/renderer/styles/glass-bypass.css"],
  ["D-REN-09", "functions/.gitignore"],
  ["D-REN-10", "build/after-sign.js"],
  ...[
    "00.gif",
    "01.gif",
    "02.gif",
    "03.gif",
    "banner.gif",
    "banner.png",
    "button_dc.png",
    "button_we.png",
    "button_xe.png",
    "icon-listen.svg",
    "product_shot.png",
    "star-history-202574.png",
    "streamline_incognito-mode-remix.svg",
    "tabler_dots.svg",
  ].map((name) => ["D-REN-11", `public/assets/${name}`]),
  ["D-REN-39", "tests/unit/renderer/theme-literals.before.json"],
  ["D-REN-39", "tests/support/color-difference.ts"],
  ["D-REN-39", "tests/unit/renderer/color-difference.test.ts"],
];

module.exports = function deleteFiles() {
  for (const [id, file] of FILES) deleteFile({ id, file });
};
