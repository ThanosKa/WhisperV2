import { existsSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { expect, test } from "vitest";
import { z } from "zod";
import { WINDOW_CATALOG } from "@/main/window/window-catalog";

const root = resolve(import.meta.dirname, "../../..");
const RendererInputs = z.object({
  renderer: z.object({
    root: z.string(),
    build: z.object({
      rolldownOptions: z.object({ input: z.record(z.string(), z.string()) }),
    }),
  }),
});

test("the build bundles a page for every window in the catalog, and no other", async () => {
  const configUrl = pathToFileURL(resolve(root, "electron.vite.config.mjs"));
  const { default: config }: { default: unknown } = await import(
    configUrl.href
  );
  const { renderer } = RendererInputs.parse(config);
  const pages = Object.values(renderer.build.rolldownOptions.input);

  expect(
    pages.map((page) => relative(resolve(root, renderer.root), dirname(page))),
  ).toEqual(
    expect.arrayContaining(
      Object.values(WINDOW_CATALOG).map(({ entry }) => entry),
    ),
  );
  expect(pages).toHaveLength(Object.keys(WINDOW_CATALOG).length);
  expect(pages.filter((page) => !existsSync(page))).toEqual([]);
});
