# Junk audit (2026-12-01)

Tracked files nothing uses, in WhisperV2 and WhisperAPP, both on `dev`. Read-only audit: each item was checked by grepping the whole repo (scripts, configs, workflows, README, docs). The owner decides. WhisperAPP items live here because WhisperAPP keeps `.scratch/` out of git.

WhisperV2 started as a fork of another open-source overlay app; the `public/assets/` images were that project's README pictures.

When deleting: run each repo's checks (`CLAUDE.md`), fix any doc line the deletion makes false, one PR into `dev` per repo.

## Status (checked on `dev`, 2026-12-12)

- **WhisperV2, done:** every item under Safe is deleted, and `jsdom` moved to `whisper_web/package.json`. Left: root `components.json` and `.claude/agents/tech-lead.md` (Ask the owner first).
- **WhisperAPP, Safe done (#148, 2026-12-12):** every Safe item is deleted, and the package is renamed `whisper-app`. The AI SDK and OpenRouter dependencies (`@ai-sdk/*`, `@openrouter/*`, `ai`) went earlier with the Credits work, and `seo:check` is gone (`seo:audit` now runs Lighthouse and is not junk). Kept, because the audit was wrong: `@testing-library/react` and `jest-environment-jsdom`, which three `tests/*.tsx` files use. Every Ask the owner first item is still there.

## Safe (no references at all)

### WhisperV2

- `public/assets/` (all 14 files: 00-03.gif, banner.gif/png, button_dc/we/xe.png, product_shot.png, star-history-202574.png, icon-listen.svg, streamline_incognito-mode-remix.svg, tabler_dots.svg): the builder packs `src/renderer/assets`, not `public/`.
- `functions/.gitignore`: only file in `functions/`, no Firebase config.
- `build/after-sign.js`: only re-exports `notarize.js`, which `electron-builder.yml` uses directly. Fix `docs/agents/release.md` line 12.
- `src/renderer/styles/glass-bypass.css`: not imported. Remove its exclusion in `tests/unit/renderer/theme.test.ts`.
- `src/renderer/assets/Listen.svg`, `Vector.svg`, `command.svg`, `enter.svg`, `setting.svg`.
- `whisper_web/public/credit-card.svg`, `download.svg`, `linkout.svg`, `symbol.svg`, `word.svg`.
- `whisper_web/components/ui/alert.tsx`, `input-dialog.tsx`, `separator.tsx`: no importers.

### WhisperAPP

- `template.md`, `run-dev.md`: stray notes.
- `.watchmanconfig` and the `watchman:reset` script: hardcodes another machine's path.
- `seo:check` and `seo:audit` scripts: `scripts/seo-check.js` does not exist.
- `src/components/.gitkeep`.
- `public/images/dashboard.png`, `demo2.gif`, `hipaa.svg`, `iso.svg`, `mock2.png`, `mockwhisper.png`, `soc-2-type1.svg`, `soc-2-type2.svg` (the `dashboardv2.png` and `demo2.webp` siblings are used).
- `.claude/social-content.md`: a one-off launch post draft.
- `docs/download-button-snippet.md`: a paste for a feature never built.
- Dependencies with no import or config use: `@ai-sdk/google`, `@ai-sdk/openai`, `@openrouter/ai-sdk-provider`, `@openrouter/sdk`, `ai` (the LLM path uses plain `fetch`), `sonner`, `@shadcn/ui`, `ts-jest`, `ts-node`. (`@testing-library/react` and `jest-environment-jsdom` were listed here by mistake: three `tests/*.tsx` files use them.)
- `package.json` `"name": "clerk-base"`: template leftover name.

## Ask the owner first

- WhisperAPP `scripts/gen-*.js` (one-off page generators; `tests/scripts.commonjs.test.ts` lists them) and `scripts/send-launch-batch.ts`, `send-v17-announcement.ts` (one-time emails, `broadcast:*` scripts, `docs/broadcasts.md`).
- WhisperAPP `docs/CLIENT_CHANGES.md`, `CLIENT_SEARCH_GUIDE.md`, `LLM_API_SERVER.md`, `quota-system.md`, `.agents/product-marketing-context.md`: linked only from `.claude/docs/*`, may be stale.
- `.claude/agents/tech-lead.md` in both repos: a generic planning agent, unreferenced.
- WhisperAPP `@vitejs/plugin-rsc`, `react-server-dom-webpack`: not imported, optional peers of vinext; try removing and run `build:vinext`.
- WhisperV2 root `components.json`: for the shadcn CLI, but nothing is installed yet.
- WhisperV2 `jsdom`: used only by `whisper_web` tests, so it belongs in `whisper_web/package.json`.

## Keep

`src/renderer/assets/app-icon.*` and `SystemAudioDump`, the used `whisper_web/public` icons, `patches/vinext@1.4.4.patch`, `public/google6ab964dc6100ea91.html` (Search Console check), `public/pricing.md`, `public/llms.txt`, `critters` (`optimizeCss`), `.vscode/` in both repos.

## Related

The Mac's Node setup (three Node installs, `pnpm` failing in WhisperV2): `../dev-tooling/spec.md`.
