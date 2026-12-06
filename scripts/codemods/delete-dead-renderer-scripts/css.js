const { edit, insertAfter, replaceFile } = require("../lib/edit");

const WINDOW_PAGE = `/* The page of the Plan and Screenshot windows: transparent, no scroll. */
html,
body {
  margin: 0;
  padding: 0;
  min-height: 100%;
  overflow: hidden;
  background: transparent;
}

body {
  font-family: var(--font-system);
}

/*
 * The root takes the page's height, so the panel is as tall as its content. \`contain\` clips what
 * the panel's shadow draws outside the window, to its rounded corners.
 */
#root {
  display: block;
  width: 100%;
  height: 100%;
  box-sizing: border-box;
  border-radius: var(--radius-window);
  transform: translate3d(0, 0, 0);
  backface-visibility: hidden;
  perspective: 1000px;
  transform-origin: center center;
  contain: layout style paint;
}
`;

const IMPORTS = `@import "../styles/tailwind.css";
@import "../styles/window-page.css";
`;

module.exports = function deleteDuplicateCss() {
  replaceFile({
    id: "D-REN-33",
    file: "src/renderer/styles/window-page.css",
    text: WINDOW_PAGE,
  });
  replaceFile({
    id: "D-REN-33",
    file: "src/renderer/screenshot/screenshot.css",
    text: IMPORTS,
  });
  replaceFile({
    id: "D-REN-30/33",
    file: "src/renderer/plan/plan.css",
    text: `${IMPORTS}
@media (max-width: 320px) {
  #root {
    min-width: 200px;
  }
}
`,
  });

  insertAfter({
    id: "D-REN-30",
    file: "src/renderer/styles/tailwind.css",
    anchor: `  --default-transition-timing-function: var(--ease-css);
}
`,
    text: `
/* The loading spinner's turn: \`animate-spin\` */
@theme {
  --animate-spin: spin var(--animation-duration-spin) var(--ease-linear)
    infinite;

  @keyframes spin {
    from {
      transform: rotate(0deg);
    }
    to {
      transform: rotate(360deg);
    }
  }
}
`,
  });
  edit({
    id: "D-REN-30",
    file: "src/renderer/settings/settings.css",
    changes: [
      [
        `  --animate-settings-spin: settings-spin var(--animation-duration-spin)
    var(--ease-linear) infinite;
`,
        "",
      ],
      [
        `  @keyframes settings-spin {
    0% {
      transform: rotate(0deg);
    }
    100% {
      transform: rotate(360deg);
    }
  }

`,
        "",
      ],
    ],
  });
  edit({
    id: "D-REN-30",
    file: "src/renderer/plan/plan.tsx",
    changes: [[`animate-plan-spin`, `animate-spin`]],
  });
  edit({
    id: "D-REN-30",
    file: "src/renderer/settings/settings.tsx",
    changes: [[`animate-settings-spin`, `animate-spin`]],
  });
};
