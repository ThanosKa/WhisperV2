const { edit } = require("../lib/edit");

const PAGE_OLD = (rest) => `/* The page, as ${rest} */`;
const PAGE_NEW = "/* The page: transparent, no scroll. */";

const ROOT_OLD = ` * The Lit \`whisper-app\` element, the window's root: the stacking context the panel's glass layer sits
 * in, and it clips what the panel's shadow draws outside the window. The page's
 * \`* { box-sizing: border-box }\` reached this element only, not the shadow roots below it.`;
const ROOT_NEW = ` * The window's root: the stacking context the panel's glass layer sits in, and it clips what the
 * panel's shadow draws outside the window. Box sizing is set here and not for every element.`;

module.exports = function rewriteLitComments() {
  edit({
    id: "D-REN-34",
    file: "src/renderer/ask/ask.css",
    changes: [
      [PAGE_OLD("content.html set it for the Lit window"), PAGE_NEW],
      [ROOT_OLD, ROOT_NEW],
      [
        ` * What the Lit CSS drew that Tailwind's classes cannot say plainly:`,
        ` * What Tailwind's classes cannot say plainly:`,
      ],
      [
        `/* ── The answers' markdown, as the Lit CSS styled the streaming parser's elements ─────────────── */`,
        `/* ── The answers' markdown: the elements of the shared markdown component ─────────────────────── */`,
      ],
      [
        `/* The Ask window's motion, as the Lit CSS had it */`,
        `/* The Ask window's motion */`,
      ],
    ],
  });

  edit({
    id: "D-REN-34",
    file: "src/renderer/header/header.css",
    changes: [
      [PAGE_OLD("header.html set it for the Lit header"), PAGE_NEW],
      [
        ` * What the Lit CSS drew that Tailwind's classes cannot say plainly:`,
        ` * What Tailwind's classes cannot say plainly:`,
      ],
      [
        `/* The header's own motion, as the Lit CSS had it: `,
        `/* The header's own motion: `,
      ],
    ],
  });

  edit({
    id: "D-REN-34",
    file: "src/renderer/listen/listen.css",
    changes: [
      [PAGE_OLD("content.html set it for the Lit window"), PAGE_NEW],
      [
        ` * The Lit \`whisper-app\` element: it is the stacking context the panel's glass layer sits behind, and
 * it clips what the panel's shadow draws outside the window. The page's \`* { box-sizing: border-box }\`
 * reached this element only, not the shadow roots below it, so it is set here and not for every element.`,
        ` * The window's root: the stacking context the panel's glass layer sits behind, and it clips what
 * the panel's shadow draws outside the window. Box sizing is set here and not for every element.`,
      ],
      [
        ` * What the Lit CSS drew that Tailwind's classes cannot say plainly:`,
        ` * What Tailwind's classes cannot say plainly:`,
      ],
      [`fade-in, as the Lit CSS had them */`, `fade-in */`],
    ],
  });

  edit({
    id: "D-REN-34",
    file: "src/renderer/recovery-toast/recovery-toast.css",
    changes: [
      [
        `/* The page, as the Lit page (recovery-toast.html) set it */`,
        `/* The page: transparent, fills the window, no scroll. */`,
      ],
      [
        `/* The Lit component's host element: \`:host { display: block; width: 100%; height: 100% }\`, and the page's \`* { box-sizing: border-box }\` */`,
        `/* The window's root fills the window. */`,
      ],
      [
        `/* The toast's own motion, as the Lit CSS had it: `,
        `/* The toast's own motion: `,
      ],
      [
        `  /* Lit: \`transform: scale(0)\` on the element and no \`forwards\`; both leave the ripple invisible when it ends */`,
        `  /* \`forwards\` holds the last frame, so the ripple stays invisible once it ends */`,
      ],
    ],
  });

  edit({
    id: "D-REN-34",
    file: "src/renderer/settings/settings.css",
    changes: [
      [
        `/* The page, as content.html set it for the Lit window, and the component's \`* { font-family: var(--font-sans) }\` */`,
        PAGE_NEW,
      ],
      [
        `/* The Lit \`whisper-app\` host: a block as wide as the window that clips what paints outside it (the blurred shadow layer), as its \`contain\` did */`,
        `/* The root: a block as wide as the window that clips what paints outside it (the blurred shadow layer) */`,
      ],
      [
        `/* The loading spinner's turn, the logout dots' pulse and slide, as the Lit CSS had them */`,
        `/* The logout dots' pulse and slide */`,
      ],
    ],
  });

  edit({
    id: "D-REN-34",
    file: "src/renderer/styles/tailwind.css",
    changes: [
      [
        ` * Base styles: Tailwind's preflight is not imported. The Lit components render in shadow roots,
 * where the page's styles never reached, so they were drawn on the browser's own defaults (button
 * borders and fonts, \`content-box\` sizing, margins). Leaving preflight out keeps those defaults,
 * so a React window draws like its Lit window. A window sets what its Lit component set itself:
 * \`box-border\` on the root, the button resets (\`border-none\`, \`p-0\`, \`font-sans\`), and its page
 * styles (the Lit page's \`html, body\` rules) in its own CSS file. Do not add a global reset here:
 * it would move pixels in every window.`,
        ` * Base styles: Tailwind's preflight is not imported. The windows are drawn on the browser's own
 * defaults (button borders and fonts, \`content-box\` sizing, margins), and a global reset would
 * move pixels in every window. A window sets what it needs itself: \`box-border\` on the root, the
 * button resets (\`border-none\`, \`p-0\`, \`font-sans\`), and its page styles (\`html, body\`) in its
 * own CSS file. Do not add a global reset here.`,
      ],
      [
        `not from the Lit files or the rest of the repo.`,
        `not from the rest of the repo.`,
      ],
    ],
  });

  edit({
    id: "D-REN-34",
    file: "src/renderer/styles/theme.css",
    changes: [
      [
        ` * the Lit windows (and, later, the React windows). Components read these variables; they never`,
        ` * the windows. Components read these variables; they never`,
      ],
      [
        ` * One dark, translucent look: one set of values, no light/dark switch. Loaded by the Lit HTML
 * pages (custom properties pass into the Lit shadow roots) and by the React windows through
 * styles/tailwind.css.`,
        ` * One dark, translucent look: one set of values, no light/dark switch. Loaded by the windows
 * through styles/tailwind.css.`,
      ],
    ],
  });

  edit({
    id: "D-REN-34",
    file: "src/renderer/DESIGN.md",
    changes: [
      [
        `unused: the Lit setup's continue button, never drawn`,
        `unused: no window draws it`,
      ],
      [
        `unused: the Lit setup's slide-out never showed`,
        `unused: no window draws it`,
      ],
      [
        `, not highlighted (the Lit Ask never loaded highlight.js)`,
        `, not highlighted`,
      ],
    ],
  });

  edit({
    id: "D-REN-34",
    file: "tests/unit/renderer/header-state.test.ts",
    changes: [[`are the Lit sizes:`, `are the window sizes:`]],
  });
};
