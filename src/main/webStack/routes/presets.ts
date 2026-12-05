import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { z } from "zod";
import type {
  DesktopData,
  WebAppDependencies,
} from "@/main/webStack/desktop-data";

const PresetParamSchema = z.object({ id: z.string() });

const UpdatePresetBodySchema = z.object({
  title: z.string().optional(),
  prompt: z.string().optional(),
  append_text: z.string().nullish(),
});

export function presetRoutes({
  data,
  repositories,
  currentUserId,
  notifyPresetUpdate,
}: { data: DesktopData } & Pick<
  WebAppDependencies,
  "repositories" | "currentUserId" | "notifyPresetUpdate"
>) {
  return new Hono()
    .get("/", (c) => c.json(data.presets(), 200))
    .put(
      "/:id",
      zValidator("param", PresetParamSchema),
      zValidator("json", UpdatePresetBodySchema),
      (c) => {
        const { id } = c.req.valid("param");
        const changes = c.req.valid("json");
        repositories.preset.update({ id, changes, userId: currentUserId() });
        notifyPresetUpdate({
          action: "updated",
          presetId: id,
          title: changes.title ?? null,
        });
        return c.json({ message: "Preset updated successfully" }, 200);
      },
    );
}
